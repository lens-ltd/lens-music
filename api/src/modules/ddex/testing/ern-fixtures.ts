import { ContributorRole } from '../../../constants/contributor.constants';
import { CommercialModelType, RightType, SoundRecordingType, UseType } from '../../../constants/ddex.constants';
import { DeliveryType } from '../../../constants/delivery.constants';
import {
  ReleaseGenreType,
  ReleaseParentalAdvisory,
  ReleaseTerritoryMode,
  ReleaseType,
} from '../../../constants/release.constants';
import { ReleaseLabelType } from '../../../constants/release-label.constants';
import { Deal } from '../../../entities/deal.entity';
import { Release } from '../../../entities/release.entity';
import { ReleaseContributor } from '../../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../../entities/release-genre.entity';
import { ReleaseLabel } from '../../../entities/release-label.entity';
import { ReleaseTerritoryDetail } from '../../../entities/release-territory-detail.entity';
import { Track } from '../../../entities/track.entity';
import { TrackContributor } from '../../../entities/track-contributor.entity';
import { TrackRightsController } from '../../../entities/track-rights-controller.entity';
import { ErnReferenceManager } from '../helpers/ern-reference-manager';
import { ErnAudioFile, ErnContext } from '../interfaces/ern-context.interface';

/**
 * Releases made up for the golden-file tests. Ids are fixed strings, dates are
 * fixed, and nothing here is read from a database, so the messages built from
 * them never change unless a builder does.
 */

const SENDER = { dpid: 'PADPIDA2026122201T', name: 'Lens Music Test Sender' };
const RECIPIENT = { dpid: 'PADPIDA2026122202R', name: 'Test Recipient' };
const UPC = '0731234567898';

const ARTIST = { id: 'c-artist', name: 'Aline Uwase', displayName: 'Aline U', isni: '0000000121032683' };
const FEATURED = { id: 'c-featured', name: 'Kivu Sound', displayName: 'Kivu Sound' };
const WRITER = { id: 'c-writer', name: 'Jean Bosco Habimana', ipi: '00123456789' };
const PRODUCER = { id: 'c-producer', name: 'Nyamirambo Beats' };

interface TrackSpec {
  title: string;
  disc?: number;
  explicit?: boolean;
  featured?: boolean;
  titleVersion?: string;
}

export interface FixtureOptions {
  title: string;
  type: ReleaseType;
  tracks: TrackSpec[];
  territoryMode?: ReleaseTerritoryMode;
  territories?: string[];
  messageType?: DeliveryType;
  takedownDate?: string;
  preorderDate?: string;
  withLabel?: boolean;
  territoryTitle?: { territory: string; title: string };
}

const isrc = (index: number) => `RWA012600${String(index + 1).padStart(3, '0')}`;
const hex = (seed: number, length: number) =>
  Array.from({ length }, (_, i) => ((seed * 7 + i * 3) % 16).toString(16)).join('');

function credit<T>(base: object, contributor: object, role: ContributorRole, sequenceNumber: number): T {
  return {
    ...base,
    contributorId: (contributor as { id: string }).id,
    contributor,
    role,
    sequenceNumber,
  } as unknown as T;
}

