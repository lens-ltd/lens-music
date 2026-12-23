import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { getPagination, getPagingData } from '../../helpers/pagination.helper';
import { DeliveryPartner } from '../../entities/delivery-partner.entity';
import { ReportFile } from '../../entities/report-file.entity';
import { UUID } from '../../types/common.types';
import { ListReportsQueryDto } from './dto/reports.dto';

export interface UnmatchedGroup {
  isrc: string | null;
  upc: string | null;
  title: string | null;
  artist: string | null;
  currency: string;
  lineCount: number;
  units: string;
  netMinor: string;
}

/** Amounts leave the API rounded to whole minor units, as text: they may be larger than a safe number. */
const NET = `round(sum(net_minor))::text`;
const UNITS = `trim_scale(sum(units))::text`;

@Injectable()
export class ReportQueryService {
  constructor(private readonly dataSource: DataSource) {}

  /** Names only: someone in finance need not see how a partner is reached. */
  partners() {
    return this.dataSource
      .getRepository(DeliveryPartner)
      .find({ select: ['id', 'name'], where: { isActive: true }, order: { name: 'ASC' } });
  }

  private base() {
    return this.dataSource
      .getRepository(ReportFile)
      .createQueryBuilder('report')
      .leftJoin('report.partner', 'partner')
      .addSelect(['partner.id', 'partner.name']);
  }

  private view({ storageKey: _key, sha256: _hash, ...report }: ReportFile) {
    return { ...report, sizeBytes: Number(report.sizeBytes) };
  }

  async list({ page, size, status }: ListReportsQueryDto) {
    const { take, skip } = getPagination({ page, size });
    const query = this.base().orderBy('report.createdAt', 'DESC').addOrderBy('report.id').take(take).skip(skip);
    if (status) query.where('report.status = :status', { status });
    const [rows, count] = await query.getManyAndCount();
    return getPagingData({ data: [rows.map((row) => this.view(row)), count], size: take, page });
  }

  async detail(id: UUID) {
    const report = await this.base().where('report.id = :id', { id }).getOne();
    if (!report) throw new NotFoundException('Report not found');
    const totals: Array<{ currency: string; units: string; netMinor: string; matchedNetMinor: string; postedNetMinor: string }> =
      await this.dataSource.query(
        `SELECT currency, ${UNITS} AS units, ${NET} AS "netMinor",
                round(coalesce(sum(net_minor) FILTER (WHERE release_id IS NOT NULL), 0))::text AS "matchedNetMinor",
                round(coalesce(sum(net_minor) FILTER (WHERE ledger_transaction_id IS NOT NULL), 0))::text AS "postedNetMinor"
           FROM sales_lines WHERE report_file_id = $1 GROUP BY currency ORDER BY currency`,
        [id],
      );
    const postings: Array<{ id: UUID; createdAt: Date; undoneAt: Date | null; lineCount: number }> =
      await this.dataSource.query(
        `SELECT posting.id, posting.created_at AS "createdAt", undo.created_at AS "undoneAt",
                (SELECT count(*)::int FROM sales_lines WHERE ledger_transaction_id = posting.id) AS "lineCount"
           FROM ledger_transactions posting LEFT JOIN ledger_transactions undo ON undo.reverses_id = posting.id
          WHERE posting.report_file_id = $1 AND posting.reverses_id IS NULL ORDER BY posting.created_at DESC`,
        [id],
      );
    const [{ count: readyCount }] = await this.dataSource.query(
      `SELECT count(*)::int AS count FROM sales_lines
        WHERE report_file_id = $1 AND release_id IS NOT NULL AND ledger_transaction_id IS NULL`,
      [id],
    );
    return { ...this.view(report), totals, postings, readyCount };
  }

  /** Lines without a release, one row per song, the most money first. */
  async unmatched(id: UUID, { page, size }: { page?: number; size?: number }) {
    await this.assertExists(id);
    const { take, skip } = getPagination({ page, size });
    const rows = await this.unmatchedRows(id, take, skip);
    const [{ count }] = await this.dataSource.query(
      `SELECT count(*)::int AS count FROM (
         SELECT 1 FROM sales_lines WHERE report_file_id = $1 AND release_id IS NULL
          GROUP BY isrc, upc, title, artist, currency) groups`,
      [id],
    );
    return getPagingData({ data: [rows, count], size: take, page });
  }

  async allUnmatched(id: UUID): Promise<UnmatchedGroup[]> {
    await this.assertExists(id);
    return this.unmatchedRows(id, 100_000, 0);
  }

  private unmatchedRows(id: UUID, take: number, skip: number): Promise<UnmatchedGroup[]> {
    return this.dataSource.query(
      `SELECT isrc, upc, title, artist, currency, count(*)::int AS "lineCount",
              ${UNITS} AS units, ${NET} AS "netMinor"
         FROM sales_lines WHERE report_file_id = $1 AND release_id IS NULL
        GROUP BY isrc, upc, title, artist, currency
        ORDER BY sum(net_minor) DESC, isrc, upc, title, artist LIMIT $2 OFFSET $3`,
      [id, take, skip],
    );
  }

  private async assertExists(id: UUID): Promise<void> {
    if (!(await this.dataSource.getRepository(ReportFile).existsBy({ id }))) {
      throw new NotFoundException('Report not found');
    }
  }
}
