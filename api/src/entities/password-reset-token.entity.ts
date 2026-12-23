import { Column, Entity, Index } from 'typeorm';
import { AbstractEntity } from './abstract.entity';

@Entity('password_reset_tokens')
@Index(['userId'], { unique: true })
@Index('UQ_password_reset_tokens_token_hash', ['tokenHash'], { unique: true })
export class PasswordResetToken extends AbstractEntity {
  @Column({ name: 'user_id', type: 'uuid', nullable: false })
  userId!: string;

  /** A hash of the link that was sent, so reading this table yields no working link. */
  @Column({ name: 'token_hash', type: 'varchar', length: 64, nullable: false })
  tokenHash!: string;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: false })
  expiresAt!: Date;
}
