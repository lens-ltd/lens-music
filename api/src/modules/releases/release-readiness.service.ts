import { Injectable, NotFoundException } from '@nestjs/common';
import { MIN_COVER_PIXELS } from '../uploads/cover-image';
import { EntityManager } from 'typeorm';
import { ContributorRole } from '../../constants/contributor.constants';
import { RightType } from '../../constants/ddex.constants';
import {
  ReleaseGenreType,
  ReleaseTerritoryMode,
} from '../../constants/release.constants';
import { AudioFile, AudioFileType } from '../../entities/audio-file.entity';
import { Deal } from '../../entities/deal.entity';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { Release } from '../../entities/release.entity';
import { TrackRightsController } from '../../entities/track-rights-controller.entity';
import { Track } from '../../entities/track.entity';
import { releaseStoreHasDealCoverage } from '../../helpers/deals.helper';
import {
  isValidGRid,
  isValidIso3166Alpha2,
  isValidIso639Language,
  isValidIswc,
  isValidUpc,
} from '../../helpers/releases.helper';
import { isValidIsrc, normalizeIsrc } from '../../helpers/tracks.helper';
import { UUID } from '../../types/common.types';
import { earliestReleaseDate, toIsoDate } from './release-defaults.service';

export type ReadinessSection = 'music' | 'details' | 'review' | 'system';
export type ReadinessSeverity = 'error' | 'warning';

export interface ReadinessIssue {
  /** The wizard step that fixes it. `system` is for what defaults should have filled. */
  section: ReadinessSection;
  /** The field to focus, e.g. `title` or `tracks.<id>.writers`. */
  field: string;
  /** Stable name of the rule, for translation and tests. */
  code: string;
  message: string;
  /** An error blocks submission; a warning does not. */
  severity: ReadinessSeverity;
  trackId?: UUID;
}

export interface ReleaseReadiness {
  ready: boolean;
  issues: ReadinessIssue[];
  /** How many of the artist's inputs are in place, for "3 of 4". */
  progress: { done: number; total: number };
}

const MIN_SAMPLE_RATE = 44_100;
const MIN_BIT_DEPTH = 16;
const WRITING_ROLES = [
  ContributorRole.SONGWRITER,
  ContributorRole.COMPOSER,
  ContributorRole.LYRICIST,
];
const LOSSLESS_TYPES = [AudioFileType.WAV, AudioFileType.FLAC, AudioFileType.ORIGINAL];

export function primaryAudioOf(track: { audioFiles?: AudioFile[] }): AudioFile | undefined {
  const files = track.audioFiles ?? [];
  return files.find((file) => file.isPrimary) ?? files[0];
}

type LoadedRelease = Release & {
  mainArtistCount: number;
  /** The date stores have, when this is a change to a release. It may well be in the past. */
  dateOnStores?: string | null;
};

/**
 * What the artist still has to provide, from the same rules that gate
 * submission. Pure: it reads the release and reports, and changes nothing.
 */
