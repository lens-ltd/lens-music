import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UUID } from '../../types/common.types';
import { MfaService } from '../auth/mfa.service';
import { ExportAccountDto } from './dto/account.dto';

/** Rows of one kind in a file. Far above any real account; `cutShort` says when it was reached. */
const MAX_ROWS = 10_000;

/** What someone owns: every list is read for `$1`, the user. */
const OWNED = `SELECT "workspace_id" FROM "workspace_members" WHERE "user_id" = $1 AND "role" = 'OWNER'`;

const LISTS: Record<string, string> = {
  roles: `SELECT r."name", ur."assigned_at" AS "since" FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."role_id" WHERE ur."user_id" = $1 ORDER BY r."name"`,
  workspaces: `SELECT w."id", w."name", w."type", m."role", m."created_at" AS "memberSince", w."payout_currency" AS "payoutCurrency"
    FROM "workspace_members" m JOIN "workspaces" w ON w."id" = m."workspace_id" WHERE m."user_id" = $1 ORDER BY m."created_at"`,
  sessions: `SELECT "created_at" AS "signedInAt", "last_used_at" AS "lastUsedAt", "revoked_at" AS "endedAt", "user_agent" AS "browser", "ip"
    FROM "sessions" WHERE "user_id" = $1 ORDER BY "created_at" DESC`,
  securityEvents: `SELECT "created_at" AS "at", "kind", "ip" FROM "security_events" WHERE "subject_id" = $1 OR "actor_id" = $1 ORDER BY "created_at" DESC`,
  activity: `SELECT "created_at" AS "at", "action", "entity_type" AS "on", "entity_id" AS "id", "ip" FROM "audit_logs" WHERE "actor_id" = $1 ORDER BY "created_at" DESC`,
  notifications: `SELECT "created_at" AS "at", "kind", "subject" AS "about", "read_at" AS "readAt" FROM "notifications" WHERE "user_id" = $1 ORDER BY "created_at" DESC`,
  labels: `SELECT "id", "workspace_id" AS "workspaceId", "name", "email", "description", "country", "created_at" AS "createdAt"
    FROM "labels" WHERE "workspace_id" IN (${OWNED}) AND "deleted_at" IS NULL ORDER BY "created_at"`,
  contributors: `SELECT "id", "workspace_id" AS "workspaceId", "name", "display_name" AS "displayName", "type", "email", "phone_number" AS "phoneNumber",
      "country", "gender", "date_of_birth"::text AS "dateOfBirth", "profile_links" AS "profileLinks", "ipi", "ipn", "isni",
      "verification_status" AS "verificationStatus", "created_at" AS "createdAt"
    FROM "contributors" WHERE "workspace_id" IN (${OWNED}) AND "deleted_at" IS NULL ORDER BY "created_at"`,
  releases: `SELECT r."id", r."workspace_id" AS "workspaceId", r."title", r."title_version" AS "titleVersion", r."type", r."status", r."upc", r."catalog_number" AS "catalogNumber",
      r."primary_language" AS "primaryLanguage", r."c_line" AS "cLine", r."p_line" AS "pLine", r."original_release_date"::text AS "originalReleaseDate",
      r."digital_release_date"::text AS "digitalReleaseDate", r."description", r."cover_art_url" AS "coverArtUrl", r."created_at" AS "createdAt",
      COALESCE((SELECT json_agg(json_build_object('contributorId', c."contributor_id", 'role', c."role") ORDER BY c."sequence_number")
        FROM "release_contributors" c WHERE c."release_id" = r."id"), '[]') AS "credits"
    FROM "releases" r WHERE r."workspace_id" IN (${OWNED}) AND r."deleted_at" IS NULL AND r."revision_of_id" IS NULL ORDER BY r."created_at"`,
  tracks: `SELECT t."id", t."release_id" AS "releaseId", t."title", t."title_version" AS "titleVersion", t."isrc", t."iswc", t."disc_number" AS "discNumber",
      t."track_number" AS "trackNumber", t."duration_ms" AS "durationMs", t."primary_language" AS "primaryLanguage", t."created_at" AS "createdAt",
      COALESCE((SELECT json_agg(json_build_object('contributorId', c."contributor_id", 'role', c."role") ORDER BY c."sequence_number")
        FROM "track_contributors" c WHERE c."track_id" = t."id"), '[]') AS "credits",
      COALESCE((SELECT json_agg(json_build_object('language', l."language", 'lines', l."content"))
        FROM "lyrics" l WHERE l."track_id" = t."id"), '[]') AS "lyrics"
    FROM "tracks" t JOIN "releases" r ON r."id" = t."release_id"
    WHERE r."workspace_id" IN (${OWNED}) AND r."deleted_at" IS NULL AND r."revision_of_id" IS NULL AND t."deleted_at" IS NULL
    ORDER BY t."release_id", t."disc_number", t."track_number"`,
  balances: `SELECT a."workspace_id" AS "workspaceId", e."currency", sum(e."amount_minor")::text AS "amountMinor"
    FROM "ledger_entries" e JOIN "ledger_accounts" a ON a."id" = e."account_id" WHERE a."workspace_id" IN (${OWNED})
    GROUP BY a."workspace_id", e."currency" ORDER BY a."workspace_id", e."currency"`,
  earnings: `SELECT a."workspace_id" AS "workspaceId", x."created_at" AS "at", x."kind", e."release_id" AS "releaseId", e."currency", sum(e."amount_minor")::text AS "amountMinor"
    FROM "ledger_entries" e JOIN "ledger_accounts" a ON a."id" = e."account_id" JOIN "ledger_transactions" x ON x."id" = e."transaction_id"
    WHERE a."workspace_id" IN (${OWNED}) GROUP BY a."workspace_id", x."id", e."release_id", e."currency" ORDER BY x."created_at" DESC`,
  payouts: `SELECT "workspace_id" AS "workspaceId", "created_at" AS "askedAt", "status", "currency", "amount_minor"::text AS "amountMinor", "paid_currency" AS "paidCurrency",
      "paid_minor"::text AS "paidMinor", "reference", "reason", "closed_at" AS "closedAt" FROM "payouts" WHERE "workspace_id" IN (${OWNED}) ORDER BY "created_at" DESC`,
  splits: `SELECT t."title" AS "track", s."basis_points" / 100.0 AS "percent", s."status", s."answered_at" AS "answeredAt", h."effective_from"::text AS "from"
    FROM "split_shares" s JOIN "split_sheets" h ON h."id" = s."sheet_id" JOIN "tracks" t ON t."id" = h."track_id" WHERE s."user_id" = $1 ORDER BY h."created_at"`,
};

