import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UUID } from '../types/common.types';
import { Track } from './track.entity';
import { User } from './user.entity';
import { Workspace } from './workspace.entity';

export enum SplitSheetStatus {
  /** Somebody has not answered yet. Nothing changes until they do. */
  WAITING = 'WAITING',
  ACTIVE = 'ACTIVE',
  DECLINED = 'DECLINED',
  /** The owner took it back, or replaced it, before everyone had answered. */
  WITHDRAWN = 'WITHDRAWN',
}

export enum SplitShareStatus {
  WAITING = 'WAITING',
  ACCEPTED = 'ACCEPTED',
  DECLINED = 'DECLINED',
}

/**
 * Who gets what part of a track's earnings, for sales from a day on (MONEY-5).
 * A sheet is never edited: a change is a new sheet that everybody agrees to.
 */
@Entity('split_sheets')
@Index('IDX_split_sheets_track', ['trackId', 'effectiveFrom'])
@Index('IDX_split_sheets_waiting', ['trackId'], { unique: true, where: `"status" = 'WAITING'` })
export class SplitSheet {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_split_sheets' })
  id!: UUID;

  @Column({ name: 'track_id', type: 'uuid' })
  trackId!: UUID;

  @Column({ name: 'effective_from', type: 'date' })
  effectiveFrom!: string;

  @Column({ name: 'status', type: 'varchar', length: 20, default: SplitSheetStatus.WAITING })
  status!: SplitSheetStatus;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById!: UUID | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => Track, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'track_id', foreignKeyConstraintName: 'FK_split_sheets_track' })
  track?: Track;

  @OneToMany(() => SplitShare, (share) => share.sheet)
  shares?: SplitShare[];
}

@Entity('split_shares')
@Index('IDX_split_shares_sheet_email', ['sheetId', 'email'], { unique: true })
@Index('IDX_split_shares_email', ['email'])
@Index('IDX_split_shares_user', ['userId'])
@Check('CHK_split_shares_basis_points', '"basis_points" BETWEEN 0 AND 10000')
export class SplitShare {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_split_shares' })
  id!: UUID;

  @Column({ name: 'sheet_id', type: 'uuid' })
  sheetId!: UUID;

  /** Who was asked. Null is the workspace that owns the release, whichever that is on the day. */
  @Column({ name: 'email', type: 'varchar', length: 255, nullable: true })
  email!: string | null;

  /** Hundredths of a percent. Zero asks somebody to agree to no longer having a share. */
  @Column({ name: 'basis_points', type: 'integer' })
  basisPoints!: number;

  @Column({ name: 'status', type: 'varchar', length: 20, default: SplitShareStatus.WAITING })
  status!: SplitShareStatus;

  /** Who accepted, and the workspace the money goes to. */
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId!: UUID | null;

  @Column({ name: 'workspace_id', type: 'uuid', nullable: true })
  workspaceId!: UUID | null;

  @Column({ name: 'answered_at', type: 'timestamptz', nullable: true })
  answeredAt!: Date | null;

  @ManyToOne(() => SplitSheet, (sheet) => sheet.shares, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sheet_id', foreignKeyConstraintName: 'FK_split_shares_sheet' })
  sheet?: SplitSheet;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_split_shares_user' })
  user?: User;

  @ManyToOne(() => Workspace, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'workspace_id', foreignKeyConstraintName: 'FK_split_shares_workspace' })
  workspace?: Workspace;
}