export function evaluateArtistRules(
  release: LoadedRelease,
  options: { today: Date; leadTimeDays: number },
): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [];
  const add = (
    section: ReadinessSection,
    field: string,
    code: string,
    message: string,
    extra: Partial<ReadinessIssue> = {},
  ) => issues.push({ section, field, code, message, severity: 'error', ...extra });
  const tracks = [...(release.tracks ?? [])].sort(
    (left, right) =>
      left.discNumber - right.discNumber || left.trackNumber - right.trackNumber,
  );

  // --- Music: the files ---
  if (tracks.length === 0) {
    add('music', 'tracks', 'tracks.missing', 'Add at least one audio file.');
  }
  for (const track of tracks) {
    const label = track.title || `Track ${track.trackNumber}`;
    const field = `tracks.${track.id}.audio`;
    const audio = primaryAudioOf(track);
    const forTrack = { trackId: track.id };
    if (!audio) {
      add('music', field, 'audio.missing', `“${label}” has no audio file.`, forTrack);
      continue;
    }
    if (audio.probeError) {
      add('music', field, 'audio.unreadable', `The audio for “${label}” could not be read. Upload it again.`, forTrack);
      continue;
    }
    if (!audio.sampleRate || !audio.bitDepth || !audio.checksumSha256) {
      add('music', field, 'audio.processing', `The audio for “${label}” is still being checked.`, forTrack);
      continue;
    }
    if (!LOSSLESS_TYPES.includes(audio.fileType)) {
      add('music', field, 'audio.lossless', `“${label}” must be a WAV or FLAC file.`, forTrack);
    }
    if (audio.sampleRate < MIN_SAMPLE_RATE) {
      add('music', field, 'audio.sampleRate', `“${label}” must be at least 44.1 kHz.`, forTrack);
    }
    if (audio.bitDepth < MIN_BIT_DEPTH) {
      add('music', field, 'audio.bitDepth', `“${label}” must be at least 16-bit.`, forTrack);
    }
  }

  // --- Music: the cover ---
  if (!release.coverArtUrl) {
    add('music', 'coverArt', 'cover.missing', 'Add a cover image.');
  } else {
    const url = release.coverArtUrl.toLowerCase();
    if (!['.jpg', '.jpeg', '.png'].some((extension) => url.includes(extension))) {
      add('music', 'coverArt', 'cover.format', 'The cover must be a JPEG or PNG image.');
    }
    if (!release.coverArtWidth || !release.coverArtHeight) {
      add('music', 'coverArt', 'cover.unreadable', 'The cover could not be read. Upload it again.');
    } else {
      if (
        release.coverArtWidth < MIN_COVER_PIXELS ||
        release.coverArtHeight < MIN_COVER_PIXELS
      ) {
        add('music', 'coverArt', 'cover.size', 'The cover must be at least 3000 by 3000 pixels.');
      }
      if (release.coverArtWidth !== release.coverArtHeight) {
        add('music', 'coverArt', 'cover.square', 'The cover must be square.');
      }
    }
    if (!release.coverArtChecksumSha256 || release.coverArtFileSizeBytes == null) {
      add('music', 'coverArt', 'cover.unreadable', 'The cover could not be read. Upload it again.');
    }
  }

  // --- Details: the release ---
  if (!release.title?.trim()) {
    add('details', 'title', 'title.missing', 'Give the release a title.');
  }
  if (release.mainArtistCount === 0) {
    add('details', 'mainArtist', 'mainArtist.missing', 'Choose the main artist.');
  }
  if (!(release.genres ?? []).some((genre) => genre.type === ReleaseGenreType.PRIMARY)) {
    add('details', 'genre', 'genre.missing', 'Choose a genre.');
  }
  if (!release.primaryLanguage) {
    add('details', 'language', 'language.missing', 'Choose the language of the release.');
  } else if (!isValidIso639Language(release.primaryLanguage)) {
    add('details', 'language', 'language.invalid', 'Choose a language from the list.');
  }

  const todayIso = toIsoDate(options.today);
  const isDateOnStores = Boolean(release.dateOnStores) && release.digitalReleaseDate === release.dateOnStores;
  if (!release.releaseAsap && !isDateOnStores) {
    if (!release.digitalReleaseDate) {
      add('details', 'releaseDate', 'releaseDate.missing', 'Choose a release date, or release as soon as possible.');
    } else if (release.digitalReleaseDate <= todayIso) {
      add('details', 'releaseDate', 'releaseDate.past', 'The release date must be in the future.');
    } else if (
      release.digitalReleaseDate < earliestReleaseDate(options.today, options.leadTimeDays)
    ) {
      add(
        'details',
        'releaseDate',
        'releaseDate.soon',
        `Stores usually need ${options.leadTimeDays} days. A date this close may not be met.`,
        { severity: 'warning' },
      );
    }
  }
  const releaseDate = release.releaseAsap ? undefined : release.digitalReleaseDate;
  if (release.preorderDate && releaseDate && release.preorderDate >= releaseDate) {
    add('details', 'preorderDate', 'preorder.afterRelease', 'Pre-order must start before the release date.');
  }
  if (release.originalReleaseDate && releaseDate && release.originalReleaseDate > releaseDate) {
    add('details', 'originalReleaseDate', 'original.afterRelease', 'The first release date cannot be after the release date.');
  }

  if (release.upc && !isValidUpc(release.upc)) {
    add('details', 'upc', 'upc.invalid', 'This UPC is not valid.');
  }
  if (release.grid && !isValidGRid(release.grid)) {
    add('details', 'grid', 'grid.invalid', 'This GRid is not valid.');
  }

  const territories = release.territories ?? [];
  if (release.territoryMode !== ReleaseTerritoryMode.WORLDWIDE) {
    if (territories.length === 0) {
      add('details', 'territories', 'territories.empty', 'Choose at least one country, or make the release available worldwide.');
    }
    for (const code of territories) {
      if (!isValidIso3166Alpha2(code)) {
        add('details', 'territories', 'territories.invalid', `“${code}” is not a country code.`);
      }
    }
  }
  if (!release.autoAddNewStores && (release.releaseStores ?? []).length === 0) {
    add('details', 'stores', 'stores.none', 'Choose at least one store.');
  }

  // --- Details: each track ---
  for (const track of tracks) {
    const label = track.title || `Track ${track.trackNumber}`;
    const forTrack = { trackId: track.id };
    if (!track.title?.trim()) {
      add('details', `tracks.${track.id}.title`, 'track.title.missing', `Track ${track.trackNumber} needs a title.`, forTrack);
    }
    const hasWriter = (track.trackContributors ?? []).some((credit) =>
      WRITING_ROLES.includes(credit.role),
    );
    if (!hasWriter) {
      add('details', `tracks.${track.id}.writers`, 'track.writer.missing', `Say who wrote “${label}”.`, forTrack);
    }
    if (track.isrc && !isValidIsrc(normalizeIsrc(track.isrc))) {
      add('details', `tracks.${track.id}.isrc`, 'track.isrc.invalid', `The ISRC for “${label}” is not valid.`, forTrack);
    }
    if (track.iswc && !isValidIswc(track.iswc)) {
      add('details', `tracks.${track.id}.iswc`, 'track.iswc.invalid', `The ISWC for “${label}” is not valid.`, forTrack);
    }
  }

  return issues;
}

