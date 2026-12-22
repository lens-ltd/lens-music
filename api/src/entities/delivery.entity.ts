import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, Unique } from 'typeorm';
import { DeliveryStatus, DeliveryType } from '../constants/delivery.constants';
import { UUID } from '../types/common.types';
import { AbstractEntity } from './abstract.entity';
import { DeliveryEvent } from './delivery-event.entity';
import { DeliveryPartner } from './delivery-partner.entity';
import { Release } from './release.entity';
import { User } from './user.entity';

export interface DeliveryError {
  message: string;
  /** Which step failed: validation, packaging, sending. */
  stage?: string;
  /** Validator output or partner response, line by line. */
  details?: string[];
}

/**
 * One send of one release to one partner. The row exists before any byte
 * leaves and is the only thing that moves a store's delivery status.
 */
@Entity('deliveries')
@Unique(['idempotencyKey'])
@Index(['releaseId', 'partnerId'])
@Index(['status'])
export class Delivery extends AbstractEntity {
  @Column({ name: 'release_id', type: 'uuid', nullable: false })
  releaseId!: UUID;

  @Column({ name: 'partner_id', type: 'uuid', nullable: false })
  partnerId!: UUID;

  @Column({ name: 'type', type: 'enum', enum: DeliveryType, nullable: false })
  type!: DeliveryType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: DeliveryStatus,
    nullable: false,
    default: DeliveryStatus.QUEUED,
  })
  status!: DeliveryStatus;

  @Column({ name: 'attempt', type: 'integer', nullable: false, default: 0 })
  attempt!: number;

  // sha256 of release, partner, type and content: an unchanged resend is a no-op.
  @Column({ name: 'idempotency_key', type: 'char', length: 64, nullable: false })
  idempotencyKey!: string;

  // The stores this delivery covers.
  @Column({ name: 'store_ids', type: 'uuid', array: true, nullable: false, default: () => "'{}'" })
  storeIds!: UUID[];

  @Column({ name: 'message_id', type: 'varchar', length: 255, nullable: true })
  messageId?: string;

  @Column({ name: 'batch_id', type: 'varchar', length: 100, nullable: true })
  batchId?: string;

  // The partner's own id for the release, once it gives one.
  @Column({ name: 'partner_release_id', type: 'varchar', length: 255, nullable: true })
  partnerReleaseId?: string;

  // Where the built package is kept.
  @Column({ name: 'package_key', type: 'varchar', length: 1024, nullable: true })
  packageKey?: string;

  @Column({ name: 'package_size_bytes', type: 'bigint', nullable: true })
  packageSizeBytes?: number;

  @Column({ name: 'error', type: 'jsonb', nullable: true })
  error?: DeliveryError | null;

  @Column({ name: 'queued_at', type: 'timestamptz', nullable: true })
  queuedAt?: Date;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt?: Date;

  @Column({ name: 'acknowledged_at', type: 'timestamptz', nullable: true })
  acknowledgedAt?: Date;

  @Column({ name: 'requested_by_id', type: 'uuid', nullable: true })
  requestedById?: UUID;

  @ManyToOne(() => Release, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'release_id' })
  release!: Release;

  @ManyToOne(() => DeliveryPartner, { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'partner_id' })
  partner!: DeliveryPartner;

  @ManyToOne(() => User, { onDelete: 'SET NULL', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'requested_by_id' })
  requestedBy?: User;

  @OneToMany(() => DeliveryEvent, (event) => event.delivery)
  events!: DeliveryEvent[];
}
