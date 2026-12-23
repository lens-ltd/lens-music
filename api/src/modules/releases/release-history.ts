import { EntityManager } from 'typeorm';
import { ReleaseStatus } from '../../constants/release.constants';
import { ReleaseStatusChange } from '../../entities/release-status-change.entity';
import { Track, TrackStatus } from '../../entities/track.entity';
import { UUID } from '../../types/common.types';

/** Where the songs of a release stand, by where the release stands (LIFE-8). */
export const TRACK_STATUS_FOR: Record<ReleaseStatus, TrackStatus> = {
  [ReleaseStatus.DRAFT]: TrackStatus.DRAFT,
  [ReleaseStatus.VALIDATED]: TrackStatus.VALIDATED,
  [ReleaseStatus.REVIEW]: TrackStatus.VALIDATED,
  [ReleaseStatus.APPROVED]: TrackStatus.READY,
  [ReleaseStatus.DELIVERING]: TrackStatus.READY,
  [ReleaseStatus.DELIVERED]: TrackStatus.DELIVERED,
  [ReleaseStatus.LIVE]: TrackStatus.LIVE,
  // Stores still have it until they confirm.
  [ReleaseStatus.TAKEDOWN_REQUESTED]: TrackStatus.LIVE,
  [ReleaseStatus.TAKENDOWN]: TrackStatus.TAKENDOWN,
};

/** Writes one step of a release's history and moves its songs along. Call it in the transaction that moves the release. */
export const recordStatusChange = async (
  manager: EntityManager,
  change: {
    releaseId: UUID;
    from: ReleaseStatus;
    to: ReleaseStatus;
    actorId?: UUID | null;
    reasonCode?: string | null;
    note?: string | null;
    checklist?: readonly string[] | null;
  },
): Promise<void> => {
  await manager.getRepository(Track).update({ releaseId: change.releaseId }, { status: TRACK_STATUS_FOR[change.to] });
  await manager.getRepository(ReleaseStatusChange).save({
    releaseId: change.releaseId,
    fromStatus: change.from,
    toStatus: change.to,
    actorId: change.actorId ?? null,
    reasonCode: change.reasonCode ?? null,
    note: change.note ?? null,
    checklist: change.checklist ? [...change.checklist] : null,
  });
};
