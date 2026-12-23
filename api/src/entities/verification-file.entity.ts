import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { UUID } from '../types/common.types';
import { ContributorVerificationRequest } from './contributor-verification-request.entity';
import { Workspace } from './workspace.entity';

/** A document given as evidence with a verification request (VER-1). The file itself is in private storage. */
@Entity('verification_files')
export class VerificationFile {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_verification_files' })
  id!: UUID;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Index('IDX_verification_files_request_id')
  @Column({ name: 'request_id', type: 'uuid' })
  requestId!: UUID;

  /** The requester's workspace: the contributor's own, or an outside manager's. Only its editors can open the file. */
  @Column({ name: 'workspace_id', type: 'uuid', nullable: true })
  workspaceId!: UUID | null;

  @Column({ name: 'name', type: 'varchar', length: 150 })
  name!: string;

  /** Read from the file's content, never from what the browser said. */
  @Column({ name: 'type', type: 'varchar', length: 40 })
  type!: string;

  @Column({ name: 'size_bytes', type: 'integer' })
  sizeBytes!: number;

  @Column({ name: 'storage_key', type: 'varchar', length: 200 })
  storageKey!: string;

  @ManyToOne(() => ContributorVerificationRequest, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'request_id', foreignKeyConstraintName: 'FK_verification_files_request' })
  request?: ContributorVerificationRequest;

  @ManyToOne(() => Workspace, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'workspace_id', foreignKeyConstraintName: 'FK_verification_files_workspace' })
  workspace?: Workspace | null;
}
