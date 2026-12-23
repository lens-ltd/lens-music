import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EntityManager } from 'typeorm';
import { ContributorRole } from '../../constants/contributor.constants';
import { RightType } from '../../constants/ddex.constants';
import { ReleaseLabelType } from '../../constants/release-label.constants';
import {
  ReleaseGenreType,
  ReleaseParentalAdvisory,
  ReleaseType,
  RELEASE_TYPE_TRACK_LIMITS,
  releaseTypeForTrackCount,
} from '../../constants/release.constants';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../entities/release-genre.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { Release } from '../../entities/release.entity';
import { Store } from '../../entities/store.entity';
import { TrackContributor } from '../../entities/track-contributor.entity';
import { TrackRightsController } from '../../entities/track-rights-controller.entity';
import { Track } from '../../entities/track.entity';
import { sortContributorsForDisplay } from '../../helpers/releases.helper';
import { Workspace } from '../../entities/workspace.entity';
import { HAS_PRIMARY_ARTIST } from './primary-artist-filter';
import { UUID } from '../../types/common.types';
import { DealsGeneratorService } from '../deals/deals-generator.service';

export const DEFAULT_METADATA_LANGUAGE = 'en';
export const DEFAULT_RELEASE_LEAD_TIME_DAYS = 7;

/** `2026-12-22` for a date, in UTC. */
export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The earliest date offered as "as soon as possible". */
export function earliestReleaseDate(today: Date, leadTimeDays: number): string {
  const date = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  date.setUTCDate(date.getUTCDate() + leadTimeDays);
  return toIsoDate(date);
}

/** Keeps a chosen type that fits the track count; otherwise picks the one that does. */
export function resolveReleaseType(
  current: ReleaseType | undefined | null,
  trackCount: number,
): ReleaseType {
  if (current && trackCount > 0) {
    const limits = RELEASE_TYPE_TRACK_LIMITS[current];
    if (limits && trackCount >= limits.min && trackCount <= limits.max) {
      return current;
    }
  }
  if (current && trackCount === 0) return current;
  return releaseTypeForTrackCount(trackCount);
}

/**
 * Everything the artist is not asked for (WIZ-29). Defaults are applied when a
 * release is created and again when it is validated or submitted, and only to
 * what is still empty: a value the artist or an admin set is never replaced.
 */
@Injectable()
export class ReleaseDefaultsService {
  constructor(
    private readonly configService: ConfigService,
    private readonly dealsGenerator: DealsGeneratorService,
  ) {}

  get leadTimeDays(): number {
    const value = Number(this.configService.get('RELEASE_LEAD_TIME_DAYS'));
    return Number.isFinite(value) && value >= 0
      ? value
      : DEFAULT_RELEASE_LEAD_TIME_DAYS;
  }

