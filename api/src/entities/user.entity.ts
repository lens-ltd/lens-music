import { IsNotEmpty, IsString } from 'class-validator';
import { Column, Entity, Index, OneToMany, Unique } from 'typeorm';
import { UserStatus } from '../constants/user.constants';
import { Person } from './person.entity';
import { UserRole } from './user-role.entity';

@Entity()
@Unique(['email', 'phoneNumber'])
export class User extends Person {
  // ROLES (RBAC-1): any number; permissions are the union across them.
  @OneToMany(() => UserRole, (userRole) => userRole.user)
  userRoles?: UserRole[];

  // STATUS
  @Column({ name: 'status', type: 'enum', enum: UserStatus, nullable: false, default: UserStatus.ACTIVE })
  status!: UserStatus;

  // PASSWORD
  @IsNotEmpty({ message: 'Password is required' })
  @IsString({ message: 'Password must be a string' })
  @Column({
    name: 'password',
    type: 'varchar',
    length: 255,
    nullable: false,
    select: false,
  })
  password!: string;

  /** Set for the seeded admin: nothing else works until they choose a password. */
  @Column({ name: 'must_change_password', type: 'boolean', nullable: false, default: false, select: false })
  mustChangePassword!: boolean;

  /** Until when they may put off two-step sign-in. Set when their permissions first need it (SEC-12). */
  @Column({ name: 'mfa_due_at', type: 'timestamptz', nullable: true, select: false })
  mfaDueAt?: Date | null;

  /** Kinds of email they turned off (ACCT-2), as in `NotificationEvent`. */
  @Column({ name: 'emails_off', type: 'varchar', array: true, nullable: false, default: '{}', select: false })
  emailsOff!: string[];

  /**
   * When the user proved the address is theirs (VER-6). Empty only for an
   * open sign-up that has not clicked its link yet; such a user can draft but
   * not submit.
   */
  @Column({ name: 'email_verified_at', type: 'timestamptz', nullable: true })
  emailVerifiedAt?: Date | null;

  /** When the account goes, once its owner asked for that (ACCT-6). They can cancel until then. */
  @Index('IDX_user_deletion_due', { where: '"deletion_due_at" IS NOT NULL' })
  @Column({ name: 'deletion_due_at', type: 'timestamptz', nullable: true, select: false })
  deletionDueAt?: Date | null;

  /** Set on what is left of a deleted account: a placeholder that credits and records point at. */
  @Column({ name: 'erased_at', type: 'timestamptz', nullable: true, select: false })
  erasedAt?: Date | null;

  // AVATAR URL
  @Column({ name: 'avatar_url', type: 'varchar', length: 255, nullable: true })
  avatarUrl?: string;
}
