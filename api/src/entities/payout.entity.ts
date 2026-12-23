import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { UUID } from '../types/common.types';
import { LedgerTransaction } from './ledger.entity';
import { Workspace } from './workspace.entity';

export enum PayoutStatus {
  REQUESTED = 'REQUESTED',
  /** Out of the balance and on its way. */
  APPROVED = 'APPROVED',
  PAID = 'PAID',
  DECLINED = 'DECLINED',
  CANCELLED = 'CANCELLED',
  /** It did not arrive; the money is back in the balance. */
  FAILED = 'FAILED',
}

/** Money on its way from a workspace's balance to its owner (MONEY-7). Holds no bank details. */
@Entity('payouts')
@Index('IDX_payouts_workspace', ['workspaceId', 'createdAt'])
@Index('IDX_payouts_status', ['status', 'createdAt'])
@Index('IDX_payouts_open', ['workspaceId'], { unique: true, where: `"status" = 'REQUESTED'` })
@Check('CHK_payouts_amount', '"amount_minor" > 0')
@Check('CHK_payouts_two_people', '"approved_by_id" <> "requested_by_id"')
export class Payout {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_payouts' })
  id!: UUID;

  @Column({ name: 'workspace_id', type: 'uuid' })
  workspaceId!: UUID;

  @Column({ name: 'status', type: 'varchar', length: 20, default: PayoutStatus.REQUESTED })
  status!: PayoutStatus;

  /** What leaves the balance, in whole minor units. */
  @Column({ name: 'currency', type: 'char', length: 3 })
  currency!: string;

  @Column({ name: 'amount_minor', type: 'bigint' })
  amountMinor!: string;

  /** What the owner receives. The amount is known once the rate is. */
  @Column({ name: 'paid_currency', type: 'char', length: 3 })
  paidCurrency!: string;

  @Column({ name: 'paid_minor', type: 'bigint', nullable: true })
  paidMinor!: string | null;

  @Column({ name: 'rate', type: 'numeric', precision: 24, scale: 12, nullable: true })
  rate!: string | null;

  /** Who sends the money. */
  @Column({ name: 'provider', type: 'varchar', length: 20 })
  provider!: string;

  /** The bank's or provider's name for the transfer. */
  @Column({ name: 'reference', type: 'varchar', length: 255, nullable: true })
  reference!: string | null;

  /** Why it was declined or failed. */
  @Column({ name: 'reason', type: 'varchar', length: 500, nullable: true })
  reason!: string | null;

  /** No foreign keys to people: the record of a payout outlives them. */
  @Column({ name: 'requested_by_id', type: 'uuid' })
  requestedById!: UUID;

  @Column({ name: 'approved_by_id', type: 'uuid', nullable: true })
  approvedById!: UUID | null;

  @Column({ name: 'conversion_id', type: 'uuid', nullable: true })
  conversionId!: UUID | null;

  @Column({ name: 'transaction_id', type: 'uuid', nullable: true })
  transactionId!: UUID | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** When it was paid, declined, cancelled or failed. */
  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt!: Date | null;

  @ManyToOne(() => Workspace, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'workspace_id', foreignKeyConstraintName: 'FK_payouts_workspace' })
  workspace?: Workspace;

  @ManyToOne(() => LedgerTransaction, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'conversion_id', foreignKeyConstraintName: 'FK_payouts_conversion' })
  conversion?: LedgerTransaction;

  @ManyToOne(() => LedgerTransaction, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'transaction_id', foreignKeyConstraintName: 'FK_payouts_transaction' })
  transaction?: LedgerTransaction;
}
