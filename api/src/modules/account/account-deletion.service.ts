import { ConflictException, Injectable, Inject, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { DELETED_ACCOUNT_NAME, DELETION_WAIT_DAYS, deletedAddress } from '../../constants/account.constants';
import { ContributorVerificationStatus, VerificationRequestStatus } from '../../constants/contributor.constants';
import { PERMISSIONS } from '../../constants/permission.constants';
import { UserStatus } from '../../constants/user.constants';
import { User } from '../../entities/user.entity';
import { SessionEndReason } from '../../entities/session.entity';
import { hashPassword } from '../../helpers/encryptions.helper';
import { ValidationError } from '../../helpers/errors.helper';
import { UUID } from '../../types/common.types';
import { PermissionResolver } from '../access/permission-resolver.service';
import { RoleGrantService } from '../access/role-grant.service';
import { SessionsService } from '../access/sessions.service';
import { MfaService } from '../auth/mfa.service';
import { SecurityNoticesService } from '../email/security-notices.service';
import { describeError, JOB_QUEUE, JobQueue } from '../queue/job-queue';

export const ERASE_ACCOUNTS_JOB = 'account.erase-due';
const BATCH = 50;
/** How long to wait before trying again when something stands in the way. */
const RETRY_DAYS = 7;

/** Workspaces that nobody else is in. `$1` is the user. */
const OWN_ALONE = `SELECT me."workspace_id" FROM "workspace_members" me WHERE me."user_id" = $1
  AND NOT EXISTS (SELECT 1 FROM "workspace_members" other WHERE other."workspace_id" = me."workspace_id" AND other."user_id" <> $1)`;

/** What has to be settled before an account can go. */
export interface DeletionBlocker {
  kind: 'LAST_ADMIN' | 'ONLY_OWNER' | 'OPEN_PAYOUT';
  /** The workspace, where there is one. */
  workspace?: string;
}

/**
 * Deleting an account (ACCT-6). The row stays under a placeholder name, so
 * credits, releases, the ledger and the audit log keep something to point at.
 * What says who the person was goes.
 */
@Injectable()
export class AccountDeletionService implements OnModuleInit {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly mfa: MfaService,
    private readonly resolver: PermissionResolver,
    private readonly roleGrants: RoleGrantService,
    private readonly sessions: SessionsService,
    private readonly notices: SecurityNoticesService,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  onModuleInit() {
    this.queue.registerRecurring(ERASE_ACCOUNTS_JOB, '40 * * * *', () => this.eraseDue());
  }

  /** What the person should know before they ask, and where a request stands. */
  async status(userId: UUID) {
    const manager = this.dataSource.manager;
    const [{ dueAt }] = await manager.query(`SELECT "deletion_due_at" AS "dueAt" FROM "user" WHERE "id" = $1`, [userId]);
    const [blockers, balances, [{ count }]] = await Promise.all([
      this.blockers(manager, userId),
      manager.query(
        `SELECT entry.currency, sum(entry.amount_minor)::text AS "amountMinor"
           FROM ledger_entries entry JOIN ledger_accounts account ON account.id = entry.account_id
          WHERE account.workspace_id IN (${OWN_ALONE}) GROUP BY entry.currency HAVING sum(entry.amount_minor) > 0
          ORDER BY entry.currency`,
        [userId],
      ),
      manager.query(
        `SELECT count(*)::int AS count FROM releases
          WHERE status = 'LIVE' AND deleted_at IS NULL AND workspace_id IN (${OWN_ALONE})`,
        [userId],
      ),
    ]);
    return { dueAt, waitDays: DELETION_WAIT_DAYS, blockers, balances, liveReleases: count };
  }

  async request(userId: UUID, { currentPassword, code }: { currentPassword: string; code: string }, userAgent?: string) {
    const user = await this.mfa.assertPassword(userId, currentPassword);
    if (!(await this.mfa.isOn(userId))) {
      throw new ValidationError('Turn on two-step sign-in first', 'ACCOUNT', 'mfa.neededFirst');
    }
    if ((await this.blockers(this.dataSource.manager, userId)).length) {
      throw new ConflictException('Something has to be settled before this account can be deleted');
    }
    await this.mfa.assertCode(userId, code);
    const dueAt = new Date(Date.now() + DELETION_WAIT_DAYS * 24 * 60 * 60 * 1000);
    await this.dataSource.query(
      `UPDATE "user" SET "deletion_due_at" = $2 WHERE "id" = $1 AND "deletion_due_at" IS NULL`,
      [userId, dueAt],
    );
    await this.notices.send(user.email, 'DELETION_ASKED', userAgent);
    return this.status(userId);
  }

  async cancel(userId: UUID, userAgent?: string) {
    const [[user]]: [Array<{ email: string }>, number] = await this.dataSource.query(
      `UPDATE "user" SET "deletion_due_at" = NULL WHERE "id" = $1 AND "deletion_due_at" IS NOT NULL RETURNING "email"`,
      [userId],
    );
    if (!user) throw new NotFoundException('This account is not going to be deleted');
    await this.notices.send(user.email, 'DELETION_CANCELLED', userAgent);
    return this.status(userId);
  }

  /** Accounts whose wait is over. One that staff deactivated waits: its owner cannot sign in to cancel. */
  async eraseDue(): Promise<void> {
    const due: Array<{ id: UUID }> = await this.dataSource.query(
      `SELECT "id" FROM "user" WHERE "deletion_due_at" <= now() AND "status" = $1 ORDER BY "deletion_due_at" LIMIT ${BATCH}`,
      [UserStatus.ACTIVE],
    );
    for (const { id } of due) {
      try {
        await this.eraseOne(id);
      } catch (error) {
        this.logger.error(`Could not delete account ${id}: ${describeError(error)}`);
      }
    }
  }

  private async eraseOne(id: UUID): Promise<void> {
    // Outside the transaction: hashing is slow, and nobody will know this password.
    const password = await hashPassword(randomBytes(32).toString('hex'));
    const outcome = await this.dataSource.transaction(async (manager) => {
      // Asked again under a lock: it may have been cancelled a moment ago.
      const [user]: Array<{ email: string }> = await manager.query(
        `SELECT "email" FROM "user" WHERE "id" = $1 AND "deletion_due_at" <= now() AND "status" = $2 FOR UPDATE`,
        [id, UserStatus.ACTIVE],
      );
      if (!user) return null;
      // Nobody joins, leaves or asks for a payout while this decides.
      await manager.query(
        `SELECT 1 FROM "workspaces" WHERE "id" IN (SELECT "workspace_id" FROM "workspace_members" WHERE "user_id" = $1)
          ORDER BY "id" FOR UPDATE`,
        [id],
      );
      if ((await this.blockers(manager, id)).length) {
        await manager.query(
          `UPDATE "user" SET "deletion_due_at" = now() + make_interval(days => ${RETRY_DAYS}) WHERE "id" = $1`,
          [id],
        );
        return { email: user.email, isErased: false };
      }
      const canGrant = this.canGrant(await this.roleGrants.actorPermissions(id, manager));
      await this.erase(manager, id, user.email, password);
      if (canGrant) await this.roleGrants.assertSomeoneCanStillGrant(manager);
      return { email: user.email, isErased: true };
    });
    if (!outcome) return;
    this.resolver.invalidateAll();
    await this.notices.send(outcome.email, outcome.isErased ? 'DELETED' : 'DELETION_WAITING');
  }

  private async erase(manager: EntityManager, id: UUID, email: string, password: string): Promise<void> {
    const run = (sql: string, ...values: unknown[]) => manager.query(sql, [id, ...values]);

    // Workspaces nobody else is in: contact details go, the catalogue stays.
    const alone = `(${OWN_ALONE})`;
    await run(
      `UPDATE "contributors" SET "email" = NULL, "phone_number" = NULL, "date_of_birth" = NULL, "gender" = NULL
        WHERE "workspace_id" IN ${alone}`,
    );
    await run(`UPDATE "labels" SET "email" = NULL WHERE "workspace_id" IN ${alone}`);
    // Closing a request starts the 90 days after which its documents go.
    await run(
      `WITH closed AS (
         UPDATE "contributor_verification_requests" SET "status" = $2, "reviewed_at" = now()
          WHERE "status" IN ($3, $4)
            AND "contributor_id" IN (SELECT "id" FROM "contributors" WHERE "workspace_id" IN ${alone})
         RETURNING "contributor_id")
       UPDATE "contributors" SET "verification_status" = $5 WHERE "id" IN (SELECT "contributor_id" FROM closed)`,
      VerificationRequestStatus.CLOSED,
      VerificationRequestStatus.PENDING,
      VerificationRequestStatus.NEEDS_INFO,
      ContributorVerificationStatus.NOT_VERIFIED,
    );
    await run(`DELETE FROM "workspace_invitations" WHERE "workspace_id" IN ${alone} OR "email" = lower($2)`, email);
    await run(
      `UPDATE "workspaces" SET "name" = $2 WHERE "personal_user_id" = $1 AND "id" IN ${alone}`,
      DELETED_ACCOUNT_NAME,
    );
    // One with other owners goes on without them.
    await run(`UPDATE "workspaces" SET "personal_user_id" = NULL WHERE "personal_user_id" = $1 AND "id" NOT IN ${alone}`);

    // Splits they never answered fall through. Ones they agreed to stand.
    await manager.query(
      `UPDATE "split_sheets" SET "status" = 'DECLINED' WHERE "status" = 'WAITING' AND "id" IN (
         SELECT "sheet_id" FROM "split_shares" WHERE "status" = 'WAITING' AND "email" = lower($1))`,
      [email],
    );
    await run(
      `UPDATE "split_shares" SET "status" = CASE "status" WHEN 'WAITING' THEN 'DECLINED' ELSE "status" END, "email" = $3
        WHERE "user_id" = $1 OR "email" = lower($2)`,
      email,
      deletedAddress(id),
    );

    for (const table of [
      'workspace_members',
      'contributor_managers',
      'user_roles',
      'user_mfa',
      'mfa_recovery_codes',
      'password_reset_tokens',
      'email_verification_tokens',
      'notifications',
    ]) {
      await run(`DELETE FROM "${table}" WHERE "user_id" = $1`);
    }
    await manager.query(`DELETE FROM "user_invitations" WHERE lower("email") = lower($1)`, [email]);
    await this.sessions.endAll(id, SessionEndReason.ACCOUNT_DELETED, { manager });
    await run(`UPDATE "sessions" SET "ip" = NULL, "user_agent" = NULL WHERE "user_id" = $1`);

    await run(
      `UPDATE "user" SET "name" = $2, "email" = $3, "password" = $4, "status" = $5, "erased_at" = now(),
         "deletion_due_at" = NULL, "phone_number" = NULL, "country" = NULL, "gender" = NULL, "date_of_birth" = NULL,
         "avatar_url" = NULL, "email_verified_at" = NULL, "mfa_due_at" = NULL, "emails_off" = '{}',
         "must_change_password" = false
        WHERE "id" = $1`,
      DELETED_ACCOUNT_NAME,
      deletedAddress(id),
      password,
      UserStatus.INACTIVE,
    );
    await run(`SELECT "forget_in_audit_log"($1)`);
  }

  private canGrant(permissions: Set<string>): boolean {
    return permissions.has(PERMISSIONS.ASSIGN_ROLE) && permissions.has(PERMISSIONS.MANAGE_ROLE);
  }

  private async blockers(manager: EntityManager, userId: UUID): Promise<DeletionBlocker[]> {
    // One after another: inside a transaction there is one connection.
    const shared: Array<{ name: string }> = await manager.query(
      `SELECT w."name" FROM "workspace_members" me JOIN "workspaces" w ON w."id" = me."workspace_id"
        WHERE me."user_id" = $1 AND me."role" = 'OWNER'
          AND EXISTS (SELECT 1 FROM "workspace_members" o WHERE o."workspace_id" = w."id" AND o."user_id" <> $1)
          AND NOT EXISTS (SELECT 1 FROM "workspace_members" o
            WHERE o."workspace_id" = w."id" AND o."user_id" <> $1 AND o."role" = 'OWNER')
        ORDER BY w."name"`,
      [userId],
    );
    const payouts: Array<{ name: string }> = await manager.query(
      `SELECT DISTINCT w."name" FROM "payouts" p JOIN "workspaces" w ON w."id" = p."workspace_id"
        WHERE p."status" IN ('REQUESTED', 'APPROVED') AND p."workspace_id" IN (${OWN_ALONE}) ORDER BY w."name"`,
      [userId],
    );
    const permissions = await this.roleGrants.actorPermissions(userId, manager);
    const blockers: DeletionBlocker[] = [
      ...shared.map(({ name }) => ({ kind: 'ONLY_OWNER' as const, workspace: name })),
      ...payouts.map(({ name }) => ({ kind: 'OPEN_PAYOUT' as const, workspace: name })),
    ];
    if (this.canGrant(permissions) && !(await this.roleGrants.someoneCanGrant(manager, userId))) {
      blockers.unshift({ kind: 'LAST_ADMIN' });
    }
    return blockers;
  }
}
