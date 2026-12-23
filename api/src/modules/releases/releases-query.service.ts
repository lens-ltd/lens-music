import { ReleaseReviewService } from './release-review.service';
import { ReleaseRevisionService } from './release-revision.service';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Release } from '../../entities/release.entity';
import { getPagination, getPagingData, Pagination } from '../../helpers/pagination.helper';
import { UUID } from '../../types/common.types';
import { ReleaseStatus } from '../../constants/release.constants';
import { ContributorRole } from '../../constants/contributor.constants';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { HAS_PRIMARY_ARTIST } from './primary-artist-filter';
import { PersonRef, withCreator } from '../../common/person-ref';

@Injectable()
export class ReleaseQueryService {
  constructor(
    @InjectRepository(Release)
    private readonly releaseRepository: Repository<Release>,
    private readonly review: ReleaseReviewService,
    private readonly revisions: ReleaseRevisionService,
  ) {}

  async fetchAllReleases({
    workspaceId,
    artistId,
    createdById,
    size,
    page,
    status,
    digitalReleaseDateFrom,
    digitalReleaseDateTo,
    searchKey,
  }: {
    /** Undefined lists every workspace's releases. */
    workspaceId?: UUID;
    /** Only releases with this primary artist. */
    artistId?: UUID;
    createdById?: UUID;
    size?: number;
    page?: number;
    status?: ReleaseStatus;
    digitalReleaseDateFrom?: string;
    digitalReleaseDateTo?: string;
    searchKey?: string;
  }): Promise<Pagination> {
    const { take, skip } = getPagination({ size, page });
    const query = this.releaseRepository
      .createQueryBuilder('release')
      .leftJoinAndSelect('release.createdBy', 'createdBy')
      .leftJoinAndSelect('release.genres', 'releaseGenre')
      .leftJoinAndSelect('releaseGenre.genre', 'genre')
      .orderBy('release.createdAt', 'DESC')
      .take(take)
      .skip(skip);

    // A change to a live release is reached from that release.
    query.andWhere('release.revisionOfId IS NULL');
    if (workspaceId) {
      query.andWhere('release.workspaceId = :workspaceId', { workspaceId });
    }
    if (artistId) {
      query.andWhere(HAS_PRIMARY_ARTIST, { artistId });
    }
    if (createdById) {
      query.andWhere('release.createdById = :createdById', { createdById });
    }
    if (status) {
      query.andWhere('release.status = :status', { status });
    }
    if (digitalReleaseDateFrom) {
      query.andWhere('release.digitalReleaseDate >= :digitalReleaseDateFrom', {
        digitalReleaseDateFrom,
      });
    }
    if (digitalReleaseDateTo) {
      query.andWhere('release.digitalReleaseDate <= :digitalReleaseDateTo', {
        digitalReleaseDateTo,
      });
    }
    const search = searchKey?.trim();
    if (search) {
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      query.andWhere('(release.title ILIKE :search OR release.upc ILIKE :search)', {
        search: pattern,
      });
    }

    const [rows, count] = await query.getManyAndCount();
    const mainArtists = await this.findMainArtists(rows.map((row) => row.id));

    return getPagingData({
      data: [
        rows.map((row) => ({
          ...withCreator(row),
          mainArtist: mainArtists.get(row.id) ?? null,
        })),
        count,
      ],
      size,
      page,
    });
  }

  /** The first primary artist of each release, for list views. */
  private async findMainArtists(
    releaseIds: UUID[],
  ): Promise<Map<string, string>> {
    if (releaseIds.length === 0) return new Map();
    const rows = await this.releaseRepository.manager
      .createQueryBuilder(ReleaseContributor, 'releaseContributor')
      .innerJoin('releaseContributor.contributor', 'contributor')
      .select('releaseContributor.releaseId', 'releaseId')
      .addSelect('COALESCE(contributor.displayName, contributor.name)', 'name')
      .where('releaseContributor.releaseId IN (:...releaseIds)', { releaseIds })
      .andWhere('releaseContributor.role = :role', {
        role: ContributorRole.PRIMARY_ARTIST,
      })
      .orderBy('releaseContributor.sequenceNumber', 'ASC', 'NULLS LAST')
      .addOrderBy('releaseContributor.createdAt', 'ASC')
      .getRawMany<{ releaseId: string; name: string }>();
    const byRelease = new Map<string, string>();
    for (const row of rows) {
      if (!byRelease.has(row.releaseId)) byRelease.set(row.releaseId, row.name);
    }
    return byRelease;
  }

  async fetchReviewQueue({
    status,
    size,
    page,
  }: {
    status?: ReleaseStatus;
    size?: number;
    page?: number;
  }): Promise<Pagination> {
    const { take, skip } = getPagination({ size, page });
    const releases = await this.releaseRepository.findAndCount({
      where: { status: status ?? ReleaseStatus.REVIEW },
      // Longest in review first.
      order: { submittedAt: 'ASC', createdAt: 'ASC' },
      take,
      skip,
      relations: {
        createdBy: true,
        genres: { genre: true },
      },
    });

    const [rows, count] = releases;
    return getPagingData({ data: [(await this.review.annotateQueue(rows)).map((row) => withCreator(row, { withEmail: true })), count], size, page });
  }

  /**
   * One release with what its pages read: tracks with audio and credits,
   * genres, chosen stores, labels and the main artists in display order.
   */
  async getReleaseById(
    id: UUID,
    options: { withEmail?: boolean } = {},
  ): Promise<
    | (Omit<Release, 'createdBy'> & {
        createdBy: PersonRef | null;
        mainArtist: string | null;
        mainArtists: { contributorId: UUID; name: string }[];
        openRevision: { id: UUID; status: ReleaseStatus } | null;
        fixedStoreIds?: UUID[];
      })
    | null
  > {
    const release = await this.releaseRepository.findOne({
      where: { id },
      relations: {
        createdBy: true,
        tracks: { audioFiles: true, trackContributors: { contributor: true } },
        genres: { genre: { parent: true } },
        releaseStores: true,
        releaseLabels: { label: true },
      },
    });
    if (!release) return null;
    release.tracks = [...(release.tracks ?? [])].sort(
      (left, right) =>
        left.discNumber - right.discNumber || left.trackNumber - right.trackNumber,
    );
    const artists = await this.releaseRepository.manager.find(ReleaseContributor, {
      where: { releaseId: id, role: ContributorRole.PRIMARY_ARTIST },
      relations: { contributor: true },
      order: { sequenceNumber: 'ASC', createdAt: 'ASC' },
    });
    const mainArtists = artists.map((artist) => ({
      contributorId: artist.contributorId,
      name: artist.contributor?.displayName || artist.contributor?.name || '',
    }));
    return Object.assign(withCreator(release, options), {
      mainArtists,
      ...(release.revisionOfId && { fixedStoreIds: await this.revisions.storesOf(release.revisionOfId) }),
      openRevision: release.revisionOfId ? null : await this.revisions.openFor(id),
      mainArtist: mainArtists[0]?.name ?? null,
    });
  }
}
