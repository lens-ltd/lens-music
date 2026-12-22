import { DeliveryType } from '../../../constants/delivery.constants';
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

/** A file as it sits in the package: the message describes these, not the upload. */
export interface ErnFile {
  /** Path inside the release folder, e.g. `resources/0123456789012_01_001.wav`. */
  uri: string;
  sizeBytes: number;
  hashAlgorithm: 'MD5' | 'SHA-256';
  hash: string;
}

export interface ErnAudioFile extends ErnFile {
  /** A value of the DDEX AudioCodecType list. */
  codec: string;
  /** A value of the DDEX ContainerFormat list, where it has one. */
  container?: string;
  sampleRateHz?: number;
  bitDepth?: number;
  channels?: number;
}

export interface ErnImageFile extends ErnFile {
  /** A value of the DDEX ImageCodecType list. */
  codec: string;
  width?: number;
  height?: number;
}

export interface ErnMessagingParty {
  dpid: string;
  name: string;
}

/** Everything one NewReleaseMessage is built from. Plain data: no database. */
export interface ErnContext {
  release: Release;
  /** Ordered by disc, then track number. */
  tracks: Track[];
  /** With `contributor` loaded. */
  releaseContributors: ReleaseContributor[];
  /** By track id, with `contributor` loaded. */
  trackContributorsMap: Map<string, TrackContributor[]>;
  /** With `label` loaded. */
  releaseLabels: ReleaseLabel[];
  /** The deals this message carries, already filtered to the delivery's stores. */
  deals: Deal[];
  trackRightsControllersMap: Map<string, TrackRightsController[]>;
  /** With `genre` loaded. */
  genres: ReleaseGenre[];
  territoryDetails: ReleaseTerritoryDetail[];

  /** Lens, never the artist. */
  sender: ErnMessagingParty;
  recipient: ErnMessagingParty;
  messageId: string;
  createdAt: Date;
  /** A sandbox partner only ever gets a TestMessage. */
  isTest: boolean;
  type: DeliveryType;
  /** For a takedown: the last day the release is offered. */
  takedownDate?: string;
  /** The version of the allowed-value sets the message is written against. */
  avsVersionId: string;

  /** By track id. Empty for a takedown, which carries no files. */
  audioFiles: Map<string, ErnAudioFile>;
  coverFile?: ErnImageFile;

  refs: ErnReferenceManager;
}
