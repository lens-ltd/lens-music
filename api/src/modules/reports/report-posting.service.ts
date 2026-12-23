import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { LedgerAccountKind, LedgerTransactionKind } from '../../entities/ledger.entity';
import { ReportFile, ReportFileStatus } from '../../entities/report-file.entity';
import { parseDecimal } from '../../helpers/money';
import { UUID } from '../../types/common.types';
import { LedgerService, NewEntry } from '../ledger/ledger.service';
import { Sale, shareOut } from '../ledger/share-out';

/** Moves a report's sales into the accounts of the people they belong to (MONEY-3). */
@Injectable()
export class ReportPostingService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerService,
  ) {}

  /** Every line that has a release and is not in the accounts yet. Later matches can be added later. */
  async post(id: UUID, actorId: UUID): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const report = await this.lock(manager, id);
      if (report.status !== ReportFileStatus.IMPORTED) {
        throw new ConflictException('This report was not imported');
      }
      const transactionId = await this.ledger.open(manager, {
        kind: LedgerTransactionKind.SALES,
        reportFileId: id,
        actorId,
      });
      const [, taken] = await manager.query(
        `UPDATE sales_lines SET ledger_transaction_id = $2
          WHERE report_file_id = $1 AND release_id IS NOT NULL AND ledger_transaction_id IS NULL`,
        [id, transactionId],
      );
      if (!taken) throw new ConflictException('Every line with a release is already in the accounts');
      await this.ledger.write(manager, transactionId, await this.entries(manager, report, transactionId));
    });
  }

  /** Puts a mistake right: an opposite transaction, and its lines can be matched and posted again. */
  async undo(id: UUID, transactionId: UUID, actorId: UUID): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await this.lock(manager, id);
      const [posted] = await manager.query(
        `SELECT 1 FROM ledger_transactions WHERE id = $1 AND report_file_id = $2`,
        [transactionId, id],
      );
      if (!posted) throw new NotFoundException('Transaction not found');
      await this.ledger.reverse(manager, transactionId, actorId);
      await manager.query(
        `UPDATE sales_lines SET ledger_transaction_id = NULL WHERE ledger_transaction_id = $1`,
        [transactionId],
      );
    });
  }

  private async lock(manager: EntityManager, id: UUID): Promise<ReportFile> {
    const report = await manager
      .getRepository(ReportFile)
      .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  private async entries(manager: EntityManager, report: ReportFile, transactionId: UUID): Promise<NewEntry[]> {
    // The rate is the one that held on the day of the sale.
    const rows: Array<{ currency: string; owner: UUID; releaseId: UUID; trackId: UUID | null; sheetId: UUID | null; basisPoints: number; net: string }> =
      await manager.query(
        `SELECT line.currency, release.workspace_id AS owner, line.release_id AS "releaseId", line.track_id AS "trackId",
                sheet.id AS "sheetId", rate.basis_points AS "basisPoints", sum(line.net_minor)::text AS net
           FROM sales_lines line
           JOIN releases release ON release.id = line.release_id
           JOIN LATERAL (SELECT basis_points FROM commission_rates
                          WHERE effective_from <= line.sale_date ORDER BY effective_from DESC LIMIT 1) rate ON true
           LEFT JOIN LATERAL (SELECT id FROM split_sheets
                               WHERE track_id = line.track_id AND status = 'ACTIVE' AND effective_from <= line.sale_date
                               ORDER BY effective_from DESC, created_at DESC LIMIT 1) sheet ON true
          WHERE line.ledger_transaction_id = $1
          GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY 1, 2, 3, 4, 5, 6`,
        [transactionId],
      );
    const shares: Array<{ sheetId: UUID; workspaceId: UUID | null; basisPoints: number }> = await manager.query(
      `SELECT sheet_id AS "sheetId", workspace_id AS "workspaceId", basis_points AS "basisPoints"
         FROM split_shares WHERE sheet_id = ANY($1) AND basis_points > 0 ORDER BY id`,
      [[...new Set(rows.flatMap(({ sheetId }) => sheetId ?? []))]],
    );
    const partsOf = (sheetId: UUID | null, owner: UUID) =>
      sheetId
        ? shares
            .filter((share) => share.sheetId === sheetId)
            .map(({ workspaceId, basisPoints }) => ({ owner: workspaceId ?? owner, basisPoints }))
        : [{ owner, basisPoints: 10_000 }];
    const byCurrency = new Map<string, Sale[]>();
    for (const { currency, net, owner, sheetId, ...sale } of rows) {
      const exact = parseDecimal(net);
      if (exact === null) throw new Error('A sum of sales is too large to post');
      byCurrency.set(currency, [...(byCurrency.get(currency) ?? []), { ...sale, parts: partsOf(sheetId, owner), net: exact }]);
    }

    const partner = await this.ledger.accountOf(manager, { kind: LedgerAccountKind.PARTNER, id: report.partnerId });
    const accounts = new Map<string | null, UUID>([
      [null, await this.ledger.accountOf(manager, { kind: LedgerAccountKind.LENS_REVENUE })],
    ]);
    for (const { owner } of [...byCurrency.values()].flat().flatMap(({ parts }) => parts)) {
      if (!accounts.has(owner)) {
        accounts.set(owner, await this.ledger.accountOf(manager, { kind: LedgerAccountKind.WORKSPACE, id: owner as UUID }));
      }
    }
    return [...byCurrency].flatMap(([currency, sales]) => {
      const amounts = shareOut(sales);
      const total = amounts.reduce((sum, { amount }) => sum + amount, 0n);
      return [
        { accountId: partner, currency, amount: -total },
        ...amounts.map(({ owner, amount, releaseId, trackId }) => ({
          accountId: accounts.get(owner) as UUID,
          currency,
          amount,
          releaseId: releaseId as UUID,
          trackId: trackId as UUID | null,
        })),
      ];
    });
  }
}
