import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { WorkspaceRole } from '../constants/workspace.constants';
import { UUID } from '../types/common.types';
import { AbstractEntity } from './abstract.entity';
import { User } from './user.entity';
import { Workspace } from './workspace.entity';

@Entity('workspace_members')
@Index(['workspaceId', 'userId'], { unique: true })
export class WorkspaceMember extends AbstractEntity {
  @Column({ name: 'workspace_id', type: 'uuid' })
  workspaceId!: UUID;

  @ManyToOne(() => Workspace, (workspace) => workspace.members, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace?: Workspace;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: UUID;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ name: 'role', type: 'enum', enum: WorkspaceRole, default: WorkspaceRole.VIEWER })
  role!: WorkspaceRole;

  @Column({ name: 'invited_by_id', type: 'uuid', nullable: true })
  invitedById!: UUID | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invited_by_id' })
  invitedBy?: User | null;
}