export function buildErnFixture(options: FixtureOptions): ErnContext {
  const releaseDate = '2027-01-15';
  const explicit = options.tracks.some((track) => track.explicit);
  const territoryMode = options.territoryMode ?? ReleaseTerritoryMode.WORLDWIDE;
  const territories = options.territories ?? [];

  const release = {
    id: 'release-0001',
    title: options.title,
    type: options.type,
    upc: UPC,
    catalogNumber: `LM-${UPC}`,
    primaryLanguage: 'rw',
    metadataLanguage: 'en',
    parentalAdvisory: explicit ? ReleaseParentalAdvisory.EXPLICIT : ReleaseParentalAdvisory.NOT_EXPLICIT,
    pLine: { year: 2027, owner: options.withLabel ? 'Kigali Records' : 'Aline U' },
    cLine: { year: 2027, owner: options.withLabel ? 'Kigali Records' : 'Aline U' },
    originalReleaseDate: releaseDate,
    digitalReleaseDate: releaseDate,
    preorderDate: options.preorderDate,
    territoryMode,
    territories,
  } as unknown as Release;

  const tracks: Track[] = [];
  const trackContributorsMap = new Map<string, TrackContributor[]>();
  const trackRightsControllersMap = new Map<string, TrackRightsController[]>();
  const audioFiles = new Map<string, ErnAudioFile>();
  const numberOnDisc = new Map<number, number>();

  options.tracks.forEach((spec, index) => {
    const id = `track-${String(index + 1).padStart(2, '0')}`;
    const disc = spec.disc ?? 1;
    const trackNumber = (numberOnDisc.get(disc) ?? 0) + 1;
    numberOnDisc.set(disc, trackNumber);
    tracks.push({
      id,
      title: spec.title,
      titleVersion: spec.titleVersion,
      isrc: isrc(index),
      discNumber: disc,
      trackNumber,
      durationMs: 180000 + index * 7500,
      parentalAdvisory: spec.explicit
        ? ReleaseParentalAdvisory.EXPLICIT
        : ReleaseParentalAdvisory.NOT_EXPLICIT,
      audioLanguage: 'rw',
      soundRecordingType: SoundRecordingType.MUSICAL_WORK_SOUND_RECORDING,
      isBonusTrack: false,
      isInstrumental: false,
    } as unknown as Track);

    const base = { trackId: id };
    const credits = [
      credit<TrackContributor>(base, ARTIST, ContributorRole.PRIMARY_ARTIST, 1),
      credit<TrackContributor>(base, WRITER, ContributorRole.COMPOSER, 2),
      credit<TrackContributor>(base, WRITER, ContributorRole.LYRICIST, 2),
      credit<TrackContributor>(base, PRODUCER, ContributorRole.PRODUCER, 3),
    ];
    if (spec.featured) {
      credits.push(credit<TrackContributor>(base, FEATURED, ContributorRole.FEATURED_ARTIST, 4));
    }
    trackContributorsMap.set(id, credits);
    trackRightsControllersMap.set(id, [
      {
        trackId: id,
        contributorId: ARTIST.id,
        contributor: ARTIST,
        controllerName: ARTIST.displayName,
        rightType: RightType.MAKING_AVAILABLE_RIGHT,
        territories: [],
        rightSharePercentage: '100.00',
      } as unknown as TrackRightsController,
    ]);
    audioFiles.set(id, {
      uri: `resources/${UPC}_${String(disc).padStart(2, '0')}_${String(trackNumber).padStart(3, '0')}.wav`,
      sizeBytes: 31752044 + index * 1323000,
      hashAlgorithm: 'MD5',
      hash: hex(index + 1, 32),
      codec: 'PCM',
      container: 'WAV',
      sampleRateHz: 44100,
      bitDepth: 16,
      channels: 2,
    });
  });

  const scope =
    territoryMode === ReleaseTerritoryMode.INCLUDE
      ? { territories, excludedTerritories: [] }
      : territoryMode === ReleaseTerritoryMode.EXCLUDE
        ? { territories: [], excludedTerritories: territories }
        : { territories: [], excludedTerritories: [] };
  const deal = (commercialModelType: CommercialModelType, useType: UseType) =>
    ({
      releaseId: release.id,
      commercialModelType,
      useType,
      ...scope,
      startDate: releaseDate,
      isActive: true,
      generated: true,
    }) as unknown as Deal;

  return {
    release,
    tracks,
    releaseContributors: [
      credit<ReleaseContributor>({ releaseId: release.id }, ARTIST, ContributorRole.PRIMARY_ARTIST, 1),
    ],
    trackContributorsMap,
    releaseLabels: options.withLabel
      ? [
          {
            releaseId: release.id,
            labelId: 'label-0001',
            type: ReleaseLabelType.PRIMARY,
            label: { id: 'label-0001', name: 'Kigali Records' },
          } as unknown as ReleaseLabel,
        ]
      : [],
    deals: [
      deal(CommercialModelType.SUBSCRIPTION, UseType.ON_DEMAND_STREAM),
      deal(CommercialModelType.ADVERTISEMENT_SUPPORTED, UseType.ON_DEMAND_STREAM),
      deal(CommercialModelType.PAY_AS_YOU_GO, UseType.PERMANENT_DOWNLOAD),
    ],
    trackRightsControllersMap,
    genres: [
      { type: ReleaseGenreType.PRIMARY, genre: { name: 'Afrobeats' } },
      { type: ReleaseGenreType.SECONDARY, genre: { name: 'R&B' } },
    ] as unknown as ReleaseGenre[],
    territoryDetails: options.territoryTitle
      ? ([{ releaseId: release.id, ...options.territoryTitle }] as unknown as ReleaseTerritoryDetail[])
      : [],
    sender: SENDER,
    recipient: RECIPIENT,
    messageId: 'LENS-delivery-0001-1',
    createdAt: new Date('2026-12-22T18:45:00Z'),
    isTest: true,
    type: options.messageType ?? DeliveryType.INSERT,
    takedownDate: options.takedownDate,
    avsVersionId: '12',
    audioFiles: options.messageType === DeliveryType.TAKEDOWN ? new Map() : audioFiles,
    coverFile:
      options.messageType === DeliveryType.TAKEDOWN
        ? undefined
        : {
            uri: `resources/${UPC}.jpg`,
            sizeBytes: 2413567,
            hashAlgorithm: 'MD5',
            hash: hex(99, 32),
            codec: 'JPEG',
            width: 3000,
            height: 3000,
          },
    refs: new ErnReferenceManager(),
  };
}

