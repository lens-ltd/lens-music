import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuditEntity } from './audited.decorator';

type Snapshot = Record<string, unknown>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reads the few fields of a thing that an audit entry compares. Each snapshot
 * is small on purpose: the state that says who may do what and where a
 * release stands, never content, contact details or secrets.
 */
@Injectable()
export class AuditSnapshotService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async load(entity: AuditEntity, id: string | undefined): Promise<Snapshot | null> {
    if (!id || !UUID_PATTERN.test(id)) return null;
    switch (entity) {
      case 'user':
        return this.one(
          `SELECT u."status",
             EXISTS (SELECT 1 FROM "user_mfa" m WHERE m."user_id" = u."id" AND m."confirmed_at" IS NOT NULL) AS "usesTwoSteps",
             COALESCE((SELECT array_agg(r."name" ORDER BY r."name") FROM "user_roles" ur
                       JOIN "roles" r ON r."id" = ur."role_id" WHERE ur."user_id" = u."id"), '{}') AS "roles"
           FROM "user" u WHERE u."id" = $1`,
          id,
        );
      case 'role':
        return this.one(
          `SELECT r."name", r."description",
             COALESCE((SELECT array_agg(p."name" ORDER BY p."name") FROM "role_permissions" rp
                       JOIN "permissions" p ON p."id" = rp."permission_id" WHERE rp."role_id" = r."id"), '{}') AS "permissions"
           FROM "roles" r WHERE r."id" = $1`,
          id,
        );
      case 'release':
        return this.one(
          `SELECT "status", "review_notes" AS "reviewNotes", "review_reason_code" AS "reviewReasonCode",
             "review_claimed_by_id" AS "reviewClaimedById", "reviewed_by_id" AS "reviewedById",
             "submitted_by_id" AS "submittedById", "takedown_requested_at" AS "takedownRequestedAt",
             "takedown_requested_by_id" AS "takedownRequestedById", "takedown_reason" AS "takedownReason",
             "workspace_id" AS "workspaceId"
           FROM "releases" WHERE "id" = $1`,
          id,
        );
      case 'delivery':
        return this.one(`SELECT "status", "attempt" FROM "deliveries" WHERE "id" = $1`, id);
      case 'payout':
        return this.one(
          `SELECT "status", "currency", "amount_minor" AS "amountMinor", "paid_currency" AS "paidCurrency", "paid_minor" AS "paidMinor",
             "rate", "reference", "requested_by_id" AS "requestedById", "approved_by_id" AS "approvedById"
           FROM "payouts" WHERE "id" = $1`,
          id,
        );
      case 'report':
        return this.one(
          `SELECT "name", "status", "matched_count" AS "matchedCount",
             (SELECT count(*)::int FROM "sales_lines" l WHERE l."report_file_id" = f."id" AND l."ledger_transaction_id" IS NOT NULL) AS "linesInAccounts"
           FROM "report_files" f WHERE f."id" = $1`,
          id,
        );
      case 'partner':
        return this.one(
          `SELECT "slug", "name", "is_active" AS "isActive" FROM "delivery_partners" WHERE "id" = $1`,
          id,
        );
      case 'invitation':
        return this.one(
          `SELECT "status", "role_ids" AS "roleIds" FROM "user_invitations" WHERE "id" = $1`,
          id,
        );
      case 'contributor':
        return this.one(
          `SELECT "verification_status" AS "verificationStatus", "status", "name", "display_name" AS "displayName",
             "type", "isni", "ipi", "ipn"
           FROM "contributors" WHERE "id" = $1`,
          id,
        );
      case 'verification':
        return this.one(
          `SELECT "status", "reason_code" AS "reasonCode", "reviewed_by_id" AS "reviewedById",
             "claimed_by_id" AS "claimedById", "contributor_id" AS "contributorId"
           FROM "contributor_verification_requests" WHERE "id" = $1`,
          id,
        );
      case 'workspace':
        return this.one(
          `SELECT w."name", w."type", w."default_label_id" AS "defaultLabelId",
             COALESCE((SELECT json_object_agg(m."user_id", m."role" ORDER BY m."user_id")
                       FROM "workspace_members" m WHERE m."workspace_id" = w."id"), '{}') AS "members",
             (SELECT COUNT(*)::int FROM "workspace_invitations" i WHERE i."workspace_id" = w."id") AS "waitingInvitations"
           FROM "workspaces" w WHERE w."id" = $1`,
          id,
        );
      default:
        return null;
    }
  }

  private async one(sql: string, id: string): Promise<Snapshot | null> {
    const [row]: Snapshot[] = await this.dataSource.query(sql, [id]);
    return row ?? null;
  }
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Only the fields that differ; null on both sides when nothing changed. */
export const diffSnapshots = (
  before: Snapshot | null,
  after: Snapshot | null,
): { before: Snapshot | null; after: Snapshot | null } | null => {
  if (!before && !after) return null;
  if (!before || !after) return { before, after };
  const keys = Object.keys({ ...before, ...after }).filter((key) => !same(before[key], after[key]));
  if (keys.length === 0) return null;
  const pick = (source: Snapshot) => Object.fromEntries(keys.map((key) => [key, source[key] ?? null]));
  return { before: pick(before), after: pick(after) };
};
