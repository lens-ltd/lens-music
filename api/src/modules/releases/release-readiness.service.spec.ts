import { ContributorRole } from '../../constants/contributor.constants';
import {
  ReleaseGenreType,
  ReleaseTerritoryMode,
  ReleaseType,
} from '../../constants/release.constants';
import { AudioFileType } from '../../entities/audio-file.entity';
import { Release } from '../../entities/release.entity';
import {
  evaluateArtistRules,
  ReadinessIssue,
  summarizeProgress,
} from './release-readiness.service';

const TODAY = new Date('2026-12-22T09:00:00Z');
const OPTIONS = { today: TODAY, leadTimeDays: 7 };

type Fixture = Release & { mainArtistCount: number };

const audio = (overrides: Record<string, unknown> = {}) => ({
  isPrimary: true,
  fileType: AudioFileType.WAV,
  sampleRate: 44100,
  bitDepth: 16,
  checksumSha256: 'b'.repeat(64),
  ...overrides,
});

const track = (overrides: Record<string, unknown> = {}) => ({
  id: 'track-1',
  title: 'Intro',
  trackNumber: 1,
  discNumber: 1,
  audioFiles: [audio()],
  trackContributors: [{ role: ContributorRole.SONGWRITER }],
  ...overrides,
});

const build = (overrides: Record<string, unknown> = {}): Fixture =>
  ({
    title: 'First light',
    type: ReleaseType.SINGLE,
    primaryLanguage: 'en',
    releaseAsap: true,
    autoAddNewStores: true,
    territoryMode: ReleaseTerritoryMode.WORLDWIDE,
    territories: [],
    coverArtUrl: 'https://res.cloudinary.com/x/cover.jpg',
    coverArtWidth: 3000,
    coverArtHeight: 3000,
    coverArtChecksumSha256: 'a'.repeat(64),
    coverArtFileSizeBytes: 1024,
    releaseStores: [],
    tracks: [track()],
    genres: [{ type: ReleaseGenreType.PRIMARY }],
    mainArtistCount: 1,
    ...overrides,
  }) as unknown as Fixture;

const codes = (issues: ReadinessIssue[]) => issues.map((issue) => issue.code);
const run = (overrides: Record<string, unknown> = {}) =>
  evaluateArtistRules(build(overrides), OPTIONS);

