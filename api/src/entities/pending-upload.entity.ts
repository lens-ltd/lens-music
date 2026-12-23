import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * A place in storage the API has signed an upload for, until the uploaded file
 * is registered (SEC-5). What is still here a day later was never used, and is
 * removed from storage. Only files this database signed for are ever removed,
 * so two environments can share one storage account.
 */
@Entity('pending_uploads')
export class PendingUpload {
  @PrimaryColumn({ name: 'public_id', type: 'varchar', length: 512, primaryKeyConstraintName: 'PK_pending_uploads' })
  publicId!: string;

  @Index('IDX_pending_uploads_created_at')
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
