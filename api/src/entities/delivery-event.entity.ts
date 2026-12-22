import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { DeliveryEventSource } from '../constants/delivery.constants';
import { UUID } from '../types/common.types';
import { AbstractEntity } from './abstract.entity';
import { Delivery } from './delivery.entity';
import { Store } from './store.entity';

/**
 * What happened to a delivery, in order. Append-only: rows are never changed
 * or removed, and the delivery timeline reads them as they are.
 */
@Entity('delivery_events')
@Index(['deliveryId', 'occurredAt'])
export class DeliveryEvent extends AbstractEntity {
  @Column({ name: 'delivery_id', type: 'uuid', nullable: false })
  deliveryId!: UUID;

  // Absent when the event is about the whole delivery.
  @Column({ name: 'store_id', type: 'uuid', nullable: true })
  storeId?: UUID;

  @Column({ name: 'source', type: 'enum', enum: DeliveryEventSource, nullable: false })
  source!: DeliveryEventSource;

  // e.g. QUEUED, BUILT, SENT, ACCEPTED, LIVE, FAILED, RETRIED.
  @Column({ name: 'kind', type: 'varchar', length: 50, nullable: false })
  kind!: string;

  @Column({ name: 'message', type: 'text', nullable: true })
  message?: string;

  @Column({ name: 'payload', type: 'jsonb', nullable: true })
  payload?: unknown;

  @Column({ name: 'occurred_at', type: 'timestamptz', nullable: false, default: () => 'now()' })
  occurredAt!: Date;

  @ManyToOne(() => Delivery, (delivery) => delivery.events, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'delivery_id' })
  delivery!: Delivery;

  @ManyToOne(() => Store, { onDelete: 'SET NULL', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store?: Store;
}
