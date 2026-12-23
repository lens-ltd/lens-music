import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Not, Repository } from 'typeorm';
import { IsrcSequence } from '../../entities/isrc-sequence.entity';
import { Release } from '../../entities/release.entity';
import { Track } from '../../entities/track.entity';
import { UpcPoolEntry } from '../../entities/upc-pool.entity';
import { formatCatalogNumber, isLensCatalogNumber } from '../../helpers/catalogue-number';
import { isValidUpc } from '../../helpers/releases.helper';
import { isValidIsrc, normalizeIsrc } from '../../helpers/tracks.helper';
import { UUID } from '../../types/common.types';

export interface IsrcRegistrant {
  /** Two letters, e.g. RW. */
  country: string;
  /** Three letters or digits issued by the national ISRC agency. */
  registrant: string;
}

/** The highest designation code an ISRC holds: five digits per registrant per year. */
const MAX_ISRC_DESIGNATION = 99_999;

/** `RW` + `A1B` + year 26 + number 42 gives `RWA1B2600042`. */
export function formatIsrc(
  registrant: IsrcRegistrant,
  twoDigitYear: number,
  designation: number,
): string {
  return `${registrant.country}${registrant.registrant}${String(twoDigitYear).padStart(2, '0')}${String(designation).padStart(5, '0')}`;
}

/**
 * UPCs and ISRCs that Lens hands out (ID-1, ID-2). A UPC comes from a pool an
 * admin imports from the GS1 allocation; an ISRC is built from the registrant
 * code and a per-year sequence. Until either exists, nothing is assigned: a
 * release can still be submitted, and is held before delivery instead.
 */
@Injectable()
export class IdentifiersService {
  constructor(
    @InjectRepository(UpcPoolEntry)
    private readonly upcPoolRepository: Repository<UpcPoolEntry>,
    private readonly configService: ConfigService,
  ) {}

  /** The registrant from config, or null when Lens has none yet. */
  getIsrcRegistrant(): IsrcRegistrant | null {
    const country = this.configService.get<string>('ISRC_COUNTRY')?.trim().toUpperCase();
    const registrant = this.configService
      .get<string>('ISRC_REGISTRANT')
      ?.trim()
      .toUpperCase();
    if (!country || !registrant) return null;
    if (!/^[A-Z]{2}$/.test(country) || !/^[A-Z0-9]{3}$/.test(registrant)) {
      return null;
    }
    return { country, registrant };
  }

  /**
   * Gives the release a UPC from the pool when it has none. Returns the UPC
   * the release ends with, or null when the pool is empty.
   */
  async assignUpc(release: Release, manager: EntityManager): Promise<string | null> {
    if (release.upc && isValidUpc(release.upc)) return release.upc;

    // SKIP LOCKED: two submissions at once each take a different row.
    const rows: Array<{ id: string; upc: string }> = await manager.query(
      `SELECT id, upc FROM upc_pool
        WHERE assigned_release_id IS NULL
        ORDER BY created_at, upc
        LIMIT 1
        FOR UPDATE SKIP LOCKED`,
    );
    const next = rows[0];
    if (!next) return null;

    await manager.getRepository(UpcPoolEntry).update(next.id, {
      assignedReleaseId: release.id,
      assignedAt: new Date(),
    });
    release.upc = next.upc;
    await manager.getRepository(Release).update(release.id, { upc: next.upc });
    return next.upc;
  }

  /**
   * Numbers the release the way its label does (ID-3), in place of the number
   * Lens made up when it was started. A number given earlier is kept.
   */
  async assignCatalogNumber(release: Release, manager: EntityManager): Promise<void> {
    if (release.revisionOfId || !isLensCatalogNumber(release.catalogNumber)) return;
    // Locked, so two submissions cannot take the same number.
    const [label]: Array<{ id: string; pattern: string; next: number }> = await manager.query(
      `SELECT l."id", l."catalog_pattern" AS "pattern", l."catalog_next_number" AS "next"
         FROM "release_labels" rl JOIN "labels" l ON l."id" = rl."label_id"
        WHERE rl."release_id" = $1 AND rl."type" = 'PRIMARY' AND l."catalog_pattern" IS NOT NULL
        LIMIT 1 FOR UPDATE OF l`,
      [release.id],
    );
    if (!label) return;

    const year = new Date(release.digitalReleaseDate ?? Date.now()).getUTCFullYear();
    const releases = manager.getRepository(Release);
    let { next } = label;
    let catalogNumber = formatCatalogNumber(label.pattern, year, next);
    while (await releases.exist({ where: { workspaceId: release.workspaceId, catalogNumber }, withDeleted: true })) {
      next += 1;
      catalogNumber = formatCatalogNumber(label.pattern, year, next);
    }
    await manager.query(`UPDATE "labels" SET "catalog_next_number" = $2 WHERE "id" = $1`, [label.id, next + 1]);
    release.catalogNumber = catalogNumber;
    await releases.update(release.id, { catalogNumber });
  }