/** The inputs counted in "Ready 3 of 4": one per thing only the artist can give. */
const PROGRESS_CODES: ReadonlyArray<readonly string[]> = [
  ['tracks.missing', 'audio.missing', 'audio.unreadable', 'audio.processing', 'audio.lossless', 'audio.sampleRate', 'audio.bitDepth'],
  ['cover.missing', 'cover.format', 'cover.unreadable', 'cover.size', 'cover.square'],
  ['title.missing', 'track.title.missing'],
  ['mainArtist.missing'],
  ['genre.missing'],
  ['language.missing', 'language.invalid'],
  ['releaseDate.missing', 'releaseDate.past'],
  ['track.writer.missing', 'tracks.missing'],
];

export function summarizeProgress(issues: ReadinessIssue[]): { done: number; total: number } {
  const open = new Set(
    issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code),
  );
  const done = PROGRESS_CODES.filter((codes) => !codes.some((code) => open.has(code))).length;
  return { done, total: PROGRESS_CODES.length };
}

@Injectable()
export class ReleaseReadinessService {
  /** Loads the release with everything the rules read. */
  async load(releaseId: UUID, manager: EntityManager): Promise<LoadedRelease> {
    const release = await manager.getRepository(Release).findOne({
      where: { id: releaseId },
      relations: {
        tracks: { audioFiles: true, trackContributors: { contributor: true } },
        genres: { genre: true },
        releaseStores: { store: true },
        releaseLabels: { label: true },
      },
    });
    if (!release) throw new NotFoundException('Release not found');
    const mainArtistCount = await manager.getRepository(ReleaseContributor).count({
      where: { releaseId, role: ContributorRole.PRIMARY_ARTIST },
    });
    const live = release.revisionOfId
      ? await manager.getRepository(Release).findOne({ where: { id: release.revisionOfId } })
      : null;
    return Object.assign(release, { mainArtistCount, dateOnStores: live?.digitalReleaseDate });
  }

