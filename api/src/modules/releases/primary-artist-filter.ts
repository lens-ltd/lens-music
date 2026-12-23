/**
 * Limits a query on `release` to one primary artist, given `artistId`. This is
 * how "acting as" an artist filters what is shown; it grants nothing.
 */
export const HAS_PRIMARY_ARTIST = `EXISTS (
  SELECT 1 FROM "release_contributors" acting
  WHERE acting."release_id" = release.id AND acting."contributor_id" = :artistId
    AND acting."role" = 'PRIMARY_ARTIST')`;
