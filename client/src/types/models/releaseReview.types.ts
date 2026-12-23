import { ReleaseStatus } from './release.types';

export interface ReviewPerson {
  id: string;
  name: string;
}

/** GET /releases/:id/review */
export interface ReleaseReview {
  status: ReleaseStatus;
  claimedBy: ReviewPerson | null;
  claimedAt: string | null;
  claimMinutes: number;
  /** Primary artists that belong to another workspace than the release. */
  artistsFromElsewhere: ReviewPerson[];
  /** What the reviewer has to confirm before approving. */
  checklist: string[];
  /** Why a release can be sent back. */
  reasons: string[];
}

/** One status change of a release (GET /releases/:id/history). */
export interface ReleaseHistoryStep {
  id: string;
  from: ReleaseStatus;
  to: ReleaseStatus;
  reasonCode: string | null;
  note: string | null;
  checklist: string[] | null;
  occurredAt: string;
  /** Nobody when Lens moved it by itself. */
  actor: ReviewPerson | null;
}
