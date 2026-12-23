import { EntityManager } from 'typeorm';
import { ReleaseStatus } from '../../constants/release.constants';
import { ReleaseStatusChange } from '../../entities/release-status-change.entity';
import { UUID } from '../../types/common.types';

/** Writes one step of a release's history. Call it in the transaction that moves the release. */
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