const names = (count: number, prefix: string): TrackSpec[] =>
  Array.from({ length: count }, (_, index) => ({ title: `${prefix} ${index + 1}` }));

/** The seven messages the golden files cover. */
export const GOLDEN_FIXTURES: Record<string, FixtureOptions> = {
  single: {
    title: 'Night Bus to Nyamirambo',
    type: ReleaseType.SINGLE,
    tracks: [{ title: 'Night Bus to Nyamirambo' }],
  },
  'ep-six-tracks': {
    title: 'Umuseke',
    type: ReleaseType.EP,
    tracks: names(6, 'Umuseke Part'),
    withLabel: true,
    preorderDate: '2027-01-01',
  },
  'album-two-discs': {
    title: 'Imisozi Igihumbi',
    type: ReleaseType.ALBUM,
    tracks: [
      ...names(4, 'Hill').map((track) => ({ ...track, disc: 1 })),
      ...names(4, 'Valley').map((track) => ({ ...track, disc: 2 })),
    ],
    withLabel: true,
  },
  'explicit-track': {
    title: 'Ukuri',
    type: ReleaseType.SINGLE,
    tracks: [{ title: 'Ukuri', explicit: true }, { title: 'Ukuri', titleVersion: 'Clean Edit' }],
  },
  'featured-artist': {
    title: 'Inshuti',
    type: ReleaseType.SINGLE,
    tracks: [{ title: 'Inshuti', featured: true }],
  },
  'territory-excluded': {
    title: 'Hanze',
    type: ReleaseType.SINGLE,
    tracks: [{ title: 'Hanze' }],
    territoryMode: ReleaseTerritoryMode.EXCLUDE,
    territories: ['US', 'CA'],
    territoryTitle: { territory: 'FR', title: 'Dehors' },
  },
  takedown: {
    title: 'Night Bus to Nyamirambo',
    type: ReleaseType.SINGLE,
    tracks: [{ title: 'Night Bus to Nyamirambo' }],
    messageType: DeliveryType.TAKEDOWN,
    takedownDate: '2027-06-30',
  },
};
