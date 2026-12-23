import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, EntityTarget, IsNull, ObjectLiteral } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { ReleaseStatus } from '../../constants/release.constants';
import { AudioFile } from '../../entities/audio-file.entity';
import { Deal } from '../../entities/deal.entity';
import { Lyrics } from '../../entities/lyrics.entity';
import { RelatedRelease } from '../../entities/related-release.entity';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../entities/release-genre.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { ReleaseTerritoryDetail } from '../../entities/release-territory-detail.entity';
import { Release } from '../../entities/release.entity';
import { TrackContributor } from '../../entities/track-contributor.entity';
import { TrackRightsController } from '../../entities/track-rights-controller.entity';
import { Track } from '../../entities/track.entity';
import { UUID } from '../../types/common.types';
import { recordStatusChange } from './release-history';

/** Where a release has to be for its owner to change it. */
const CHANGEABLE_FROM: readonly ReleaseStatus[] = [ReleaseStatus.DELIVERED, ReleaseStatus.LIVE];

/** What a change may bring to a release that stores have. Codes, catalogue number and status are not here. */
const RELEASE_COLUMNS = [
  'title', 'titleVersion', 'version', 'type', 'coverArtUrl', 'coverArtWidth', 'coverArtHeight',
  'coverArtChecksumSha256', 'coverArtChecksumMd5', 'coverArtFileSizeBytes', 'productionYear', 'primaryLanguage',
  'metadataLanguage', 'cLine', 'pLine', 'originalReleaseDate', 'digitalReleaseDate', 'preorderDate',
  'parentalAdvisory', 'territoryMode', 'territories', 'autoAddNewStores', 'description', 'keywords',
  'marketingComment', 'rightsConfirmedAt', 'rightsConfirmedById', 'agreementVersion',
] as const satisfies ReadonlyArray<keyof Release>;

/** The same for a song. Its audio, position and ISRC stay. */
const TRACK_COLUMNS = [
  'title', 'titleVersion', 'iswc', 'bpm', 'musicalKey', 'parentalAdvisory', 'primaryLanguage', 'audioLanguage',
  'previewStartMs', 'previewDurationMs', 'isBonusTrack', 'isHiddenTrack', 'isInstrumental',
  'cLineYear', 'cLineOwner', 'pLineYear', 'pLineOwner', 'soundRecordingType',
] as const satisfies ReadonlyArray<keyof Track>;

/** Rows that belong to a release or a song and are replaced as a whole. */
const RELEASE_PARTS = [ReleaseContributor, ReleaseGenre, ReleaseLabel, ReleaseTerritoryDetail, RelatedRelease, Deal];
const TRACK_PARTS = [TrackContributor, TrackRightsController, Lyrics];

type Value = string | string[] | null;
export interface RevisionChange {
  field: string;
  /** The song it is about, or none for the release itself. */
  track: string | null;
  before: Value;
  after: Value;
}

/**
 * Changing a release that stores have (LIFE-5). The change is a draft of its
 * own, edited and reviewed like any release. Once approved it is written over
 * the release, which is then delivered again as an update. Until then the
 * release stays exactly as stores have it.
 */
@Injectable()
export class ReleaseRevisionService {
  constructor(private readonly dataSource: DataSource) {}

  /** Opens the draft, or returns the one that is open already. */
  async start(releaseId: UUID, user: AuthUser): Promise<Release> {
    return this.dataSource.transaction(async (manager) => {
      const live = await this.lockChangeable(manager, releaseId);
      const releases = manager.getRepository(Release);
      const open = await releases.findOne({ where: { revisionOfId: live.id } });
      if (open) return open;

      const [id] = await this.copy(manager, Release, { id: live.id }, {
        revision_of_id: live.id,
        status: ReleaseStatus.DRAFT,
        created_by_id: user.id,
        last_updated_by_id: user.id,
        // The day it came out is known by now.
        release_asap: false,
        ...nulls(
          'review_notes', 'review_reason_code', 'reviewed_by_id', 'reviewed_at', 'submitted_by_id', 'submitted_at',
          'review_claimed_by_id', 'review_claimed_at', 'rights_confirmed_at', 'rights_confirmed_by_id',
          'agreement_version', 'delivered_date',
        ),
      });
      for (const part of RELEASE_PARTS) await this.copy(manager, part, { release_id: live.id }, { release_id: id });
      await manager.query(
        `INSERT INTO "release_stores" ("release_id", "store_id", "created_by_id")
         SELECT $2, "store_id", $3 FROM "release_stores" WHERE "release_id" = $1`,
        [live.id, id, user.id],
      );
      for (const track of await manager.getRepository(Track).find({ where: { releaseId: live.id } })) {
        const [trackId] = await this.copy(manager, Track, { id: track.id }, { release_id: id, revision_of_id: track.id });
        for (const part of [...TRACK_PARTS, AudioFile]) {
          await this.copy(manager, part, { track_id: track.id }, { track_id: trackId });
        }
      }
      return releases.findOneOrFail({ where: { id } });
    });
  }

