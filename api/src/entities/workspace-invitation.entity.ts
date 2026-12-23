import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { WorkspaceRole } from '../constants/workspace.constants';
import { UUID } from '../types/common.types';
import { AbstractEntity } from './abstract.entity';
import { User } from './user.entity';
import { Workspace } from './workspace.entity';

/**
 * A place in a workspace held for an address that has no account yet. It
 * becomes a membership once an account proves it owns the address.
 */
@Entity('workspace_invitations')
@Index(['workspaceId', 'email'], { unique: true })
export class WorkspaceInvitation extends AbstractEntity {
  @Column({ name: 'workspace_id', type: 'uuid' })
  workspaceId!: UUID;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace?: Workspace;

  @Index()
  @Column({ name: 'email', type: 'varchar', length: 255 })
  email!: string;

  @Column({ name: 'role', type: 'enum', enum: WorkspaceRole, default: WorkspaceRole.VIEWER })
  role!: WorkspaceRole;

  @Column({ name: 'invited_by_id', type: 'uuid', nullable: true })
  invitedById!: UUID | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invited_by_id' })
  invitedBy?: User | null;
}
