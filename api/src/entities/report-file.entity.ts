import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { UUID } from '../types/common.types';
import { DeliveryPartner } from './delivery-partner.entity';

export enum ReportFileStatus {
  WAITING = 'WAITING',
  IMPORTING = 'IMPORTING',
  IMPORTED = 'IMPORTED',
  /** Nothing of it was kept but the reasons. */
  FAILED = 'FAILED',
}

/** Something wrong with a report. `row` is absent when it is about the whole file. */
export interface ReportIssue {
  row?: number;
  message: string;
}

/** A sales report a partner sent. The same bytes are taken once. */
@Entity('report_files')
@Unique('UQ_report_files_sha256', ['sha256'])
@Index('IDX_report_files_created_at', ['createdAt'])
export class ReportFile {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_report_files' })
  id!: UUID;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: UUID;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'sha256', type: 'char', length: 64 })
  sha256!: string;

  @Column({ name: 'size_bytes', type: 'bigint' })
  sizeBytes!: string;

  @Column({ name: 'storage_key', type: 'varchar', length: 255 })
  storageKey!: string;

  @Column({ name: 'status', type: 'varchar', length: 20, default: ReportFileStatus.WAITING })
  status!: ReportFileStatus;

  /** The sender's own id for the report. A second file with the same id would count sales twice. */
  @Column({ name: 'message_id', type: 'varchar', length: 255, nullable: true })
  messageId!: string | null;

  @Column({ name: 'file_number', type: 'integer', nullable: true })
  fileNumber!: number | null;

  @Column({ name: 'period_start', type: 'date', nullable: true })
  periodStart!: string | null;

  @Column({ name: 'period_end', type: 'date', nullable: true })
  periodEnd!: string | null;

  @Column({ name: 'line_count', type: 'integer', default: 0 })
  lineCount!: number;

  @Column({ name: 'matched_count', type: 'integer', default: 0 })
  matchedCount!: number;

  /** Why it failed, or what to check although it was imported. */
  @Column({ name: 'issues', type: 'jsonb', default: () => "'[]'" })
  issues!: ReportIssue[];

  @Column({ name: 'uploaded_by_id', type: 'uuid', nullable: true })
  uploadedById!: UUID | null;

  @Column({ name: 'imported_at', type: 'timestamptz', nullable: true })
  importedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => DeliveryPartner, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'partner_id', foreignKeyConstraintName: 'FK_report_files_partner' })
  partner?: DeliveryPartner;
}
