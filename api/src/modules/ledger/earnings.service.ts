import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { canInWorkspace } from '../../common/workspace-scope';
import { getPagination, getPagingData } from '../../helpers/pagination.helper';
import { UUID } from '../../types/common.types';
import { LedgerService } from './ledger.service';

/** What a workspace earned, for its owners. */
@Injectable()
export class EarningsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerService,
  ) {}

  /** Money is for owners: an editor or viewer knows the workspace exists, so they are told why. */
  private async account(workspaceId: UUID, user: AuthUser): Promise<UUID | undefined> {
    if (!canInWorkspace(user, workspaceId, 'VIEW')) throw new NotFoundException('Workspace not found');
    if (!canInWorkspace(user, workspaceId, 'MANAGE')) {
      throw new ForbiddenException('Only an owner of this workspace can see its earnings');
    }
    const [account] = await this.dataSource.query(`SELECT id FROM ledger_accounts WHERE workspace_id = $1`, [workspaceId]);
    return account?.id;
  }

  async summary(workspaceId: UUID, user: AuthUser) {
    const accountId = await this.account(workspaceId, user);
    const [{ payoutCurrency }] = await this.dataSource.query(
      `SELECT payout_currency AS "payoutCurrency" FROM workspaces WHERE id = $1`,
      [workspaceId],
    );
    return { payoutCurrency, balances: accountId ? await this.ledger.balances(accountId) : [] };
  }

  /** Every change of the balance, newest first: one row for each transaction, release and currency. */
  async history(workspaceId: UUID, { page, size }: { page?: number; size?: number }, user: AuthUser) {
    const accountId = await this.account(workspaceId, user);
    const { take, skip } = getPagination({ page, size });
    if (!accountId) return getPagingData({ data: [[], 0], size: take, page });
    const groups = `FROM ledger_entries entry WHERE entry.account_id = $1
      GROUP BY entry.transaction_id, entry.release_id, entry.currency`;
    const [rows, [{ count }]] = await Promise.all([
      this.dataSource.query(
        `SELECT moved.id, posted.created_at AS "createdAt", posted.kind, moved.currency, moved.amount AS "amountMinor",
                release.id AS "releaseId", release.workspace_id = $4 AS "isOwn", release.title AS "releaseTitle",
                report.period_start::text AS "periodStart", report.period_end::text AS "periodEnd",
                posted.from_currency AS "fromCurrency", posted.to_currency AS "toCurrency", trim_scale(posted.rate)::text AS rate
           FROM (SELECT min(entry.id)::text AS id, min(entry.id) AS position, entry.transaction_id, entry.release_id, entry.currency,
                        sum(entry.amount_minor)::text AS amount ${groups}) moved
           JOIN ledger_transactions posted ON posted.id = moved.transaction_id
           LEFT JOIN releases release ON release.id = moved.release_id
           LEFT JOIN report_files report ON report.id = posted.report_file_id
          ORDER BY moved.position DESC LIMIT $2 OFFSET $3`,
        [accountId, take, skip, workspaceId],
      ),
      this.dataSource.query(`SELECT count(*)::int AS count FROM (SELECT 1 ${groups}) rows`, [accountId]),
    ]);
    return getPagingData({ data: [rows, count], size: take, page });
  }
}
