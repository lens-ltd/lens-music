import { AbstractEntity } from './index.types';
import { User } from './user.types';
import { Track } from './track.types';
import { ReleaseGenre } from './releaseGenre.types';
import { ReleaseStore } from './releaseStore.types';
import { ReleaseLabel } from './releaseLabel.types';

export enum ReleaseType {
  ALBUM = 'ALBUM',
  EP = 'EP',
  SINGLE = 'SINGLE',
  COMPILATION = 'COMPILATION',
  MIXTAPE = 'MIXTAPE',
}

export enum ReleaseParentalAdvisory {
  EXPLICIT = 'EXPLICIT',
  CLEAN = 'CLEAN',
  NOT_EXPLICIT = 'NOT_EXPLICIT',
}

export enum ReleaseStatus {
  DRAFT = 'DRAFT',
  VALIDATED = 'VALIDATED',
  REVIEW = 'REVIEW',
  APPROVED = 'APPROVED',
  DELIVERING = 'DELIVERING',
  DELIVERED = 'DELIVERED',
  LIVE = 'LIVE',
  TAKEDOWN_REQUESTED = 'TAKEDOWN_REQUESTED',
  TAKENDOWN = 'TAKENDOWN',
}

/** Statuses in which the owner may still edit a release (mirrors the API's edit lock). */
export const EDITABLE_RELEASE_STATUSES: readonly ReleaseStatus[] = [
  ReleaseStatus.DRAFT,
  ReleaseStatus.VALIDATED,
];

export const isReleaseEditable = (status?: ReleaseStatus | string): boolean =>
  EDITABLE_RELEASE_STATUSES.includes(status as ReleaseStatus);

/** Only a draft can be deleted. */
export const isReleaseDeletable = (status?: ReleaseStatus | string): boolean =>
  status === ReleaseStatus.DRAFT;

/** Stores have it, so it is changed through a copy that is reviewed first. */
export const isReleaseOnStores = (status?: ReleaseStatus | string): boolean =>
  status === ReleaseStatus.DELIVERED || status === ReleaseStatus.LIVE;

/** One difference between a change and the release it is about. */
export interface ReleaseChange {
  field: string;
  track: string | null;
  before: string | string[] | null;
  after: string | string[] | null;
}

export enum ReleaseTerritoryMode {
  WORLDWIDE = 'WORLDWIDE',
  INCLUDE = 'INCLUDE',
  EXCLUDE = 'EXCLUDE',
}

export type ReadinessSection = 'music' | 'details' | 'review' | 'system';

/** One thing standing between a release and submission (GET /releases/:id/readiness). */
export interface ReadinessIssue {
  section: ReadinessSection;
  /** The field to focus, e.g. `title` or `tracks.<id>.writers`. */
  field: string;
  code: string;
  message: string;
  severity: 'error' | 'warning';
  trackId?: string;
}

export interface ReleaseReadiness {
  ready: boolean;
  issues: ReadinessIssue[];
  progress: { done: number; total: number };
  leadTimeDays: number;
  earliestReleaseDate: string;
}

/** The body of PATCH /releases/:id. Absent fields are left alone; null clears. */
export interface SaveReleasePayload {
  title?: string;
  type?: ReleaseType;
  titleVersion?: string | null;
  primaryLanguage?: string | null;
  releaseAsap?: boolean;
  digitalReleaseDate?: string | null;
  originalReleaseDate?: string | null;
  preorderDate?: string | null;
  cLine?: ReleaseRightsLine | null;
  pLine?: ReleaseRightsLine | null;
  upc?: string | null;
  description?: string | null;
  keywords?: string[];
  marketingComment?: string | null;
  mainArtistIds?: string[];
  primaryGenreId?: string | null;
  territoryMode?: ReleaseTerritoryMode;
  territories?: string[];
  autoAddNewStores?: boolean;
  storeIds?: string[];
  primaryLabelId?: string | null;
}

export interface ReleaseRightsLine {
  year: number;
  owner: string;
}

export interface Release extends AbstractEntity {
  title: string;
  /** Set on a draft of changes to a release that stores have. */
  revisionOfId?: string | null;
  /** The change that is open for this release; sent with a single release only. */
  openRevision?: { id: string; status: ReleaseStatus } | null;
  /** On a change: the stores that have the release, which it cannot leave. */
  fixedStoreIds?: string[];
  /** First primary artist; sent by the list endpoint only. */
  mainArtist?: string | null;
  upc?: string;
  version?: string;
  coverArtUrl?: string;
  coverArtWidth?: number;
  coverArtHeight?: number;
  coverArtChecksumSha256?: string;
  coverArtFileSizeBytes?: number;
  grid?: string;
  description?: string;
  keywords?: string[];
  marketingComment?: string;
  productionYear: number;
  catalogNumber?: string;
  titleVersion?: string;
  type?: ReleaseType;
  primaryLanguage?: string;
  cLine?: ReleaseRightsLine | null;
  pLine?: ReleaseRightsLine | null;
  originalReleaseDate?: string;
  digitalReleaseDate?: string;
  preorderDate?: string;
  parentalAdvisory: ReleaseParentalAdvisory;
  status: ReleaseStatus;
  metadataLanguage?: string;
  territories?: string[];
  submittedAt?: string;
  submittedById?: string;
  reviewNotes?: string;
  /** Why it was sent back; one of the review reasons. */
  reviewReasonCode?: string | null;
  /** Sent by the review queue only. */
  reviewClaimedBy?: { id: string; name: string } | null;
  artistsVerified?: boolean | null;
  reviewedAt?: string;
  reviewedById?: string;
  reviewedBy?: User | null;
  createdById?: string;
  /** The workspace that owns it. */
  workspaceId?: string;
  createdBy?: User | null;
  territoryMode?: ReleaseTerritoryMode;
  /** True for "as soon as possible": the date is worked out at submission. */
  releaseAsap?: boolean;
  /** True sends the release to every store, including ones added later. */
  autoAddNewStores?: boolean;
  rightsConfirmedAt?: string;
  /** Main artists in display order; sent with a single release only. */
  mainArtists?: { contributorId: string; name: string }[];
  tracks: Track[];
  genres: ReleaseGenre[];
  releaseStores?: ReleaseStore[];
  releaseLabels?: ReleaseLabel[];
}
