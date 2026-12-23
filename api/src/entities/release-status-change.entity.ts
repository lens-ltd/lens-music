import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { ReleaseStatus } from '../constants/release.constants';
import { UUID } from '../types/common.types';
import { Release } from './release.entity';
import { User } from './user.entity';

/**
 * One move of a release from a status to the next (LIFE-7), written in the
 * same transaction as the move. The audit log covers what people do through
 * the API; this also covers what jobs and stores do.
 */
@Entity('release_status_changes')
@Index(['releaseId', 'occurredAt'])
export class ReleaseStatusChange {
  @PrimaryGeneratedColumn('uuid')
  id!: UUID;

  @Column({ name: 'release_id', type: 'uuid' })
  releaseId!: UUID;

  @Column({ name: 'from_status', type: 'varchar', length: 40 })
  fromStatus!: ReleaseStatus;

  @Column({ name: 'to_status', type: 'varchar', length: 40 })
  toStatus!: ReleaseStatus;

  /** Empty when Lens moved it by itself, e.g. after a store confirmed. */
  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: UUID | null;

  /** One of `REVIEW_REASONS`, when a reviewer sent the release back. */
  @Column({ name: 'reason_code', type: 'varchar', length: 60, nullable: true })
  reasonCode!: string | null;

  @Column({ name: 'note', type: 'text', nullable: true })
  note!: string | null;

  /** What the reviewer confirmed, on an approval. */
  @Column({ name: 'checklist', type: 'jsonb', nullable: true })
  checklist!: string[] | null;

  /** `clock_timestamp()`: two moves in one transaction still sort. */
  @Column({ name: 'occurred_at', type: 'timestamptz', default: () => 'clock_timestamp()' })
  occurredAt!: Date;

  @ManyToOne(() => Release, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'release_id' })
  release?: Release;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actor_id' })
  actor?: User | null;
}
