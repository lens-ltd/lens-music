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


/** How `Release.territories` is read. */
export enum ReleaseTerritoryMode {
  /** Everywhere; no country list is stored. */
  WORLDWIDE = 'WORLDWIDE',
  /** Only the listed countries. */
  INCLUDE = 'INCLUDE',
  /** Everywhere except the listed countries. */
  EXCLUDE = 'EXCLUDE',
}

/** The version of the artist agreement a submitter confirms rights under. */
export const ARTIST_AGREEMENT_VERSION = '2026-09';

/** The release type that fits a number of tracks. */
export function releaseTypeForTrackCount(count: number): ReleaseType {
  if (count >= 7) return ReleaseType.ALBUM;
  if (count >= 4) return ReleaseType.EP;
  return ReleaseType.SINGLE;
}

export enum ReleaseGenreType {
  PRIMARY = 'PRIMARY',
  SECONDARY = 'SECONDARY',
}

export interface ReleaseRightsLine {
  year: number;
  owner: string;
}

export const RELEASE_TYPE_TRACK_LIMITS: Record<
  ReleaseType,
  { min: number; max: number }
> = {
  [ReleaseType.SINGLE]: { min: 1, max: 3 },
  [ReleaseType.EP]: { min: 4, max: 6 },
  [ReleaseType.ALBUM]: { min: 7, max: Infinity },
  [ReleaseType.COMPILATION]: { min: 1, max: Infinity },
  [ReleaseType.MIXTAPE]: { min: 1, max: Infinity },
};
