import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { UUID } from '../types/common.types';
import { Role } from './role.entity';
import { User } from './user.entity';

/**
 * A role a user holds (RBAC-1). A user can hold any number; what they may do
 * is the union of the permissions of all of them.
 */
@Entity('user_roles')
@Unique(['userId', 'roleId'])
export class UserRole {
  @PrimaryGeneratedColumn('uuid')
  id!: UUID;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: UUID;

  @Index()
  @Column({ name: 'role_id', type: 'uuid' })
  roleId!: UUID;

  @Column({ name: 'assigned_by_id', type: 'uuid', nullable: true })
  assignedById?: UUID | null;

  @CreateDateColumn({ name: 'assigned_at', type: 'timestamptz' })
  assignedAt!: Date;

  @ManyToOne(() => User, (user) => user.userRoles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @ManyToOne(() => Role, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'role_id' })
  role!: Role;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'assigned_by_id' })
  assignedBy?: User | null;
}