  /**
   * A new draft starts with what was chosen last time in its workspace: main
   * artist, genre, language and label. Naming an artist looks at that artist's
   * last release instead. The workspace's default label, when it has one, wins
   * over the last label. Each is still theirs to change.
   */
  async applyAtCreation(
    release: Release,
    userId: UUID,
    manager: EntityManager,
    { mainArtistId }: { mainArtistId?: UUID } = {},
  ): Promise<void> {
    const workspace = await manager
      .getRepository(Workspace)
      .findOneOrFail({ where: { id: release.workspaceId } });
    if (mainArtistId) {
      await manager.getRepository(ReleaseContributor).save(
        manager.getRepository(ReleaseContributor).create({
          releaseId: release.id,
          contributorId: mainArtistId,
          role: ContributorRole.PRIMARY_ARTIST,
          sequenceNumber: 1,
          createdById: userId,
        }),
      );
    }
    if (workspace.defaultLabelId) {
      await manager.getRepository(ReleaseLabel).save(
        manager.getRepository(ReleaseLabel).create({
          releaseId: release.id,
          labelId: workspace.defaultLabelId,
          type: ReleaseLabelType.PRIMARY,
          createdById: userId,
        }),
      );
    }

    const last = manager
      .getRepository(Release)
      .createQueryBuilder('release')
      .where('release.workspaceId = :workspaceId', { workspaceId: release.workspaceId })
      .andWhere('release.id <> :id AND release.revisionOfId IS NULL', { id: release.id })
      .orderBy('release.createdAt', 'DESC')
      .limit(1);
    if (mainArtistId) last.andWhere(HAS_PRIMARY_ARTIST, { artistId: mainArtistId });
    const previous = await last.getOne();
    if (!previous) return;

    if (!release.primaryLanguage && previous.primaryLanguage) {
      release.primaryLanguage = previous.primaryLanguage;
      await manager
        .getRepository(Release)
        .update(release.id, { primaryLanguage: previous.primaryLanguage });
    }

    const artists = mainArtistId
      ? []
      : await manager.getRepository(ReleaseContributor).find({
          where: { releaseId: previous.id, role: ContributorRole.PRIMARY_ARTIST },
        });
    if (artists.length > 0) {
      await manager.getRepository(ReleaseContributor).save(
        artists.map((artist) =>
          manager.getRepository(ReleaseContributor).create({
            releaseId: release.id,
            contributorId: artist.contributorId,
            role: ContributorRole.PRIMARY_ARTIST,
            sequenceNumber: artist.sequenceNumber,
            createdById: userId,
          }),
        ),
      );
    }

    const genre = await manager.getRepository(ReleaseGenre).findOne({
      where: { releaseId: previous.id, type: ReleaseGenreType.PRIMARY },
    });
    if (genre) {
      await manager.getRepository(ReleaseGenre).save(
        manager.getRepository(ReleaseGenre).create({
          releaseId: release.id,
          genreId: genre.genreId,
          type: ReleaseGenreType.PRIMARY,
        }),
      );
    }

    const label = workspace.defaultLabelId
      ? null
      : await manager.getRepository(ReleaseLabel).findOne({
          where: { releaseId: previous.id, type: ReleaseLabelType.PRIMARY },
        });
    if (label) {
      await manager.getRepository(ReleaseLabel).save(
        manager.getRepository(ReleaseLabel).create({
          releaseId: release.id,
          labelId: label.labelId,
          type: ReleaseLabelType.PRIMARY,
          ownership: label.ownership,
          createdById: userId,
        }),
      );
    }
  }

  /**
   * Fills what is still empty, so a release the artist never opened Setup on
   * is complete: type, dates, rights lines, languages, stores, the tracks'
   * inherited fields, a rights controller per track, and the deals.
   */
  async applyBeforeSubmit(
    releaseId: UUID,
    manager: EntityManager,
    today: Date = new Date(),
  ): Promise<Release> {
    const releaseRepository = manager.getRepository(Release);
    const release = await releaseRepository.findOneOrFail({
      where: { id: releaseId },
      relations: { tracks: { trackContributors: true } },
    });
    const tracks = release.tracks ?? [];

    release.type = resolveReleaseType(release.type, tracks.length);

    // "As soon as possible" is worked out on the day, not on the day the draft was made.
    if (release.releaseAsap) {
      release.digitalReleaseDate = earliestReleaseDate(today, this.leadTimeDays);
    }
    if (release.digitalReleaseDate) {
      release.originalReleaseDate ??= release.digitalReleaseDate;
    }
    const referenceDate = release.originalReleaseDate ?? release.digitalReleaseDate;
    const year = referenceDate
      ? new Date(referenceDate).getUTCFullYear()
      : today.getUTCFullYear();
    release.productionYear ??= year;
    release.metadataLanguage ||= DEFAULT_METADATA_LANGUAGE;

    const artists = sortContributorsForDisplay(
      await manager.getRepository(ReleaseContributor).find({
        where: { releaseId, role: ContributorRole.PRIMARY_ARTIST },
        relations: { contributor: true },
      }),
    );
    const mainArtist = artists[0];
    const mainArtistName =
      mainArtist?.contributor?.displayName || mainArtist?.contributor?.name;
    const primaryLabel = await manager.getRepository(ReleaseLabel).findOne({
      where: { releaseId, type: ReleaseLabelType.PRIMARY },
      relations: { label: true },
    });
    // With no label, the artist is shown as the label.
    const owner = primaryLabel?.label?.name || mainArtistName;

    if (owner) {
      if (!release.cLine?.year || !release.cLine?.owner) {
        release.cLine = { year: release.cLine?.year || year, owner: release.cLine?.owner || owner };
      }
      if (!release.pLine?.year || !release.pLine?.owner) {
        release.pLine = { year: release.pLine?.year || year, owner: release.pLine?.owner || owner };
      }
    }

    if (
      tracks.some((track) => track.parentalAdvisory === ReleaseParentalAdvisory.EXPLICIT)
    ) {
      release.parentalAdvisory = ReleaseParentalAdvisory.EXPLICIT;
    }

    const { tracks: _tracks, ...releaseColumns } = release;
    await releaseRepository.save(releaseColumns as Release);

    if (release.autoAddNewStores) {
      await this.addMissingStores(release, manager);
    }

    for (const track of tracks) {
      await this.applyTrackDefaults(track, release, {
        artists,
        owner,
        labelId: primaryLabel?.labelId,
        manager,
      });
    }

    await this.dealsGenerator.generate(release, manager);
    return release;
  }