/** A copy of what Lens Music holds about someone, and of the workspaces they own (ACCT-6). */
@Injectable()
export class AccountExportService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly mfa: MfaService,
  ) {}

  async export(userId: UUID, { currentPassword, code }: ExportAccountDto) {
    await this.mfa.assertPassword(userId, currentPassword);
    if (await this.mfa.isOn(userId)) await this.mfa.assertCode(userId, code ?? '');

    const [profile] = await this.dataSource.query(
      `SELECT "id", "name", "email", "phone_number" AS "phoneNumber", "country", "gender", "date_of_birth"::text AS "dateOfBirth",
         "avatar_url" AS "avatarUrl", "created_at" AS "createdAt", "email_verified_at" AS "emailConfirmedAt", "emails_off" AS "emailsTurnedOff"
       FROM "user" WHERE "id" = $1`,
      [userId],
    );
    const lists: Record<string, unknown[]> = {};
    const cutShort: string[] = [];
    // One after another: a large account must not take every connection.
    for (const [name, sql] of Object.entries(LISTS)) {
      const rows: unknown[] = await this.dataSource.query(`${sql} LIMIT ${MAX_ROWS + 1}`, [userId]);
      if (rows.length > MAX_ROWS) cutShort.push(name);
      lists[name] = rows.slice(0, MAX_ROWS);
    }
    return { exportedAt: new Date().toISOString(), profile, ...lists, cutShort };
  }
}
