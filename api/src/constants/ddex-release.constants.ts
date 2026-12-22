import { ReleaseType } from './release.constants';

/**
 * Maps a release type to a value of the ERN 4 ReleaseType list. That list has
 * no compilation or mixtape, so both are sent as albums.
 */
export const RELEASE_TYPE_TO_DDEX_VALUE: Record<ReleaseType, string> = {
  [ReleaseType.ALBUM]: 'Album',
  [ReleaseType.EP]: 'EP',
  [ReleaseType.SINGLE]: 'Single',
  [ReleaseType.COMPILATION]: 'Album',
  [ReleaseType.MIXTAPE]: 'Album',
};
