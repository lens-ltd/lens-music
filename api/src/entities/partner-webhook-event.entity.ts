import { CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { UUID } from '../types/common.types';
import { DeliveryPartner } from './delivery-partner.entity';

/** A webhook event already handled, so that a repeat of it does nothing. */
@Entity('partner_webhook_events')
export class PartnerWebhookEvent {
  @PrimaryColumn({
    name: 'partner_id',
    type: 'uuid',
    primaryKeyConstraintName: 'PK_partner_webhook_events',
  })
  partnerId!: UUID;

  @PrimaryColumn({
    name: 'event_id',
    type: 'varchar',
    length: 255,
    primaryKeyConstraintName: 'PK_partner_webhook_events',
  })
  eventId!: string;

  @Index('IDX_partner_webhook_events_received_at')
  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  receivedAt!: Date;

  @ManyToOne(() => DeliveryPartner, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'partner_id', foreignKeyConstraintName: 'FK_partner_webhook_events_partner' })
  partner?: DeliveryPartner;
}
