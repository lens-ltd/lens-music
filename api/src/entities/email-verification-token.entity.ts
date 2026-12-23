import { Column, Entity, Index } from 'typeorm';
import { AbstractEntity } from './abstract.entity';

/**
 * The link sent to a new sign-up to prove the address is theirs (VER-6). One
 * per user; asking again replaces it. Only a hash of the token is kept, so a
 * read of this table does not yield a working link.
 */
@Entity('email_verification_tokens')
@Index(['userId'], { unique: true })
@Index(['tokenHash'], { unique: true })
export class EmailVerificationToken extends AbstractEntity {
  @Column({ name: 'user_id', type: 'uuid', nullable: false })
  userId!: string;

  @Column({ name: 'token_hash', type: 'varchar', length: 64, nullable: false })
  tokenHash!: string;

  /** The link of an open sign-up, whose confirmation is followed by the welcome email. */
  @Column({ name: 'is_sign_up', type: 'boolean', nullable: false, default: false })
  isSignUp!: boolean;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: false })
  expiresAt!: Date;
}
