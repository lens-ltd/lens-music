import {
  BadRequestException,
  ConflictException,
  GoneException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { createReadStream } from 'fs';
import { open } from 'fs/promises';
import { DataSource, EntityManager, In, Not } from 'typeorm';
import { errorText } from '../../common/safe-log';
import { ReleaseStatus } from '../../constants/release.constants';
import { DeliveryPartner } from '../../entities/delivery-partner.entity';
import { ReportFile, ReportFileStatus } from '../../entities/report-file.entity';
import { SalesLine } from '../../entities/sales-line.entity';
import { UUID } from '../../types/common.types';
import { PACKAGE_STORAGE, PackageStorage } from '../delivery/packaging/package-storage';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';
import { parseDsrFlatFile, ReportFormatError, ReportLine } from './dsr-flat-file.parser';

export const IMPORT_REPORT_JOB = 'reports.import';
const BATCH = 500;

/** Sales only count for releases Lens has approved: anyone can type any code on a draft. */
const NOT_ON_SALE = [
  ReleaseStatus.DRAFT,
  ReleaseStatus.VALIDATED,
  ReleaseStatus.REVIEW,
];

const sha256Of = async (path: string): Promise<string> => {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
};

const isGzip = async (path: string): Promise<boolean> => {
  const file = await open(path, 'r');
  try {
    const { buffer } = await file.read(Buffer.alloc(2), 0, 2, 0);
    return buffer[0] === 0x1f && buffer[1] === 0x8b;
  } finally {
    await file.close();
  }
};

/** Takes in sales reports (RPT-1): a file is kept, read by a job, and used whole or not at all. */
@Injectable()
export class ReportsService implements OnModuleInit {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(PACKAGE_STORAGE) private readonly storage: PackageStorage,
  ) {}

  onModuleInit() {
    this.queue.register<{ reportId: UUID }>(IMPORT_REPORT_JOB, ({ reportId }) => this.import(reportId));
  }

  async receive(
    file: { path: string; originalname: string; size: number },
    partnerId: UUID,
    actorId: UUID,
  ): Promise<ReportFile> {
    if (!file.size) throw new BadRequestException('The file is empty');
    if (!(await this.dataSource.getRepository(DeliveryPartner).existsBy({ id: partnerId }))) {
      throw new NotFoundException('Partner not found');
    }
    const files = this.dataSource.getRepository(ReportFile);
    const sha256 = await sha256Of(file.path);
    const known = await files.findOneBy({ sha256 });
    if (known) throw new ConflictException('This file was already uploaded');

    const packed = await isGzip(file.path);
    const storageKey = `reports/${sha256}.tsv${packed ? '.gz' : ''}`;
    await this.storage.save(storageKey, file.path);
    const added = await files
      .createQueryBuilder()
      .insert()
      .values({
        partnerId,
        sha256,
        storageKey,
        // Only shown, never used as a path.
        name: file.originalname.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 255) || 'report.tsv',
        sizeBytes: String(file.size),
        uploadedById: actorId,
      })
      // Sent twice at the same moment.
      .orIgnore()
      .returning('id')
      .execute();
    const id = (added.raw as Array<{ id: UUID }>)[0]?.id;
    if (!id) throw new ConflictException('This file was already uploaded');
    await this.queue.enqueue(IMPORT_REPORT_JOB, { reportId: id });
    return files.findOneByOrFail({ id });
  }

  /** Reads a failed file again, or looks again for the releases of lines without one. */
  async run(id: UUID): Promise<ReportFile> {
    const files = this.dataSource.getRepository(ReportFile);
    const report = await files.findOneBy({ id });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status === ReportFileStatus.IMPORTED) {
      await this.dataSource.transaction((manager) => this.match(manager, id));
    } else if (report.status === ReportFileStatus.FAILED) {
      const stored = await this.storage.open(report.storageKey);
      if (!stored) throw new GoneException('The file is no longer kept. Ask the partner for a new one.');
      stored.stream.destroy();
      await files.update({ id, status: ReportFileStatus.FAILED }, { status: ReportFileStatus.WAITING });
      await this.queue.enqueue(IMPORT_REPORT_JOB, { reportId: id });
    } else {
      throw new ConflictException('This report is already being read');
    }
    return files.findOneByOrFail({ id });
  }

  private async import(id: UUID): Promise<void> {
    const files = this.dataSource.getRepository(ReportFile);
    // IMPORTING too: a restart in the middle left nothing behind but the status.
    const claimed = await files.update(
      { id, status: In([ReportFileStatus.WAITING, ReportFileStatus.IMPORTING]) },
      { status: ReportFileStatus.IMPORTING },
    );
    if (!claimed.affected) return;
    try {
      await this.dataSource.transaction(async (manager) => {
        const report = await manager
          .getRepository(ReportFile)
          .findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (report.status !== ReportFileStatus.IMPORTING) return;
        await this.read(manager, report);
      });
    } catch (error) {
      const issues =
        error instanceof ReportFormatError
          ? error.issues
          : [{ message: 'Something went wrong while the report was read. Try again.' }];
      this.logger.warn(`Report ${id} was not imported: ${errorText(error)}`);
      await files.update(id, { status: ReportFileStatus.FAILED, issues, lineCount: 0, matchedCount: 0 });
    }
  }

  private async read(manager: EntityManager, report: ReportFile): Promise<void> {
    const stored = await this.storage.open(report.storageKey);
    if (!stored) throw new ReportFormatError([{ message: 'The file is no longer kept' }]);
    const files = manager.getRepository(ReportFile);
    let batch: ReportLine[] = [];
    let lineCount = 0;
    const save = async () => {
      if (!batch.length) return;
      await manager.getRepository(SalesLine).insert(
        batch.map((line) => ({ ...line, reportFileId: report.id })),
      );
      lineCount += batch.length;
      batch = [];
    };

    const issues = await parseDsrFlatFile(
      stored.stream,
      { isPacked: report.storageKey.endsWith('.gz') },
      async ({ messageId, fileNumber, periodStart, periodEnd }) => {
        // Two copies of one report at the same moment: the second waits here.
        await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
          `report ${report.partnerId} ${messageId} ${fileNumber}`,
        ]);
        const same = await files.findOneBy({
          id: Not(report.id),
          partnerId: report.partnerId,
          messageId,
          fileNumber,
          status: ReportFileStatus.IMPORTED,
        });
        if (same) {
          throw new ReportFormatError([
            { message: `This report was already imported from "${same.name}"` },
          ]);
        }
        await files.update(report.id, { messageId, fileNumber, periodStart, periodEnd });
      },
      async (line) => {
        batch.push(line);
        if (batch.length >= BATCH) await save();
      },
    );
    await save();
    await files.update(report.id, {
      status: ReportFileStatus.IMPORTED,
      importedAt: new Date(),
      lineCount,
      issues,
    });
    await this.match(manager, report.id);
  }

  /** By the recording first, then by the release. A record that was deleted since still earned it. */
  private async match(manager: EntityManager, id: UUID): Promise<void> {
    await manager.getRepository(ReportFile).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    // What is in the accounts stays as it was; the rest may belong elsewhere by now.
    await manager.query(
      `UPDATE sales_lines SET track_id = NULL, release_id = NULL
        WHERE report_file_id = $1 AND ledger_transaction_id IS NULL AND release_id IS NOT NULL`,
      [id],
    );
    await manager.query(
      `UPDATE sales_lines line
          SET track_id = found.track_id, release_id = found.release_id
         FROM (
           SELECT DISTINCT ON (wanted.isrc) wanted.isrc, track.id AS track_id, release.id AS release_id
             FROM (SELECT DISTINCT isrc FROM sales_lines
                    WHERE report_file_id = $1 AND release_id IS NULL AND isrc IS NOT NULL) wanted
             JOIN tracks track ON track.isrc = wanted.isrc
             JOIN releases release ON release.id = track.release_id AND release.revision_of_id IS NULL AND release.status::text <> ALL($2)
            ORDER BY wanted.isrc, (track.deleted_at IS NULL) DESC, track.created_at DESC
         ) found
        WHERE line.report_file_id = $1 AND line.release_id IS NULL AND line.isrc = found.isrc`,
      [id, NOT_ON_SALE],
    );
    // A UPC may come with or without the zeros in front.
    await manager.query(
      `UPDATE sales_lines line SET release_id = found.release_id
         FROM (
           SELECT DISTINCT ON (wanted.upc) wanted.upc, release.id AS release_id
             FROM (SELECT DISTINCT upc FROM sales_lines
                    WHERE report_file_id = $1 AND release_id IS NULL AND isrc IS NULL AND upc IS NOT NULL) wanted
             JOIN releases release ON ltrim(release.upc, '0') = ltrim(wanted.upc, '0')
              AND release.revision_of_id IS NULL AND release.status::text <> ALL($2)
            ORDER BY wanted.upc, (release.deleted_at IS NULL) DESC, release.created_at DESC
         ) found
        WHERE line.report_file_id = $1 AND line.release_id IS NULL AND line.isrc IS NULL AND line.upc = found.upc`,
      [id, NOT_ON_SALE],
    );
    await manager.query(
      `UPDATE report_files SET matched_count =
         (SELECT count(*) FROM sales_lines WHERE report_file_id = $1 AND release_id IS NOT NULL)
        WHERE id = $1`,
      [id],
    );
  }
}
