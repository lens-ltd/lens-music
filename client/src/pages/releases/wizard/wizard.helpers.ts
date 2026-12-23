import {
  ReadinessIssue,
  Release,
  ReleaseTerritoryMode,
  SaveReleasePayload,
} from '@/types/models/release.types';
import { ReleaseGenreType } from '@/types/models/releaseGenre.types';
import { ReleaseLabelType } from '@/types/models/releaseLabel.types';
import { AudioFile, Track } from '@/types/models/track.types';

export const WIZARD_STEPS = ['music', 'details', 'review'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

export const isWizardStep = (value: unknown): value is WizardStep =>
  WIZARD_STEPS.includes(value as WizardStep);

/** Every wizard field in the shape the save takes, read from a loaded release. */
export type WizardForm = Required<
  Pick<
    SaveReleasePayload,
    | 'title'
    | 'releaseAsap'
    | 'mainArtistIds'
    | 'territoryMode'
    | 'territories'
    | 'autoAddNewStores'
    | 'storeIds'
    | 'keywords'
  >
> &
  Omit<
    SaveReleasePayload,
    | 'title'
    | 'releaseAsap'
    | 'mainArtistIds'
    | 'territoryMode'
    | 'territories'
    | 'autoAddNewStores'
    | 'storeIds'
    | 'keywords'
  >;

export const formFromRelease = (release: Release): WizardForm => ({
  title: release.title ?? '',
  type: release.type,
  titleVersion: release.titleVersion ?? null,
  primaryLanguage: release.primaryLanguage ?? null,
  releaseAsap: release.releaseAsap ?? true,
  digitalReleaseDate: release.digitalReleaseDate ?? null,
  originalReleaseDate: release.originalReleaseDate ?? null,
  preorderDate: release.preorderDate ?? null,
  cLine: release.cLine ?? null,
  pLine: release.pLine ?? null,
  upc: release.upc ?? null,
  description: release.description ?? null,
  keywords: release.keywords ?? [],
  marketingComment: release.marketingComment ?? null,
  mainArtistIds: (release.mainArtists ?? []).map((artist) => artist.contributorId),
  primaryGenreId:
    release.genres?.find((genre) => genre.type === ReleaseGenreType.PRIMARY)?.genreId ?? null,
  territoryMode: release.territoryMode ?? ReleaseTerritoryMode.WORLDWIDE,
  territories: release.territories ?? [],
  autoAddNewStores: release.autoAddNewStores ?? true,
  storeIds: (release.releaseStores ?? []).map((store) => store.storeId),
  primaryLabelId:
    release.releaseLabels?.find((label) => label.type === ReleaseLabelType.PRIMARY)?.labelId ??
    null,
});

const sameValue = (left: unknown, right: unknown): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

/**
 * What is left of the unsaved overlay after `sent` was saved: a key is dropped
 * only if the user has not changed it again while the save was in flight.
 */
export const settleOverlay = (
  overlay: SaveReleasePayload,
  sent: SaveReleasePayload,
  stillPending: SaveReleasePayload,
): SaveReleasePayload => {
  const next: Record<string, unknown> = { ...overlay };
  for (const key of Object.keys(sent)) {
    if (key in stillPending) continue;
    if (sameValue(next[key], (sent as Record<string, unknown>)[key])) delete next[key];
  }
  return next as SaveReleasePayload;
};

export const primaryAudioOf = (track: Track): AudioFile | undefined =>
  track.audioFiles?.find((file) => file.isPrimary) ?? track.audioFiles?.[0];

/** The first step that still has something blocking submission. */
export const firstBlockedStep = (issues: ReadinessIssue[]): WizardStep | null => {
  for (const step of ['music', 'details'] as const) {
    if (issues.some((issue) => issue.section === step && issue.severity === 'error')) {
      return step;
    }
  }
  return null;
};

export const stepForIssue = (issue: Pick<ReadinessIssue, 'section'>): WizardStep =>
  issue.section === 'music' ? 'music' : issue.section === 'review' ? 'review' : 'details';

export const blockersIn = (issues: ReadinessIssue[], step?: WizardStep): ReadinessIssue[] =>
  issues.filter(
    (issue) => issue.severity === 'error' && (!step || stepForIssue(issue) === step),
  );

/** `3:41` for a length in milliseconds; an em dash while it is unknown. */
export const formatDuration = (durationMs?: number | null): string => {
  if (!durationMs || durationMs <= 0) return '—';
  const seconds = Math.round(durationMs / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/** `2026-12-29` for a date picked in the user's own time zone. */
export const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const AUDIO_ACCEPT = '.wav,.wave,.flac,audio/wav,audio/x-wav,audio/flac';
export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
export const MIN_COVER_PIXELS = 3000;
export const MAX_COVER_PIXELS = 6000;
export const MAX_COVER_BYTES = 20 * 1024 * 1024;
export const COVER_ACCEPT = 'image/jpeg,image/png';

export const isLosslessFile = (file: Pick<File, 'name' | 'type'>): boolean =>
  /\.(wav|wave|flac)$/i.test(file.name) ||
  ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/flac', 'audio/x-flac'].includes(file.type);

/** Why a cover cannot be used, as a message key; null when it can. */
export const coverProblem = (image: {
  type: string;
  width: number;
  height: number;
  bytes?: number;
}): 'format' | 'size' | 'square' | 'tooBig' | 'tooHeavy' | null => {
  if (!['image/jpeg', 'image/png'].includes(image.type)) return 'format';
  if (image.width !== image.height) return 'square';
  if (image.width < MIN_COVER_PIXELS) return 'size';
  if (image.width > MAX_COVER_PIXELS) return 'tooBig';
  if ((image.bytes ?? 0) > MAX_COVER_BYTES) return 'tooHeavy';
  return null;
};

/** The message key for a cover the server refused, or null for any other failure. */
export const coverRefusal = (error: unknown): string | null => {
  const { status, data } = (error ?? {}) as { status?: unknown; data?: { code?: unknown } };
  if (status === 413) return 'tooHeavy';
  const reason = typeof data?.code === 'string' ? data.code.replace(/^cover\./, '') : '';
  return ['format', 'unreadable', 'square', 'size', 'tooBig', 'color'].includes(reason) ? reason : null;
};