  /** Writes an approved change over the release it is about, in the caller's transaction. */
  async apply(
    manager: EntityManager,
    revision: Release,
    decision: { actorId: UUID; checklist: readonly string[] },
  ): Promise<void> {
    const live = await this.lockChangeable(manager, revision.revisionOfId as UUID);
    await manager.getRepository(Release).update(live.id, {
      ...pick(revision, RELEASE_COLUMNS),
      // Codes are kept. One that was still missing can be filled in.
      upc: live.upc ?? revision.upc,
      submittedById: revision.submittedById,
      submittedAt: revision.submittedAt,
      reviewedById: decision.actorId,
      reviewedAt: new Date(),
      lastUpdatedById: decision.actorId,
    } as never);
    for (const part of RELEASE_PARTS) {
      await this.replace(manager, part, 'release_id', revision.id, live.id);
    }
    // Stores are only ever added here: leaving one takes a takedown.
    await manager.query(
      `INSERT INTO "release_stores" ("release_id", "store_id", "created_by_id")
       SELECT $2, "store_id", "created_by_id" FROM "release_stores" s WHERE "release_id" = $1
         AND NOT EXISTS (SELECT 1 FROM "release_stores" h WHERE h."release_id" = $2 AND h."store_id" = s."store_id")`,
      [revision.id, live.id],
    );
    const tracks = manager.getRepository(Track);
    for (const track of await tracks.find({ where: { releaseId: revision.id } })) {
      const original = await tracks.findOne({ where: { id: track.revisionOfId as UUID, releaseId: live.id } });
      if (!original) continue;
      await tracks.update(original.id, {
        ...pick(track, TRACK_COLUMNS),
        isrc: original.isrc ?? track.isrc,
      } as never);
      for (const part of TRACK_PARTS) await this.replace(manager, part, 'track_id', track.id, original.id);
    }
    await recordStatusChange(manager, {
      releaseId: live.id,
      from: live.status,
      to: live.status,
      actorId: decision.actorId,
      reasonCode: 'CHANGE_APPROVED',
      checklist: decision.checklist,
    });
    // Its work is done. The row stays as the record of what was approved.
    await manager.getRepository(Release).softDelete(revision.id);
  }

  /** What a change would do to the release, for its owner and the reviewer. */
  async changes(revisionId: UUID): Promise<{ release: { id: UUID; title: string; status: ReleaseStatus }; changes: RevisionChange[] }> {
    const manager = this.dataSource.manager;
    const releases = manager.getRepository(Release);
    const revision = await releases.findOne({ where: { id: revisionId } });
    const live = revision?.revisionOfId ? await releases.findOne({ where: { id: revision.revisionOfId } }) : null;
    if (!revision || !live) throw new NotFoundException('This is not a change to a release');

    const changes: RevisionChange[] = [];
    const compare = (track: string | null, before: Record<string, Value>, after: Record<string, Value>) => {
      for (const field of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const [was, is] = [before[field] ?? null, after[field] ?? null];
        if (JSON.stringify(was) !== JSON.stringify(is)) changes.push({ field, track, before: was, after: is });
      }
    };
    compare(null, await this.describeRelease(manager, live), await this.describeRelease(manager, revision));
    const tracks = await manager
      .getRepository(Track)
      .find({ where: { releaseId: revision.id }, order: { discNumber: 'ASC', trackNumber: 'ASC' } });
    for (const track of tracks) {
      const original = await manager.getRepository(Track).findOne({ where: { id: track.revisionOfId as UUID } });
      if (!original) continue;
      compare(original.title, await this.describeTrack(manager, original), await this.describeTrack(manager, track));
    }
    return { release: { id: live.id, title: live.title, status: live.status }, changes };
  }

