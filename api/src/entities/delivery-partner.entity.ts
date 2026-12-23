import { Column, Entity, OneToMany, Unique } from 'typeorm';
import { DeliveryPartnerKind } from '../constants/delivery.constants';
import { AbstractEntity } from './abstract.entity';
import { StoreRoute } from './store-route.entity';

/** Non-secret settings of a partner. Credentials never go here. */
export interface DeliveryPartnerConfig {
  host?: string;
  port?: number;
  username?: string;
  basePath?: string;
  /** Where the partner leaves files for Lens. */
  ackPath?: string;
  /** The SFTP server's key, `SHA256:…`. Another key is refused. */
  hostKey?: string;
  baseUrl?: string;
  /** Layout and naming of a DDEX batch; the default tree when absent. */
  batchProfile?: {
    hashAlgorithm?: 'MD5' | 'SHA-256';
    /** False for a partner that wants no `BatchComplete` file. */
    manifest?: boolean;
  };
  [key: string]: unknown;
}

/**
 * Who a release is delivered to. Stores are reached through partners
 * (`StoreRoute`), so a store can move from one partner to another by changing
 * a row.
 */
@Entity('delivery_partners')
@Unique(['slug'])
export class DeliveryPartner extends AbstractEntity {
  @Column({ name: 'slug', type: 'varchar', length: 100, nullable: false })
  slug!: string;

  @Column({ name: 'name', type: 'varchar', length: 255, nullable: false })
  name!: string;

  @Column({ name: 'kind', type: 'enum', enum: DeliveryPartnerKind, nullable: false })
  kind!: DeliveryPartnerKind;

  // The ERN version the partner takes, e.g. "4.3".
  @Column({ name: 'ern_version', type: 'varchar', length: 10, nullable: true })
  ernVersion?: string;

  // The partner's DDEX party id, the recipient of every message sent to it.
  @Column({ name: 'recipient_dpid', type: 'varchar', length: 50, nullable: true })
  recipientDpid?: string;

  @Column({ name: 'config', type: 'jsonb', nullable: false, default: () => "'{}'" })
  config!: DeliveryPartnerConfig;

  // The NAME of the env var or secret that holds the credential, never the credential.
  @Column({ name: 'secret_ref', type: 'varchar', length: 255, nullable: true })
  secretRef?: string;

  // A sandbox partner only ever receives test messages.
  @Column({ name: 'is_sandbox', type: 'boolean', nullable: false, default: true })
  isSandbox!: boolean;

  @Column({ name: 'is_active', type: 'boolean', nullable: false, default: true })
  isActive!: boolean;

  @OneToMany(() => StoreRoute, (route) => route.partner)
  routes!: StoreRoute[];
}
