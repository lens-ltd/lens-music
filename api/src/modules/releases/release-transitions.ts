import { ConflictException } from '@nestjs/common';
import { ReleaseStatus } from '../../constants/release.constants';
import { UUID } from '../../types/common.types';

/**
 * Every status change a release may make (LIFE-1). Nothing else in the API
 * assigns `release.status`; it all goes through `transition()`.
 */
export const RELEASE_TRANSITIONS: Readonly<Record<ReleaseStatus, readonly ReleaseStatus[]>> = {
  [ReleaseStatus.DRAFT]: [ReleaseStatus.VALIDATED, ReleaseStatus.REVIEW],
  [ReleaseStatus.VALIDATED]: [ReleaseStatus.DRAFT, ReleaseStatus.REVIEW],
  // A rejection returns the release to its owner as a draft.
  [ReleaseStatus.REVIEW]: [ReleaseStatus.APPROVED, ReleaseStatus.DRAFT],
  [ReleaseStatus.APPROVED]: [ReleaseStatus.DELIVERING],
  [ReleaseStatus.DELIVERING]: [ReleaseStatus.DELIVERED, ReleaseStatus.LIVE],
  [ReleaseStatus.DELIVERED]: [ReleaseStatus.LIVE, ReleaseStatus.TAKEDOWN_REQUESTED],
  [ReleaseStatus.LIVE]: [ReleaseStatus.TAKEDOWN_REQUESTED],
  [ReleaseStatus.TAKEDOWN_REQUESTED]: [ReleaseStatus.TAKENDOWN],
  [ReleaseStatus.TAKENDOWN]: [],
};

/** Statuses in which the owner may still change the release and its children. */
export const EDITABLE_RELEASE_STATUSES: readonly ReleaseStatus[] = [
  ReleaseStatus.DRAFT,
  ReleaseStatus.VALIDATED,
];

export const isReleaseEditable = (status: ReleaseStatus): boolean =>
  EDITABLE_RELEASE_STATUSES.includes(status);

export const canTransition = (from: ReleaseStatus, to: ReleaseStatus): boolean =>
  RELEASE_TRANSITIONS[from]?.includes(to) ?? false;

const STATUS_LABELS: Record<ReleaseStatus, string> = {
  [ReleaseStatus.DRAFT]: 'a draft',
  [ReleaseStatus.VALIDATED]: 'ready to submit',
  [ReleaseStatus.REVIEW]: 'in review',
  [ReleaseStatus.APPROVED]: 'approved',
  [ReleaseStatus.DELIVERING]: 'being delivered',
  [ReleaseStatus.DELIVERED]: 'delivered',
  [ReleaseStatus.LIVE]: 'live',
  [ReleaseStatus.TAKEDOWN_REQUESTED]: 'awaiting takedown',
  [ReleaseStatus.TAKENDOWN]: 'taken down',
};

export const describeReleaseStatus = (status: ReleaseStatus): string =>
  STATUS_LABELS[status] ?? status;

interface TransitionSubject {
  status: ReleaseStatus;
  lastUpdatedById?: UUID;
}

/**
 * Moves a release to `to`, or throws 409 when the table does not allow it.
 * Mutates and returns the release; the caller saves it.
 */
export const transition = <T extends TransitionSubject>(
  release: T,
  to: ReleaseStatus,
  actor?: { id: UUID },
): T => {
  if (!canTransition(release.status, to)) {
    throw new ConflictException(
      `This release is ${describeReleaseStatus(release.status)} and cannot become ${describeReleaseStatus(to)}`,
    );
  }
  release.status = to;
  if (actor?.id) {
    release.lastUpdatedById = actor.id;
  }
  return release;
};
