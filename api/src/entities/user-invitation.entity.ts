import { Column, Entity, Index } from 'typeorm';
import { InvitationStatus } from '../constants/invitation.constants';
import { AbstractEntity } from './abstract.entity';

@Entity('user_invitations')
@Index(['email'], { unique: true })
@Index('UQ_user_invitations_token_hash', ['tokenHash'], { unique: true })
export class UserInvitation extends AbstractEntity {
  @Column({ name: 'name', type: 'varchar', length: 255, nullable: true })
  name!: string | null;

  @Column({ name: 'email', type: 'varchar', length: 255, nullable: false })
  email!: string;

  @Column({ name: 'phone_number', type: 'varchar', length: 255, nullable: true })
  phoneNumber!: string | null;

  /** A hash of the link that was sent, so reading this table yields no working link. */
  @Column({ name: 'token_hash', type: 'varchar', length: 64, nullable: true })
  tokenHash!: string | null;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  expiresAt!: Date | null;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 32,
    default: InvitationStatus.PENDING,
  })
  status!: InvitationStatus;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt!: Date | null;

  /** Roles the person gets when they complete the invitation; empty means the sign-up default. */
  @Column({ name: 'role_ids', type: 'uuid', array: true, default: () => "'{}'" })
  roleIds!: string[];
}