  /**
   * Gives every track without an ISRC the next code for the release year.
   * Returns how many were assigned; zero when no registrant is configured.
   */
  async assignIsrcs(
    tracks: Track[],
    referenceDate: Date,
    manager: EntityManager,
  ): Promise<number> {
    const registrant = this.getIsrcRegistrant();
    const missing = tracks
      .filter((track) => !track.isrc)
      .sort(
        (left, right) =>
          left.discNumber - right.discNumber || left.trackNumber - right.trackNumber,
      );
    if (!registrant || missing.length === 0) return 0;

    const year = referenceDate.getUTCFullYear() % 100;
    const key = { ...registrant, year };
    await manager
      .createQueryBuilder()
      .insert()
      .into(IsrcSequence)
      .values({ ...key, lastValue: 0 })
      .orIgnore()
      .execute();
    const sequence = await manager.getRepository(IsrcSequence).findOne({
      where: key,
      lock: { mode: 'pessimistic_write' },
    });
    const start = sequence?.lastValue ?? 0;
    if (start + missing.length > MAX_ISRC_DESIGNATION) {
      throw new BadRequestException(
        `No ISRCs are left for ${registrant.country}-${registrant.registrant} in this year`,
      );
    }

    for (const [index, track] of missing.entries()) {
      track.isrc = formatIsrc(registrant, year, start + index + 1);
      await manager.getRepository(Track).update(track.id, { isrc: track.isrc });
    }
    await manager
      .getRepository(IsrcSequence)
      .update(key, { lastValue: start + missing.length });
    return missing.length;
  }

  /** Adds valid, unseen UPCs to the pool and reports what was skipped. */
  async importUpcs(
    values: string[],
    userId: UUID,
  ): Promise<{ added: number; duplicates: string[]; invalid: string[] }> {
    const cleaned = Array.from(
      new Set(values.map((value) => String(value).replace(/[\s-]/g, '')).filter(Boolean)),
    );
    const invalid = cleaned.filter((upc) => !isValidUpc(upc));
    const valid = cleaned.filter((upc) => isValidUpc(upc));
    if (valid.length === 0) return { added: 0, duplicates: [], invalid };

    const known = new Set<string>();
    const pooled: Array<{ upc: string }> = await this.upcPoolRepository.manager.query(
      `SELECT upc FROM upc_pool WHERE upc = ANY($1)
       UNION SELECT upc FROM releases WHERE upc = ANY($1)`,
      [valid],
    );
    pooled.forEach((row) => known.add(row.upc));

    const fresh = valid.filter((upc) => !known.has(upc));
    if (fresh.length > 0) {
      await this.upcPoolRepository.insert(
        fresh.map((upc) => ({ upc, createdById: userId })),
      );
    }
    return {
      added: fresh.length,
      duplicates: valid.filter((upc) => known.has(upc)),
      invalid,
    };
  }

  async getSummary(): Promise<{
    upcs: { available: number; assigned: number };
    isrc: { configured: boolean; prefix: string | null };
  }> {
    const [available, assigned] = await Promise.all([
      this.upcPoolRepository.count({ where: { assignedReleaseId: IsNull() } }),
      this.upcPoolRepository.count({ where: { assignedReleaseId: Not(IsNull()) } }),
    ]);
    const registrant = this.getIsrcRegistrant();
    return {
      upcs: { available, assigned },
      isrc: {
        configured: Boolean(registrant),
        prefix: registrant ? `${registrant.country}-${registrant.registrant}` : null,
      },
    };
  }

  /** A code typed by the artist, cleaned up; throws when it is not valid. */
  static normalizeUserUpc(value: string): string {
    const upc = value.replace(/[\s-]/g, '');
    if (!isValidUpc(upc)) {
      throw new BadRequestException(
        'This UPC is not valid. It has 12 or 13 digits and the last one is a check digit.',
      );
    }
    return upc;
  }

  static normalizeUserIsrc(value: string): string {
    const isrc = normalizeIsrc(value);
    if (!isValidIsrc(isrc)) {
      throw new BadRequestException(
        'This ISRC is not valid. It looks like RW-A1B-26-00001.',
      );
    }
    return isrc;
  }
}
