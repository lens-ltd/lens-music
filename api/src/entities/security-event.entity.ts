import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { UUID } from '../types/common.types';

export enum SecurityEventKind {
  FAILED_SIGN_IN = 'FAILED_SIGN_IN',
  LOCKOUT = 'LOCKOUT',
  SESSION_REUSED = 'SESSION_REUSED',
  PERMISSION_REFUSED = 'PERMISSION_REFUSED',
  RATE_LIMITED = 'RATE_LIMITED',
  MFA_CHANGED = 'MFA_CHANGED',
  ROLE_CHANGED = 'ROLE_CHANGED',
  MASTER_OPENED = 'MASTER_OPENED',
}

/**
 * Something worth watching (SEC-24). The audit log says what people changed;
 * this says what was tried, refused or handed out. Kept for 12 months.
 */
@Entity('security_events')
@Index('IDX_security_events_kind_created_at', ['kind', 'createdAt'])
export class SecurityEvent {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_security_events' })
  id!: UUID;

  @Index('IDX_security_events_created_at')
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'kind', type: 'varchar', length: 30 })
  kind!: SecurityEventKind;

  /** Who did it, when they were signed in. */
  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: UUID | null;

  /** The account it was done to, when that is someone else. */
  @Column({ name: 'subject_id', type: 'uuid', nullable: true })
  subjectId!: UUID | null;

  /** The address a failed sign-in was for, hashed: it may belong to nobody here. */
  @Column({ name: 'email_hash', type: 'varchar', length: 64, nullable: true })
  emailHash!: string | null;

  @Column({ name: 'ip', type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ name: 'details', type: 'jsonb', nullable: true })
  details!: Record<string, unknown> | null;
}

/** When each alert was last sent, so a rule sends at most one email an hour. */
@Entity('security_alerts')
export class SecurityAlert {
  @PrimaryColumn({ name: 'rule', type: 'varchar', length: 40, primaryKeyConstraintName: 'PK_security_alerts' })
  rule!: string;

  @Column({ name: 'sent_at', type: 'timestamptz' })
  sentAt!: Date;
}
