import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { PartnerEntityType } from '../constants/delivery.constants';
import { UUID } from '../types/common.types';
import { AbstractEntity } from './abstract.entity';
import { DeliveryPartner } from './delivery-partner.entity';

/** A partner's own id for one of our labels, artists, releases or tracks. */
@Entity('partner_entity_maps')
@Unique(['partnerId', 'entityType', 'entityId'])
export class PartnerEntityMap extends AbstractEntity {
  @Column({ name: 'partner_id', type: 'uuid', nullable: false })
  partnerId!: UUID;

  @Column({ name: 'entity_type', type: 'enum', enum: PartnerEntityType, nullable: false })
  entityType!: PartnerEntityType;

  @Column({ name: 'entity_id', type: 'uuid', nullable: false })
  entityId!: UUID;

  @Column({ name: 'partner_entity_id', type: 'varchar', length: 255, nullable: false })
  partnerEntityId!: string;

  @ManyToOne(() => DeliveryPartner, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'partner_id' })
  partner!: DeliveryPartner;
}
