import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { LedgerAccountKind, LedgerTransactionKind } from '../../entities/ledger.entity';
import { convertMinor, formatDecimal } from '../../helpers/money';
import { UUID } from '../../types/common.types';

export interface NewEntry {
  accountId: UUID;
  currency: string;
  amount: bigint;
  releaseId?: UUID | null;
  trackId?: UUID | null;
}

type Holder =
  | { kind: LedgerAccountKind.WORKSPACE; id: UUID }
  | { kind: LedgerAccountKind.PARTNER; id: UUID }
  | { kind: LedgerAccountKind.LENS_REVENUE | LedgerAccountKind.EXCHANGE | LedgerAccountKind.PAID_OUT };

/** The only code that writes to the ledger. Balances are added up when asked for, never stored. */
@Injectable()
export class LedgerService {
  constructor(private readonly dataSource: DataSource) {}

  /** The holder's account, opened when first needed. */
  async accountOf(manager: EntityManager, holder: Holder): Promise<UUID> {
    const values = [
      holder.kind,
      holder.kind === LedgerAccountKind.WORKSPACE ? holder.id : null,
      holder.kind === LedgerAccountKind.PARTNER ? holder.id : null,
    ];
    await manager.query(
      `INSERT INTO ledger_accounts (kind, workspace_id, partner_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      values,
    );
    const [{ id }] = await manager.query(
      `SELECT id FROM ledger_accounts
        WHERE kind = $1 AND workspace_id IS NOT DISTINCT FROM $2 AND partner_id IS NOT DISTINCT FROM $3`,
      values,
    );
    return id;
  }

  async open(
    manager: EntityManager,
    { kind, reportFileId = null, reversesId = null, actorId }: {
      kind: LedgerTransactionKind;
      reportFileId?: UUID | null;
      reversesId?: UUID | null;
      actorId: UUID;
    },
  ): Promise<UUID> {
    const [{ id }] = await manager.query(
      `INSERT INTO ledger_transactions (kind, report_file_id, reverses_id, created_by_id) VALUES ($1, $2, $3, $4) RETURNING id`,
      [kind, reportFileId, reversesId, actorId],
    );
    return id;
  }

  /** All entries of a transaction at once: the database checks that they add up to zero. */
  async write(manager: EntityManager, transactionId: UUID, entries: NewEntry[]): Promise<void> {
    const kept = entries.filter(({ amount }) => amount !== 0n);
    if (!kept.length) return;
    await manager.query(
      `INSERT INTO ledger_entries (transaction_id, account_id, currency, amount_minor, release_id, track_id)
       SELECT $1, * FROM unnest($2::uuid[], $3::text[], $4::bigint[], $5::uuid[], $6::uuid[])`,
      [
        transactionId,
        kept.map(({ accountId }) => accountId),
        kept.map(({ currency }) => currency),
        kept.map(({ amount }) => String(amount)),
        kept.map(({ releaseId }) => releaseId ?? null),
        kept.map(({ trackId }) => trackId ?? null),
      ],
    );
  }

  /** Changes an amount in an account into another currency. Returns what it became. */
  async convert(
    manager: EntityManager,
    { accountId, from, to, amount, rate, actorId }: {
      accountId: UUID;
      from: string;
      to: string;
      amount: bigint;
      /** Trillionths of a whole unit of `to` for one of `from`. */
      rate: bigint;
      actorId: UUID;
    },
  ): Promise<{ transactionId: UUID; amount: bigint }> {
    if (from === to || amount <= 0n || rate <= 0n) throw new Error('Nothing to convert');
    const converted = convertMinor(amount, from, to, rate);
    const exchange = await this.accountOf(manager, { kind: LedgerAccountKind.EXCHANGE });
    const [{ id }] = await manager.query(
      `INSERT INTO ledger_transactions (kind, from_currency, to_currency, rate, created_by_id)
       VALUES ('${LedgerTransactionKind.CONVERSION}', $1, $2, $3, $4) RETURNING id`,
      [from, to, formatDecimal(rate), actorId],
    );
    await this.write(manager, id, [
      { accountId, currency: from, amount: -amount },
      { accountId: exchange, currency: from, amount },
      { accountId: exchange, currency: to, amount: -converted },
      { accountId, currency: to, amount: converted },
    ]);
    return { transactionId: id, amount: converted };
  }

  /** Adds the opposite of a transaction. Nothing is taken away. */
  async reverse(manager: EntityManager, id: UUID, actorId: UUID): Promise<UUID> {
    const [transaction] = await manager.query(
      `SELECT kind, report_file_id AS "reportFileId",
              EXISTS (SELECT 1 FROM ledger_transactions WHERE reverses_id = $1) AS "isReversed"
         FROM ledger_transactions WHERE id = $1`,
      [id],
    );
    if (!transaction) throw new NotFoundException('Transaction not found');
    if (transaction.isReversed || transaction.kind === LedgerTransactionKind.REVERSAL) {
      throw new ConflictException('This was already undone');
    }
    const reversal = await this.open(manager, {
      kind: LedgerTransactionKind.REVERSAL,
      reportFileId: transaction.reportFileId,
      reversesId: id,
      actorId,
    });
    await manager.query(
      `INSERT INTO ledger_entries (transaction_id, account_id, currency, amount_minor, release_id, track_id)
       SELECT $2, account_id, currency, -amount_minor, release_id, track_id
         FROM ledger_entries WHERE transaction_id = $1`,
      [id, reversal],
    );
    return reversal;
  }

  /** What an account holds, per currency, in whole minor units. */
  async balances(accountId: UUID, manager: EntityManager = this.dataSource.manager): Promise<Array<{ currency: string; amountMinor: string }>> {
    return manager.query(
      `SELECT currency, sum(amount_minor)::text AS "amountMinor"
         FROM ledger_entries WHERE account_id = $1 GROUP BY currency ORDER BY currency`,
      [accountId],
    );
  }
}
