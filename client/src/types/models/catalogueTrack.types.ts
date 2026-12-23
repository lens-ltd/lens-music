export const LYRICS_STATES = ['NONE', 'PLAIN', 'SYNCED'] as const;
export type LyricsState = (typeof LYRICS_STATES)[number];

/** A track in a list that spans releases. */
export interface CatalogueTrack {
  id: string;
  title: string;
  titleVersion: string | null;
  isrc: string | null;
  durationMs: number;
  status: string;
  release: { id: string; title: string; status: string };
  /** The newest lyrics. The id is null when there are none. */
  lyrics: { id: string | null; state: LyricsState };
  hasAudio: boolean;
}
