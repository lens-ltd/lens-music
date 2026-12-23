import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export enum AuthAttemptOutcome {
  FAILED = 'FAILED',
  SUCCEEDED = 'SUCCEEDED',
  /** Turned away without a check, after too many failures. */
  REFUSED = 'REFUSED',
  /** Not a try: the owner proved who they are another way, so the count starts again. */
  CLEARED = 'CLEARED',
}

/** One try to sign in (SEC-18). Kept for 30 days, with a hash in place of the address. */
@Entity('auth_attempts')
@Index('IDX_auth_attempts_email', ['emailHash', 'createdAt'])
export class AuthAttempt {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_auth_attempts' })
  id!: string;

  @Column({ name: 'email_hash', type: 'char', length: 64 })
  emailHash!: string;

  @Column({ name: 'ip', type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ name: 'outcome', type: 'varchar', length: 10 })
  outcome!: AuthAttemptOutcome;

  @Index('IDX_auth_attempts_created_at')
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