  /** The change that is open for a release, if there is one. */
  async openFor(releaseId: UUID): Promise<{ id: UUID; status: ReleaseStatus } | null> {
    return this.dataSource
      .getRepository(Release)
      .findOne({ where: { revisionOfId: releaseId }, select: { id: true, status: true } });
  }

  /** The stores a release is on. */
  async storesOf(releaseId: UUID): Promise<UUID[]> {
    const rows = await this.dataSource.getRepository(ReleaseStore).find({ where: { releaseId }, select: { storeId: true } });
    return rows.map(({ storeId }) => storeId);
  }

  /** Refuses a store that the release is on already to be left out of a change. */
  async assertKeepsStores(manager: EntityManager, revision: Release, storeIds: string[]): Promise<void> {
    const [missing]: Array<{ name: string }> = await manager.query(
      `SELECT st."name" FROM "release_stores" rs JOIN "stores" st ON st."id" = rs."store_id"
        WHERE rs."release_id" = $1 AND rs."store_id" <> ALL($2::uuid[]) ORDER BY st."name" LIMIT 1`,
      [revision.revisionOfId, storeIds],
    );
    if (missing) {
      throw new ConflictException(`This release is already on ${missing.name}. Ask for a takedown to remove it from stores`);
    }
  }

  private async lockChangeable(manager: EntityManager, id: UUID): Promise<Release> {
    const live = await manager.getRepository(Release).findOne({
      where: { id, revisionOfId: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    if (!live) throw new NotFoundException('Release not found');
    if (!CHANGEABLE_FROM.includes(live.status)) {
      throw new ConflictException('Only a release that stores have can be changed this way');
    }
    if (live.takedownRequestedAt) {
      throw new ConflictException('A takedown was asked for, so this release cannot be changed');
    }
    return live;
  }

  private async describeRelease(manager: EntityManager, release: Release): Promise<Record<string, Value>> {
    const [lists] = await manager.query(
      `SELECT
         ${CREDITS('release_contributors', 'release_id')} AS credits,
         ARRAY(SELECT g."name" FROM "release_genres" rg JOIN "genres" g ON g."id" = rg."genre_id" WHERE rg."release_id" = $1 ORDER BY rg."type", g."name") AS genres,
         ARRAY(SELECT l."name" FROM "release_labels" rl JOIN "labels" l ON l."id" = rl."label_id" WHERE rl."release_id" = $1 ORDER BY rl."type", l."name") AS labels,
         ARRAY(SELECT s."name" FROM "release_stores" rs JOIN "stores" s ON s."id" = rs."store_id" WHERE rs."release_id" = $1 ORDER BY s."name") AS stores,
         ARRAY(SELECT concat_ws(', ', d."territory", d."title", d."display_artist_name", d."label_name") FROM "release_territory_details" d WHERE d."release_id" = $1 ORDER BY 1) AS "territoryTitles",
         ARRAY(SELECT concat_ws(', ', r."relation_type"::text, coalesce(o."title", r."external_id")) FROM "related_releases" r LEFT JOIN "releases" o ON o."id" = r."related_release_id" WHERE r."release_id" = $1 ORDER BY 1) AS "relatedReleases"`,
      [release.id],
    );
    const line = (value?: { year?: number; owner?: string } | null) => (value ? `${value.year} ${value.owner}` : null);
    return {
      title: text(release.title),
      titleVersion: text(release.titleVersion),
      type: text(release.type),
      cover: text(release.coverArtUrl),
      language: text(release.primaryLanguage),
      cLine: line(release.cLine),
      pLine: line(release.pLine),
      releaseDate: text(release.digitalReleaseDate),
      originalReleaseDate: text(release.originalReleaseDate),
      preorderDate: text(release.preorderDate),
      advisory: text(release.parentalAdvisory),
      territoryMode: text(release.territoryMode),
      territories: list([...(release.territories ?? [])].sort()),
      description: text(release.description),
      keywords: list(release.keywords),
      marketingComment: text(release.marketingComment),
      ...mapValues(lists, list),
    };
  }

  private async describeTrack(manager: EntityManager, track: Track): Promise<Record<string, Value>> {
    const [lists] = await manager.query(
      `SELECT ${CREDITS('track_contributors', 'track_id')} AS credits,
         ARRAY(SELECT concat_ws(', ', c."controller_name", c."right_type"::text, c."right_share_percentage" || '%') FROM "track_rights_controllers" c WHERE c."track_id" = $1 ORDER BY 1) AS "rightsHolders",
         ARRAY(SELECT line->>'text' FROM (SELECT "content" FROM "lyrics" WHERE "track_id" = $1 ORDER BY "created_at" DESC LIMIT 1) l, jsonb_array_elements(l."content") WITH ORDINALITY AS x(line, n) ORDER BY n) AS lyrics,
         (SELECT md5("content"::text) FROM "lyrics" WHERE "track_id" = $1 ORDER BY "created_at" DESC LIMIT 1) AS timing`,
      [track.id],
    );
    const line = (year?: number | null, owner?: string | null) => text([year, owner].filter(Boolean).join(' '));
    const { timing, ...rest } = lists;
    const described: Record<string, Value> = {
      title: text(track.title),
      titleVersion: text(track.titleVersion),
      language: text(track.primaryLanguage),
      advisory: text(track.parentalAdvisory),
      iswc: text(track.iswc),
      previewStart: text(track.previewStartMs),
      cLine: line(track.cLineYear, track.cLineOwner),
      pLine: line(track.pLineYear, track.pLineOwner),
      bpm: text(track.bpm),
      key: text(track.musicalKey),
      instrumental: text(track.isInstrumental),
      bonus: text(track.isBonusTrack),
      ...mapValues(rest, list),
    };
    // Moved timestamps change nothing in the words, and still have to be seen.
    described.lyricsVersion = timing ?? null;
    return described;
  }

  /** Copies the rows that match, with `set` in place of what they hold. Returns the new ids. */
  private async copy(
    manager: EntityManager,
    entity: EntityTarget<ObjectLiteral>,
    where: Record<string, string>,
    set: Record<string, unknown>,
  ): Promise<UUID[]> {
    const { tableName, columns } = manager.connection.getMetadata(entity);
    const [[column, value]] = Object.entries(where);
    const names = columns.map(({ databaseName }) => databaseName).filter((name) => !['id', 'created_at', 'updated_at'].includes(name));
    const values: unknown[] = [value];
    const taken = names.map((name) => (name in set ? `$${values.push(set[name])}` : `"${name}"`));
    const rows: Array<{ id: UUID }> = await manager.query(
      `INSERT INTO "${tableName}" (${names.map((name) => `"${name}"`).join(', ')})
       SELECT ${taken.join(', ')} FROM "${tableName}" WHERE "${column}" = $1 ORDER BY "created_at" RETURNING "id"`,
      values,
    );
    return rows.map(({ id }) => id);
  }

  private async replace(
    manager: EntityManager,
    entity: EntityTarget<ObjectLiteral>,
    parent: 'release_id' | 'track_id',
    from: UUID,
    to: UUID,
  ): Promise<void> {
    const { tableName } = manager.connection.getMetadata(entity);
    await manager.query(`DELETE FROM "${tableName}" WHERE "${parent}" = $1`, [to]);
    await this.copy(manager, entity, { [parent]: from }, { [parent]: to });
  }
}

const CREDITS = (table: string, parent: string) =>
  `ARRAY(SELECT coalesce(nullif(p."display_name", ''), p."name") || ' (' || lower(replace(c."role"::text, '_', ' ')) || ')'
     FROM "${table}" c JOIN "contributors" p ON p."id" = c."contributor_id" WHERE c."${parent}" = $1 ORDER BY 1)`;

const nulls = (...names: string[]) => Object.fromEntries(names.map((name) => [name, null]));

const pick = <T extends object, K extends keyof T>(source: T, keys: readonly K[]) =>
  Object.fromEntries(keys.map((key) => [key, source[key] ?? null]));

const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const list = (value?: string[] | null): string[] | null => (value?.length ? value : null);
const mapValues = (source: Record<string, string[]>, change: (value: string[]) => Value): Record<string, Value> =>
  Object.fromEntries(Object.entries(source).map(([key, value]) => [key, change(value)]));
