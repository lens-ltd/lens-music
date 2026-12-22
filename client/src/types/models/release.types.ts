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

export interface ReleaseRightsLine {
  year: number;
  owner: string;
}

export interface Release extends AbstractEntity {
  title: string;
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
  reviewedAt?: string;
  reviewedById?: string;
  reviewedBy?: User | null;
  createdById?: string;
  createdBy?: User | null;
  tracks: Track[];
  genres: ReleaseGenre[];
  releaseStores?: ReleaseStore[];
  releaseLabels?: ReleaseLabel[];
}
