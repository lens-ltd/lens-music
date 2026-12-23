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

export enum InboundFileStatus {
  /** Kept as it came. Nothing can read this partner's files yet. */
  RECEIVED = 'RECEIVED',
  /** Read, and what it says is on the deliveries. */
  APPLIED = 'APPLIED',
  /** The partner's reader could not make sense of it: a person has to look. */
  UNREADABLE = 'UNREADABLE',
}

/** A file a partner left for Lens, such as an acknowledgement, kept word for word. */
@Entity('partner_inbound_files')
@Unique('UQ_partner_inbound_files_version', ['partnerId', 'name', 'sha256'])
@Index('IDX_partner_inbound_files_status', ['status'])
export class PartnerInboundFile {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_partner_inbound_files' })
  id!: UUID;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: UUID;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'sha256', type: 'char', length: 64 })
  sha256!: string;

  @Column({ name: 'size_bytes', type: 'integer' })
  sizeBytes!: number;

  /** On the partner's server, in seconds. With the size it tells a changed file from a known one. */
  @Column({ name: 'modified_at', type: 'integer' })
  modifiedAt!: number;

  @Column({ name: 'content', type: 'bytea', select: false })
  content!: Buffer;

  @Column({ name: 'status', type: 'varchar', length: 20, default: InboundFileStatus.RECEIVED })
  status!: InboundFileStatus;

  @Column({ name: 'error', type: 'text', nullable: true })
  error!: string | null;

  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  receivedAt!: Date;

  @ManyToOne(() => DeliveryPartner, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'partner_id', foreignKeyConstraintName: 'FK_partner_inbound_files_partner' })
  partner?: DeliveryPartner;
}
