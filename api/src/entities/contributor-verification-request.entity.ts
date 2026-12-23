import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { VerificationRequestStatus } from '../constants/contributor.constants';
import { UUID } from '../types/common.types';
import { AbstractEntity } from './abstract.entity';
import { Contributor } from './contributor.entity';
import { User } from './user.entity';

/**
 * One ask to verify a contributor, with the evidence given and the decision
 * taken (VER-1). A contributor can have several over time: each new ask is a
 * new row, so the history of asks and decisions is the table itself. The
 * contributor's own `verificationStatus` always follows the newest row.
 */
@Entity('contributor_verification_requests')
@Index(['contributorId', 'createdAt'])
export class ContributorVerificationRequest extends AbstractEntity {
  @Column({ name: 'contributor_id', type: 'uuid' })
  contributorId!: UUID;

  @Column({ name: 'requested_by_id', type: 'uuid', nullable: true })
  requestedById!: UUID | null;

  @Index()
  @Column({
    name: 'status',
    type: 'enum',
    enum: VerificationRequestStatus,
    default: VerificationRequestStatus.PENDING,
  })
  status!: VerificationRequestStatus;

  /** Evidence: addresses of the artist's official store and social profiles. */
  @Column({ name: 'links', type: 'jsonb', default: () => "'[]'" })
  links!: string[];

  /** Evidence: what the requester wants the reviewer to know. */
  @Column({ name: 'note', type: 'text', nullable: true })
  note!: string | null;

  @Column({ name: 'reviewed_by_id', type: 'uuid', nullable: true })
  reviewedById!: UUID | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt!: Date | null;

  /** One of `VERIFICATION_REASONS` for the decision taken. */
  @Column({ name: 'reason_code', type: 'varchar', length: 60, nullable: true })
  reasonCode!: string | null;

  /** The reviewer's words to the requester. */
  @Column({ name: 'reason_note', type: 'text', nullable: true })
  reasonNote!: string | null;

  /** The reviewer working on it, so two do not decide the same request. */
  @Column({ name: 'claimed_by_id', type: 'uuid', nullable: true })
  claimedById!: UUID | null;

  @Column({ name: 'claimed_at', type: 'timestamptz', nullable: true })
  claimedAt!: Date | null;

  @ManyToOne(() => Contributor, (contributor) => contributor.verificationRequests, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'contributor_id' })
  contributor!: Contributor;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'requested_by_id' })
  requestedBy?: User | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy?: User | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'claimed_by_id' })
  claimedBy?: User | null;
}
