import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { UUID } from '../types/common.types';
import { ReportFile } from './report-file.entity';
import { LedgerTransaction } from './ledger.entity';
import { Release } from './release.entity';
import { Track } from './track.entity';

/**
 * One line of a sales report. Amounts are exact, in minor units of the
 * currency, and may have a fraction: a stream is worth less than a cent.
 * They are rounded only when they are added up.
 */
@Entity('sales_lines')
@Index('IDX_sales_lines_report_row', ['reportFileId', 'rowNumber'], { unique: true })
@Index('IDX_sales_lines_track', ['trackId'])
@Index('IDX_sales_lines_release', ['releaseId'])
@Index('IDX_sales_lines_ledger', ['ledgerTransactionId'])
export class SalesLine {
  @PrimaryGeneratedColumn('identity', {
    type: 'bigint',
    generatedIdentity: 'ALWAYS',
    primaryKeyConstraintName: 'PK_sales_lines',
  })
  id!: string;

  @Column({ name: 'report_file_id', type: 'uuid' })
  reportFileId!: UUID;

  /** The line in the file it came from. */
  @Column({ name: 'row_number', type: 'integer' })
  rowNumber!: number;

  @Column({ name: 'isrc', type: 'varchar', length: 12, nullable: true })
  isrc!: string | null;

  @Column({ name: 'upc', type: 'varchar', length: 14, nullable: true })
  upc!: string | null;

  @Column({ name: 'title', type: 'varchar', length: 500, nullable: true })
  title!: string | null;

  @Column({ name: 'artist', type: 'varchar', length: 500, nullable: true })
  artist!: string | null;

  /** The shop, as the report names it. */
  @Column({ name: 'store', type: 'varchar', length: 255 })
  store!: string;

  @Column({ name: 'territory', type: 'varchar', length: 20 })
  territory!: string;

  @Column({ name: 'sale_date', type: 'date' })
  saleDate!: string;

  @Column({ name: 'use_type', type: 'varchar', length: 60 })
  useType!: string;

  @Column({ name: 'commercial_model', type: 'varchar', length: 60 })
  commercialModel!: string;

  @Column({ name: 'units', type: 'numeric', precision: 30, scale: 12 })
  units!: string;

  @Column({ name: 'currency', type: 'char', length: 3 })
  currency!: string;

  @Column({ name: 'gross_minor', type: 'numeric', precision: 34, scale: 12 })
  grossMinor!: string;

  /** What the partner owes for it. */
  @Column({ name: 'net_minor', type: 'numeric', precision: 34, scale: 12 })
  netMinor!: string;

  @Column({ name: 'track_id', type: 'uuid', nullable: true })
  trackId!: UUID | null;

  @Column({ name: 'release_id', type: 'uuid', nullable: true })
  releaseId!: UUID | null;

  /** Set once the line is in the accounts. */
  @Column({ name: 'ledger_transaction_id', type: 'uuid', nullable: true })
  ledgerTransactionId!: UUID | null;

  @ManyToOne(() => LedgerTransaction, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ledger_transaction_id', foreignKeyConstraintName: 'FK_sales_lines_ledger' })
  ledgerTransaction?: LedgerTransaction;

  @ManyToOne(() => ReportFile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'report_file_id', foreignKeyConstraintName: 'FK_sales_lines_report' })
  reportFile?: ReportFile;

  @ManyToOne(() => Track, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'track_id', foreignKeyConstraintName: 'FK_sales_lines_track' })
  track?: Track;

  @ManyToOne(() => Release, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'release_id', foreignKeyConstraintName: 'FK_sales_lines_release' })
  release?: Release;
}