  async evaluate(
    releaseId: UUID,
    manager: EntityManager,
    options: { today?: Date; leadTimeDays: number },
  ): Promise<ReleaseReadiness & { release: LoadedRelease }> {
    const release = await this.load(releaseId, manager);
    const issues = evaluateArtistRules(release, {
      today: options.today ?? new Date(),
      leadTimeDays: options.leadTimeDays,
    });
    return {
      release,
      issues,
      ready: !issues.some((issue) => issue.severity === 'error'),
      progress: summarizeProgress(issues),
    };
  }

  /**
   * What must hold once defaults have been applied. A failure here is not the
   * artist's to fix: it means a default could not be worked out.
   */
  async assertComplete(releaseId: UUID, manager: EntityManager): Promise<ReadinessIssue[]> {
    const release = await this.load(releaseId, manager);
    const issues: ReadinessIssue[] = [];
    const add = (field: string, code: string, message: string, trackId?: UUID) =>
      issues.push({ section: 'system', field, code, message, severity: 'error', trackId });

    if (!release.type) add('type', 'type.missing', 'The release type is not set.');
    if (!release.metadataLanguage || !isValidIso639Language(release.metadataLanguage)) {
      add('metadataLanguage', 'metadataLanguage.missing', 'The metadata language is not set.');
    }
    if (!release.cLine?.year || !release.cLine?.owner) {
      add('cLine', 'cLine.missing', 'The © line is not set.');
    }
    if (!release.pLine?.year || !release.pLine?.owner) {
      add('pLine', 'pLine.missing', 'The ℗ line is not set.');
    }
    if (!release.digitalReleaseDate) add('releaseDate', 'releaseDate.unset', 'The release date is not set.');
    if (!release.originalReleaseDate) add('originalReleaseDate', 'original.unset', 'The first release date is not set.');
    if (!release.productionYear) add('productionYear', 'productionYear.unset', 'The production year is not set.');
    if ((release.releaseStores ?? []).length === 0) {
      add('stores', 'stores.none', 'No store is selected for this release.');
    }

    const deals = await manager.getRepository(Deal).find({
      where: { releaseId, isActive: true },
    });
    if (deals.length === 0) {
      add('deals', 'deals.none', 'The release has no deal.');
    } else {
      for (const releaseStore of release.releaseStores ?? []) {
        if (!releaseStoreHasDealCoverage(releaseStore.storeId, deals)) {
          add('deals', 'deals.coverage', `No deal covers ${releaseStore.store?.name ?? 'a selected store'}.`);
        }
      }
    }

    for (const track of release.tracks ?? []) {
      const label = track.title || `Track ${track.trackNumber}`;
      if (!track.primaryLanguage) {
        add(`tracks.${track.id}.language`, 'track.language.unset', `“${label}” has no language.`, track.id);
      }
      if (!track.cLineYear || !track.cLineOwner || !track.pLineYear || !track.pLineOwner) {
        add(`tracks.${track.id}.rights`, 'track.rights.unset', `“${label}” has no © or ℗ line.`, track.id);
      }
      const hasController = await manager.getRepository(TrackRightsController).exist({
        where: { trackId: track.id, rightType: RightType.MAKING_AVAILABLE_RIGHT },
      });
      if (!hasController) {
        add(`tracks.${track.id}.controller`, 'track.controller.unset', `“${label}” has no rights controller.`, track.id);
      }
    }
    return issues;
  }

  /** Codes a release needs before it can be delivered (not before review). */
  missingCodes(release: Release & { tracks?: Track[] }): { upc: boolean; isrcs: number } {
    return {
      upc: !release.upc || !isValidUpc(release.upc),
      isrcs: (release.tracks ?? []).filter(
        (track) => !track.isrc || !isValidIsrc(normalizeIsrc(track.isrc)),
      ).length,
    };
  }
}