  private async addMissingStores(release: Release, manager: EntityManager) {
    const [stores, existing] = await Promise.all([
      manager.getRepository(Store).find({ where: { isActive: true } }),
      manager.getRepository(ReleaseStore).find({ where: { releaseId: release.id } }),
    ]);
    const have = new Set(existing.map((row) => row.storeId));
    const missing = stores.filter((store) => !have.has(store.id));
    if (missing.length === 0) return;
    await manager.getRepository(ReleaseStore).save(
      missing.map((store) =>
        manager.getRepository(ReleaseStore).create({
          releaseId: release.id,
          storeId: store.id,
          createdById: release.createdById,
        }),
      ),
    );
  }

  private async applyTrackDefaults(
    track: Track,
    release: Release,
    context: {
      artists: ReleaseContributor[];
      owner?: string;
      labelId?: UUID;
      manager: EntityManager;
    },
  ) {
    const { artists, owner, labelId, manager } = context;
    const update: Partial<Track> = {};
    if (!track.primaryLanguage && release.primaryLanguage) {
      update.primaryLanguage = release.primaryLanguage;
    }
    if (!track.cLineYear && release.cLine?.year) update.cLineYear = release.cLine.year;
    if (!track.cLineOwner && release.cLine?.owner) update.cLineOwner = release.cLine.owner;
    if (!track.pLineYear && release.pLine?.year) update.pLineYear = release.pLine.year;
    if (!track.pLineOwner && release.pLine?.owner) update.pLineOwner = release.pLine.owner;
    if (Object.keys(update).length > 0) {
      Object.assign(track, update);
      await manager.getRepository(Track).update(track.id, update);
    }

    // Every track carries the release's main artists.
    const credited = new Set(
      (track.trackContributors ?? [])
        .filter((item) => item.role === ContributorRole.PRIMARY_ARTIST)
        .map((item) => item.contributorId),
    );
    const missingArtists = artists.filter((artist) => !credited.has(artist.contributorId));
    if (missingArtists.length > 0) {
      await manager.getRepository(TrackContributor).save(
        missingArtists.map((artist) =>
          manager.getRepository(TrackContributor).create({
            trackId: track.id,
            contributorId: artist.contributorId,
            role: ContributorRole.PRIMARY_ARTIST,
            sequenceNumber: artist.sequenceNumber,
            createdById: release.createdById,
          }),
        ),
      );
    }

    // Who may license the recording: the label, or the main artist, everywhere.
    const controllers = manager.getRepository(TrackRightsController);
    const hasController = await controllers.exist({
      where: { trackId: track.id, rightType: RightType.MAKING_AVAILABLE_RIGHT },
    });
    if (!hasController && owner) {
      await controllers.save(
        controllers.create({
          trackId: track.id,
          labelId: labelId ?? undefined,
          contributorId: labelId ? undefined : artists[0]?.contributorId,
          controllerName: owner,
          rightType: RightType.MAKING_AVAILABLE_RIGHT,
          territories: [],
          rightSharePercentage: '100',
          createdById: release.createdById,
        }),
      );
    }
  }
}
