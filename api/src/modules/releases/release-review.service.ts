import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { ReleaseStatus } from '../../constants/release.constants';
import {
  REVIEW_CHECKLIST,
  REVIEW_CLAIM_MINUTES,
  REVIEW_REASON_CODES,
} from '../../constants/release-review.constants';
import { UUID } from '../../types/common.types';

const LIVE_CLAIM = `r."review_claimed_at" > now() - interval '${REVIEW_CLAIM_MINUTES} minutes'`;

export interface ReviewClaim {
  status: ReleaseStatus;
  claimedAt: Date | null;
  claimedBy: { id: UUID; name: string } | null;
}

/** Who is reviewing a release, and what happened to it so far (VER-7, LIFE-7). */
@Injectable()
export class ReleaseReviewService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private async claims(releaseIds: UUID[]): Promise<Map<string, ReviewClaim>> {
    const rows: Array<ReviewClaim & { id: string }> = await this.dataSource.query(
      `SELECT r."id", r."status",
         CASE WHEN ${LIVE_CLAIM} THEN r."review_claimed_at" END AS "claimedAt",
         CASE WHEN u."id" IS NOT NULL AND ${LIVE_CLAIM}
           THEN json_build_object('id', u."id", 'name', u."name") END AS "claimedBy"
       FROM "releases" r LEFT JOIN "user" u ON u."id" = r."review_claimed_by_id"
       WHERE r."id" = ANY($1) AND r."deleted_at" IS NULL`,
      [releaseIds],
    );
    return new Map(rows.map(({ id, ...claim }) => [id, claim]));
  }

  /** What the review page needs besides the release itself. */
  async review(id: UUID) {
    const claim = (await this.claims([id])).get(id);
    if (!claim) throw new NotFoundException('Release not found');
    // A verified artist can be named by any workspace, so the reviewer has to
    // know when the release does not come from the artist's own.
    const artistsFromElsewhere: Array<{ id: UUID; name: string }> = await this.dataSource.query(
      `SELECT DISTINCT c."id", COALESCE(c."display_name", c."name") AS "name"
       FROM "release_contributors" rc JOIN "contributors" c ON c."id" = rc."contributor_id"
       JOIN "releases" r ON r."id" = rc."release_id"
       WHERE r."id" = $1 AND rc."role" = 'PRIMARY_ARTIST' AND c."workspace_id" <> r."workspace_id"`,
      [id],
    );
    return {
      ...claim,
      artistsFromElsewhere,
      claimMinutes: REVIEW_CLAIM_MINUTES,
      checklist: REVIEW_CHECKLIST,
      reasons: REVIEW_REASON_CODES,
    };
  }

  /** Adds who holds each release and whether its primary artists are verified. */
  async annotateQueue<T extends { id: UUID }>(releases: T[]) {
    const ids = releases.map((release) => release.id);
    if (ids.length === 0) return [];
    const [claims, artists] = await Promise.all([
      this.claims(ids),
      this.dataSource.query(
        `SELECT rc."release_id" AS "id", bool_and(c."verification_status" = 'VERIFIED') AS "verified" FROM "release_contributors" rc
         JOIN "contributors" c ON c."id" = rc."contributor_id"
         WHERE rc."release_id" = ANY($1) AND rc."role" = 'PRIMARY_ARTIST'
         GROUP BY rc."release_id"`,
        [ids],
      ) as Promise<Array<{ id: string; verified: boolean }>>,
    ]);
    const verified = new Map(artists.map((row) => [row.id, row.verified]));
    return releases.map((release) => ({
      ...release,
      reviewClaimedBy: claims.get(release.id)?.claimedBy ?? null,
      // Null when no primary artist is named yet.
      artistsVerified: verified.get(release.id) ?? null,
    }));
  }

  /** Takes a review. One statement, so two reviewers cannot both succeed. */
  async claim(id: UUID, actor: AuthUser) {
    const current = await this.review(id);
    if (current.status !== ReleaseStatus.REVIEW) {
      throw new ConflictException('Only releases in review can be claimed');
    }
    const [taken]: [Array<{ id: string }>, number] = await this.dataSource.query(
      `UPDATE "releases" r SET "review_claimed_by_id" = $2, "review_claimed_at" = now()
       WHERE r."id" = $1 AND r."status" = 'REVIEW'
         AND (r."review_claimed_by_id" IS NULL OR r."review_claimed_by_id" = $2 OR NOT (${LIVE_CLAIM}))
       RETURNING r."id"`,
      [id, actor.id],
    );
    if (taken.length === 0) {
      throw new ConflictException('Another reviewer is working on this release');
    }
    return this.review(id);
  }

  async release(id: UUID, actor: AuthUser) {
    const current = await this.review(id);
    if (current.claimedBy && current.claimedBy.id !== actor.id) {
      throw new ForbiddenException('Only the reviewer who took this release can give it back');
    }
    await this.dataSource.query(
      `UPDATE "releases" SET "review_claimed_by_id" = NULL, "review_claimed_at" = NULL WHERE "id" = $1`,
      [id],
    );
    return this.review(id);
  }

  /** Throws when another reviewer holds the release. */
  async assertNotHeldByOther(id: UUID, actor: AuthUser): Promise<void> {
    const claim = (await this.claims([id])).get(id);
    if (claim?.claimedBy && claim.claimedBy.id !== actor.id) {
      throw new ConflictException(`${claim.claimedBy.name} is reviewing this release`);
    }
  }

  /** Every step of a release, newest first. */
  async history(id: UUID) {
    return this.dataSource.query(
      `SELECT h."id", h."from_status" AS "from", h."to_status" AS "to", h."reason_code" AS "reasonCode",
         h."note", h."checklist", h."occurred_at" AS "occurredAt",
         CASE WHEN u."id" IS NULL THEN NULL ELSE json_build_object('id', u."id", 'name', u."name") END AS "actor"
       FROM "release_status_changes" h LEFT JOIN "user" u ON u."id" = h."actor_id"
       WHERE h."release_id" = $1 ORDER BY h."occurred_at" DESC`,
      [id],
    );
  }
}
