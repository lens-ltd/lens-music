import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { UUID } from '../types/common.types';
import { AbstractEntity } from './abstract.entity';
import { DeliveryPartner } from './delivery-partner.entity';
import { Store } from './store.entity';

/** The partner that carries a store. The highest-priority active route wins. */
@Entity('store_routes')
@Unique(['storeId', 'partnerId'])
export class StoreRoute extends AbstractEntity {
  @Column({ name: 'store_id', type: 'uuid', nullable: false })
  storeId!: UUID;

  @Column({ name: 'partner_id', type: 'uuid', nullable: false })
  partnerId!: UUID;

  // What the partner calls this store.
  @Column({ name: 'partner_store_code', type: 'varchar', length: 100, nullable: true })
  partnerStoreCode?: string;

  @Column({ name: 'priority', type: 'integer', nullable: false, default: 0 })
  priority!: number;

  @Column({ name: 'is_active', type: 'boolean', nullable: false, default: true })
  isActive!: boolean;

  @ManyToOne(() => Store, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store!: Store;

  @ManyToOne(() => DeliveryPartner, (partner) => partner.routes, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'partner_id' })
  partner!: DeliveryPartner;
}
