import { IsNotEmpty, IsString } from 'class-validator';
import { Column, Entity, OneToMany, Unique } from 'typeorm';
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

  // AVATAR URL
  @Column({ name: 'avatar_url', type: 'varchar', length: 255, nullable: true })
  avatarUrl?: string;
}
