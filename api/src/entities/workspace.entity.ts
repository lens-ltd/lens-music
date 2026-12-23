import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { WorkspaceType } from '../constants/workspace.constants';
import { UUID } from '../types/common.types';
import { AbstractEntity } from './abstract.entity';
import { Label } from './label.entity';
import { User } from './user.entity';
import { WorkspaceMember } from './workspace-member.entity';

/** Owns releases, contributors and labels (ACCT-1). People reach them by being members. */
@Entity('workspaces')
export class Workspace extends AbstractEntity {
  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'type', type: 'enum', enum: WorkspaceType, default: WorkspaceType.ARTIST })
  type!: WorkspaceType;

  /** Set on the one workspace each user always has. */
  @Index({ unique: true })
  @Column({ name: 'personal_user_id', type: 'uuid', nullable: true })
  personalUserId!: UUID | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'personal_user_id' })
  personalUser?: User | null;

  /** Put on a new release of this workspace. */
  @Column({ name: 'default_label_id', type: 'uuid', nullable: true })
  defaultLabelId!: UUID | null;

  @ManyToOne(() => Label, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'default_label_id' })
  defaultLabel?: Label | null;

  /** What its earnings are paid out in (MONEY-4). Null until an owner chooses. */
  @Column({ name: 'payout_currency', type: 'char', length: 3, nullable: true })
  payoutCurrency!: string | null;

  @OneToMany(() => WorkspaceMember, (member) => member.workspace)
  members?: WorkspaceMember[];
}
