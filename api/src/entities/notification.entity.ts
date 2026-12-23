import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { UUID } from '../types/common.types';
import { User } from './user.entity';

export enum NotificationKind {
  RELEASE_APPROVED = 'RELEASE_APPROVED',
  RELEASE_SENT_BACK = 'RELEASE_SENT_BACK',
  RELEASE_DELIVERED = 'RELEASE_DELIVERED',
  RELEASE_LIVE = 'RELEASE_LIVE',
  RELEASE_TAKEN_DOWN = 'RELEASE_TAKEN_DOWN',
  ARTIST_VERIFIED = 'ARTIST_VERIFIED',
  ARTIST_REFUSED = 'ARTIST_REFUSED',
  ARTIST_NEEDS_INFO = 'ARTIST_NEEDS_INFO',
  SPLIT_REQUESTED = 'SPLIT_REQUESTED',
  SPLIT_AGREED = 'SPLIT_AGREED',
  SPLIT_DECLINED = 'SPLIT_DECLINED',
  PAYOUT_PAID = 'PAYOUT_PAID',
  PAYOUT_DECLINED = 'PAYOUT_DECLINED',
  PAYOUT_FAILED = 'PAYOUT_FAILED',
}

/** One line under the bell (UI-6). The words are the client's, in the reader's language. */
@Entity('notifications')
@Index('IDX_notifications_user', ['userId', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_notifications' })
  id!: UUID;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: UUID;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_notifications_user' })
  user?: User;

  @Column({ type: 'varchar', length: 40 })
  kind!: NotificationKind;

  /** The title or name it is about; empty when it is about none. */
  @Column({ type: 'varchar', length: 255 })
  subject!: string;

  /** The page it opens. */
  @Column({ type: 'varchar', length: 255 })
  path!: string;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt!: Date | null;
}
