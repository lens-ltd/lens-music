import { render } from '@testing-library/react';
import { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { I18nProvider } from '@/i18n/i18n';
import { messages } from '@/i18n/messages';
import {
  ReadinessIssue,
  Release,
  ReleaseParentalAdvisory,
  ReleaseStatus,
  ReleaseTerritoryMode,
} from '@/types/models/release.types';
import { AudioFileType, Track } from '@/types/models/track.types';
import { formFromRelease } from './wizard.helpers';

export const track = (overrides: Partial<Track> = {}): Track =>
  ({
    id: 'track-1',
    title: 'Night bus',
    trackNumber: 1,
    discNumber: 1,
    parentalAdvisory: ReleaseParentalAdvisory.NOT_EXPLICIT,
    audioFiles: [
      {
        id: 'audio-1',
        isPrimary: true,
        fileType: AudioFileType.WAV,
        sampleRate: 44100,
        bitDepth: 16,
        durationMs: 221000,
        probedAt: '2026-12-22T10:00:00Z',
      },
    ],
    trackContributors: [],
    ...overrides,
  }) as unknown as Track;

export const release = (overrides: Partial<Release> = {}): Release =>
  ({
    id: 'release-1',
    title: 'Daybreak',
    status: ReleaseStatus.DRAFT,
    releaseAsap: true,
    autoAddNewStores: true,
    territoryMode: ReleaseTerritoryMode.WORLDWIDE,
    territories: [],
    primaryLanguage: 'en',
    mainArtists: [{ contributorId: 'artist-1', name: 'Imena' }],
    genres: [],
    releaseStores: [],
    releaseLabels: [],
    tracks: [track()],
    ...overrides,
  }) as unknown as Release;

/** What `useWizard()` returns, over a fixture release. */
export const wizardValue = (
  value: Release = release(),
  issues: ReadinessIssue[] = [],
  overrides: Record<string, unknown> = {},
) => ({
  release: value,
  form: formFromRelease(value),
  readiness: {
    ready: !issues.some((issue) => issue.severity === 'error'),
    issues,
    progress: { done: 8 - issues.length, total: 8 },
    leadTimeDays: 7,
    earliestReleaseDate: '2026-12-29',
  },
  issues,
  step: 'details' as const,
  goToStep: vi.fn(),
  save: vi.fn(),
  flush: vi.fn().mockResolvedValue(true),
  saveState: 'idle' as const,
  savedAt: undefined,
  refresh: vi.fn().mockResolvedValue(undefined),
  focusField: vi.fn(),
  openSetup: vi.fn(),
  uploads: {
    items: [],
    add: vi.fn(),
    retry: vi.fn(),
    dismiss: vi.fn(),
    isUploading: false,
    canRetry: () => true,
  },
  ...overrides,
});

/** A trigger and state pair, as an RTK Query mutation hook returns. */
export const mutation = (result: unknown = {}) => {
  const trigger = vi.fn(() => ({ unwrap: () => Promise.resolve(result) }));
  return [trigger, { isLoading: false }] as const;
};

/** A lazy query hook whose trigger resolves to `result`. */
export const lazyQuery = (result: unknown = {}) => {
  const trigger = vi.fn(() => ({ unwrap: () => Promise.resolve(result) }));
  return [trigger, { isFetching: false, isError: false }] as const;
};

export const renderStep = (ui: ReactElement) => {
  // English whatever the test machine's locale is.
  Object.defineProperty(window.navigator, 'language', { value: 'en-GB', configurable: true });
  if (!document.getElementById('modal')) {
    const portal = document.createElement('div');
    portal.id = 'modal';
    document.body.appendChild(portal);
  }
  return render(
    <MemoryRouter>
      <I18nProvider messages={messages}>{ui}</I18nProvider>
    </MemoryRouter>,
  );
};
