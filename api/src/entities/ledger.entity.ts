import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UUID } from '../types/common.types';
import { DeliveryPartner } from './delivery-partner.entity';
import { Release } from './release.entity';
import { ReportFile } from './report-file.entity';
import { Track } from './track.entity';
import { Workspace } from './workspace.entity';

/*
 * The ledger (MONEY-1). Rows are only ever added: the database refuses to
 * change or delete them, and refuses entries that do not add up to zero in
 * each currency. A mistake is put right with a second, opposite transaction.
 *
 * A positive amount is money owed to the account's holder; a partner's account
 * is below zero for as long as what it reported has not been paid.
 */

export enum LedgerAccountKind {
  /** What Lens owes an artist or label. */
  WORKSPACE = 'WORKSPACE',
  /** What a partner reported and owes Lens. */
  PARTNER = 'PARTNER',
  /** Lens's own share. */
  LENS_REVENUE = 'LENS_REVENUE',
  /** The other side of a change of currency: what Lens took in and gave out. */
  EXCHANGE = 'EXCHANGE',
  /** What Lens has sent to owners. */
  PAID_OUT = 'PAID_OUT',
}

export enum LedgerTransactionKind {
  SALES = 'SALES',
  REVERSAL = 'REVERSAL',
  /** From one currency into another, at a rate that is kept with it (MONEY-4). */
  CONVERSION = 'CONVERSION',
  PAYOUT = 'PAYOUT',
}

@Entity('ledger_accounts')
@Index('IDX_ledger_accounts_workspace', ['workspaceId'], { unique: true, where: '"workspace_id" IS NOT NULL' })
@Index('IDX_ledger_accounts_partner', ['partnerId'], { unique: true, where: '"partner_id" IS NOT NULL' })
@Index('IDX_ledger_accounts_own', ['kind'], { unique: true, where: '"workspace_id" IS NULL AND "partner_id" IS NULL' })
export class LedgerAccount {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_ledger_accounts' })
  id!: UUID;

  @Column({ name: 'kind', type: 'varchar', length: 20 })
  kind!: LedgerAccountKind;

  @Column({ name: 'workspace_id', type: 'uuid', nullable: true })
  workspaceId!: UUID | null;

  @Column({ name: 'partner_id', type: 'uuid', nullable: true })
  partnerId!: UUID | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => Workspace, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'workspace_id', foreignKeyConstraintName: 'FK_ledger_accounts_workspace' })
  workspace?: Workspace;

  @ManyToOne(() => DeliveryPartner, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'partner_id', foreignKeyConstraintName: 'FK_ledger_accounts_partner' })
  partner?: DeliveryPartner;
}

@Entity('ledger_transactions')
@Index('IDX_ledger_transactions_report', ['reportFileId'])
@Index('IDX_ledger_transactions_reverses', ['reversesId'], { unique: true })
export class LedgerTransaction {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_ledger_transactions' })
  id!: UUID;

  @Column({ name: 'kind', type: 'varchar', length: 20 })
  kind!: LedgerTransactionKind;

  @Column({ name: 'report_file_id', type: 'uuid', nullable: true })
  reportFileId!: UUID | null;

  /** The transaction this one undoes. Each can be undone once. */
  @Column({ name: 'reverses_id', type: 'uuid', nullable: true })
  reversesId!: UUID | null;

  /** Only on a conversion: one whole unit of the first buys this many of the second. */
  @Column({ name: 'from_currency', type: 'char', length: 3, nullable: true })
  fromCurrency!: string | null;

  @Column({ name: 'to_currency', type: 'char', length: 3, nullable: true })
  toCurrency!: string | null;

  @Column({ name: 'rate', type: 'numeric', precision: 24, scale: 12, nullable: true })
  rate!: string | null;

  /** No foreign key: the ledger outlives the person. */
  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById!: UUID | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => ReportFile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'report_file_id', foreignKeyConstraintName: 'FK_ledger_transactions_report' })
  reportFile?: ReportFile;

  @ManyToOne(() => LedgerTransaction, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reverses_id', foreignKeyConstraintName: 'FK_ledger_transactions_reverses' })
  reverses?: LedgerTransaction;
}

@Entity('ledger_entries')
@Index('IDX_ledger_entries_transaction', ['transactionId'])
@Index('IDX_ledger_entries_account', ['accountId', 'currency'])
export class LedgerEntry {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'PK_ledger_entries',
  })
  id!: string;

  @Column({ name: 'transaction_id', type: 'uuid' })
  transactionId!: UUID;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId!: UUID;

  @Column({ name: 'currency', type: 'char', length: 3 })
  currency!: string;

  /** Whole minor units, as text. */
  @Column({ name: 'amount_minor', type: 'bigint' })
  amountMinor!: string;

  @Column({ name: 'release_id', type: 'uuid', nullable: true })
  releaseId!: UUID | null;

  @Column({ name: 'track_id', type: 'uuid', nullable: true })
  trackId!: UUID | null;

  @ManyToOne(() => LedgerTransaction, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'transaction_id', foreignKeyConstraintName: 'FK_ledger_entries_transaction' })
  transaction?: LedgerTransaction;

  @ManyToOne(() => LedgerAccount, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'account_id', foreignKeyConstraintName: 'FK_ledger_entries_account' })
  account?: LedgerAccount;

  @ManyToOne(() => Release, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'release_id', foreignKeyConstraintName: 'FK_ledger_entries_release' })
  release?: Release;

  @ManyToOne(() => Track, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'track_id', foreignKeyConstraintName: 'FK_ledger_entries_track' })
  track?: Track;
}

/**
 * Lens's share of sales from a day on (MONEY-3). The terms artists agreed to
 * name the rate, so it changes with a migration and not from a screen.
 */
@Entity('commission_rates')
export class CommissionRate {
  @Column({ name: 'effective_from', type: 'date', primary: true, primaryKeyConstraintName: 'PK_commission_rates' })
  effectiveFrom!: string;

  /** Hundredths of a percent: 1500 is 15%. */
  @Column({ name: 'basis_points', type: 'integer' })
  basisPoints!: number;
}
