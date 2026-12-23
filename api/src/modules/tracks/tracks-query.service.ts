import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { Track } from '../../entities/track.entity';
import { TrackCatalogueQueryDto } from './dto/track-catalogue-query.dto';
import { UUID } from '../../types/common.types';
import { getPagination, getPagingData, Pagination } from '../../helpers/pagination.helper';

@Injectable()
export class TrackQueryService {
  constructor(
    @InjectRepository(Track)
    private readonly trackRepository: Repository<Track>,
  ) {}

  private normalizeTrack(track: Track | null): Track | null {
    if (!track) return track;

    if (typeof track.primaryLanguage === 'string') {
      track.primaryLanguage = track.primaryLanguage.trim();
    }

    return track;
  }

  async fetchAllTracks({
    releaseId,
    workspaceId,
    size,
    page,
  }: {
    releaseId?: UUID;
    workspaceId?: UUID;
    size?: number;
    page?: number;
  }): Promise<Pagination> {
    const { take, skip } = getPagination({ size, page });
    const where: FindOptionsWhere<Track> = {
      ...(releaseId ? { releaseId } : {}),
      ...(workspaceId ? { release: { workspaceId } } : {}),
    };

    const tracks = await this.trackRepository.findAndCount({
      where,
      order: releaseId
        ? { discNumber: 'ASC', trackNumber: 'ASC' }
        : { createdAt: 'DESC' },
      take,
      skip,
    });

    return getPagingData({
      data: [tracks[0].map((track) => this.normalizeTrack(track)), tracks[1]],
      size,
      page,
    });
  }

  /**
   * Every track the caller can see, across releases, with the state of its
   * newest lyrics (CAT-1). Search looks at the title, the ISRC and the release.
   */
  async catalogue({
    workspaceId,
    searchKey,
    lyrics,
    page,
    size,
  }: TrackCatalogueQueryDto & { workspaceId?: UUID }): Promise<Pagination> {
    const { take, skip } = getPagination({ page, size });
    const text = searchKey?.trim();
    const pattern = text ? `%${text.replace(/[\\%_]/g, '\\$&')}%` : null;
    // An ISRC is often written with hyphens; it is stored without.
    const isrc = text ? `${text.replace(/[^a-z0-9]/gi, '').toUpperCase()}%` : null;
    const from = `FROM "tracks" t
      JOIN "releases" r ON r."id" = t."release_id" AND r."deleted_at" IS NULL AND r."revision_of_id" IS NULL
      LEFT JOIN LATERAL (
        SELECT l."id", CASE WHEN EXISTS (
            SELECT 1 FROM jsonb_array_elements(l."content") line
             WHERE btrim(coalesce(line->>'text', '')) <> '' AND line->>'time' IS NULL
          ) THEN 'PLAIN' ELSE 'SYNCED' END AS "state"
          FROM "lyrics" l WHERE l."track_id" = t."id" ORDER BY l."created_at" DESC LIMIT 1
      ) ly ON true
      WHERE t."deleted_at" IS NULL AND ($1::uuid IS NULL OR r."workspace_id" = $1)
        AND ($2::text IS NULL OR t."title" ILIKE $2 OR r."title" ILIKE $2 OR (length($3::text) > 1 AND t."isrc" LIKE $3))
        AND ($4::text IS NULL OR coalesce(ly."state", 'NONE') = $4)`;
    const filters = [workspaceId ?? null, pattern, isrc, lyrics ?? null];
    const [rows, [{ count }]] = await Promise.all([
      this.trackRepository.query(
        `SELECT t."id", t."title", t."title_version" AS "titleVersion", t."isrc", t."duration_ms" AS "durationMs", t."status",
           json_build_object('id', r."id", 'title', r."title", 'status', r."status") AS "release",
           json_build_object('id', ly."id", 'state', coalesce(ly."state", 'NONE')) AS "lyrics",
           EXISTS (SELECT 1 FROM "audio_files" a WHERE a."track_id" = t."id") AS "hasAudio"
         ${from} ORDER BY r."created_at" DESC, t."disc_number", t."track_number", t."id" LIMIT $5 OFFSET $6`,
        [...filters, take, skip],
      ),
      this.trackRepository.query(`SELECT count(*)::int AS "count" ${from}`, filters),
    ]);
    return getPagingData({ data: [rows, count], page, size });
  }

  async getTrackById(id: UUID): Promise<Track | null> {
    return this.normalizeTrack(
      await this.trackRepository.findOne({
        where: { id },
        relations: ["audioFiles", "lyrics", "trackContributors", "trackContributors.contributor"],
      }),
    );
  }
}