describe('artist readiness rules', () => {
  it('passes a release with the artist inputs and nothing else', () => {
    // No type, dates, © and ℗ lines, stores, UPC or ISRC: defaults fill those.
    expect(run()).toEqual([]);
    expect(summarizeProgress([])).toEqual({ done: 8, total: 8 });
  });

  it('names the step and field of each missing input', () => {
    const issues = run({
      title: ' ',
      primaryLanguage: undefined,
      genres: [],
      mainArtistCount: 0,
      coverArtUrl: undefined,
      tracks: [],
    });

    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ section: 'music', field: 'tracks', code: 'tracks.missing' }),
        expect.objectContaining({ section: 'music', field: 'coverArt', code: 'cover.missing' }),
        expect.objectContaining({ section: 'details', field: 'title', code: 'title.missing' }),
        expect.objectContaining({ section: 'details', field: 'mainArtist', code: 'mainArtist.missing' }),
        expect.objectContaining({ section: 'details', field: 'genre', code: 'genre.missing' }),
        expect.objectContaining({ section: 'details', field: 'language', code: 'language.missing' }),
      ]),
    );
    expect(summarizeProgress(issues)).toEqual({ done: 1, total: 8 });
  });

  it('rejects a cover that is too small, not square or not an image', () => {
    expect(codes(run({ coverArtWidth: 1400, coverArtHeight: 1400 }))).toEqual(['cover.size']);
    expect(codes(run({ coverArtWidth: 3000, coverArtHeight: 3200 }))).toEqual(['cover.square']);
    expect(codes(run({ coverArtUrl: 'https://x/cover.webp' }))).toEqual(['cover.format']);
  });

  it('checks each audio file and says which track', () => {
    const issues = run({
      tracks: [
        track({ id: 'a', audioFiles: [] }),
        track({ id: 'b', trackNumber: 2, audioFiles: [audio({ sampleRate: 22050 })] }),
        track({ id: 'c', trackNumber: 3, audioFiles: [audio({ bitDepth: 8 })] }),
        track({ id: 'd', trackNumber: 4, audioFiles: [audio({ fileType: AudioFileType.MP3_320 })] }),
        track({ id: 'e', trackNumber: 5, audioFiles: [audio({ sampleRate: undefined, bitDepth: undefined })] }),
        track({ id: 'f', trackNumber: 6, audioFiles: [audio({ probeError: 'Not audio' })] }),
      ],
    });

    expect(issues.map((issue) => [issue.trackId, issue.code])).toEqual([
      ['a', 'audio.missing'],
      ['b', 'audio.sampleRate'],
      ['c', 'audio.bitDepth'],
      ['d', 'audio.lossless'],
      ['e', 'audio.processing'],
      ['f', 'audio.unreadable'],
    ]);
    expect(issues.every((issue) => issue.section === 'music')).toBe(true);
  });

  it('asks who wrote each track and for its title', () => {
    const issues = run({
      tracks: [track({ title: '', trackContributors: [{ role: ContributorRole.PRIMARY_ARTIST }] })],
    });
    expect(codes(issues)).toEqual(['track.title.missing', 'track.writer.missing']);
    expect(issues[1].field).toBe('tracks.track-1.writers');
  });

  it('needs a date only when the release is not as soon as possible', () => {
    expect(codes(run({ releaseAsap: false }))).toEqual(['releaseDate.missing']);
    expect(codes(run({ releaseAsap: false, digitalReleaseDate: '2026-12-22' }))).toEqual(['releaseDate.past']);
    expect(run({ releaseAsap: false, digitalReleaseDate: '2026-12-29' })).toEqual([]);
  });

  it('warns about a date inside the lead time without blocking', () => {
    const issues = run({ releaseAsap: false, digitalReleaseDate: '2026-12-25' });
    expect(issues).toEqual([
      expect.objectContaining({ code: 'releaseDate.soon', severity: 'warning' }),
    ]);
    expect(summarizeProgress(issues)).toEqual({ done: 8, total: 8 });
  });

  it('enforces date ordering', () => {
    const base = { releaseAsap: false, digitalReleaseDate: '2027-02-01' };
    expect(codes(run({ ...base, preorderDate: '2027-02-01' }))).toEqual(['preorder.afterRelease']);
    expect(codes(run({ ...base, originalReleaseDate: '2027-03-01' }))).toEqual(['original.afterRelease']);
    expect(run({ ...base, preorderDate: '2027-01-15', originalReleaseDate: '2020-05-01' })).toEqual([]);
  });

  it('validates codes the artist typed and accepts none', () => {
    expect(codes(run({ upc: 'LNS123' }))).toEqual(['upc.invalid']);
    expect(run({ upc: '036000291452' })).toEqual([]);
    expect(codes(run({ tracks: [track({ isrc: 'NOPE' })] }))).toEqual(['track.isrc.invalid']);
    expect(run({ tracks: [track({ isrc: 'USRC17607839' })] })).toEqual([]);
  });

  it('needs countries for a limited release and stores when they are chosen by hand', () => {
    expect(codes(run({ territoryMode: ReleaseTerritoryMode.INCLUDE }))).toEqual(['territories.empty']);
    expect(codes(run({ territoryMode: ReleaseTerritoryMode.EXCLUDE, territories: ['RW', 'ZZ'] }))).toEqual(['territories.invalid']);
    expect(run({ territoryMode: ReleaseTerritoryMode.INCLUDE, territories: ['RW'] })).toEqual([]);
    expect(codes(run({ autoAddNewStores: false }))).toEqual(['stores.none']);
    expect(run({ autoAddNewStores: false, releaseStores: [{ storeId: 's' }] })).toEqual([]);
  });
});
