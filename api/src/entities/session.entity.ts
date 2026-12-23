import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { UUID } from '../types/common.types';
import { User } from './user.entity';

export enum SessionEndReason {
  SIGNED_OUT = 'SIGNED_OUT',
  ACCOUNT_DELETED = 'ACCOUNT_DELETED',
  /** Ended from another session of the same person. */
  ENDED_BY_USER = 'ENDED_BY_USER',
  PASSWORD_CHANGED = 'PASSWORD_CHANGED',
  PASSWORD_RESET = 'PASSWORD_RESET',
  EMAIL_CHANGED = 'EMAIL_CHANGED',
  DEACTIVATED = 'DEACTIVATED',
  MFA_RESET = 'MFA_RESET',
  /** A refresh token came back after it was replaced: someone else may hold it. */
  TOKEN_REUSED = 'TOKEN_REUSED',
}

/** One browser someone is signed in with (SEC-6). Holds hashes of its refresh token, never the token. */
@Entity('sessions')
@Index('IDX_sessions_user_id', ['userId'])
export class Session {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_sessions' })
  id!: UUID;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: UUID;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_sessions_user_id' })
  user?: User;

  @Column({ name: 'token_hash', type: 'char', length: 64, select: false })
  tokenHash!: string;

  /** The token before this one, still accepted for a moment after the change. */
  @Column({ name: 'previous_token_hash', type: 'char', length: 64, nullable: true, select: false })
  previousTokenHash!: string | null;

  @Column({ name: 'rotated_at', type: 'timestamptz', nullable: true })
  rotatedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'last_used_at', type: 'timestamptz' })
  lastUsedAt!: Date;

  @Index('IDX_sessions_expires_at')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @Column({ name: 'revoked_reason', type: 'varchar', length: 30, nullable: true })
  revokedReason!: SessionEndReason | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 255, nullable: true })
  userAgent!: string | null;

  @Column({ name: 'ip', type: 'varchar', length: 64, nullable: true })
  ip!: string | null;
}
