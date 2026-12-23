import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { PRIVILEGED_PERMISSIONS } from '../../constants/permission.constants';
import { UserStatus } from '../../constants/user.constants';
import { WorkspaceRole, WorkspaceType } from '../../constants/workspace.constants';
import { UUID } from '../../types/common.types';

export interface ResolvedWorkspace {
  id: UUID;
  name: string;
  type: WorkspaceType;
  role: WorkspaceRole;
  /** The one workspace every user has and cannot leave. */
  isPersonal: boolean;
}

export interface ResolvedAccess {
  id: UUID;
  email: string;
  status: UserStatus;
  /** Only the password change is open to them until they make one. */
  mustChangePassword: boolean;
  /** The time to set up two-step sign-in is over: nothing else is open to them (SEC-12). */
  mustSetUpMfa: boolean;
  mfa: { isOn: boolean; isRequired: boolean; dueAt: Date | null };
  roles: Array<{ id: UUID; name: string }>;
  /** The distinct permissions of every role the user holds. */
  permissions: string[];
  /** The sessions still open (SEC-6). A token of any other is refused. */
  sessionIds: UUID[];
  /** The user's own workspace first, then the others by name. */
  workspaces: ResolvedWorkspace[];
}

/** How long a user's resolved access is reused before it is read again. */
export const ACCESS_CACHE_MS = 60_000;

/** How long someone has to set up two-step sign-in once their permissions need it. */
export const MFA_GRACE_DAYS = 14;

/**
 * What a user may do, read from the database (RBAC-2): the union of the
 * permissions of all their roles. Nothing about access is kept in the token,
 * so a change to a user's roles or to a role's permissions applies on the next
 * request to this instance, and within the cache window on any other.
 */
@Injectable()
export class PermissionResolver {
  private readonly cache = new Map<UUID, { at: number; access: ResolvedAccess | null }>();

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** The user's access, or null when there is no such user. */
  async resolve(userId: UUID): Promise<ResolvedAccess | null> {
    const cached = this.cache.get(userId);
    if (cached && Date.now() - cached.at < ACCESS_CACHE_MS) return cached.access;
    let access = await this.read(userId, this.dataSource.manager);
    if (access && !access.workspaces.some((workspace) => workspace.isPersonal)) {
      await this.createPersonalWorkspace(userId);
      access = await this.read(userId, this.dataSource.manager);
    }
    if (access?.mfa.isRequired && !access.mfa.isOn && !access.mfa.dueAt) {
      await this.startMfaGrace(userId);
      access = await this.read(userId, this.dataSource.manager);
    }
    this.cache.set(userId, { at: Date.now(), access });
    return access;
  }

  /** The days to set up two-step sign-in start when someone first holds a permission that needs it. */
  private async startMfaGrace(userId: UUID): Promise<void> {
    await this.dataSource.query(
      `UPDATE "user" SET "mfa_due_at" = now() + make_interval(days => $2) WHERE "id" = $1 AND "mfa_due_at" IS NULL`,
      [userId, MFA_GRACE_DAYS],
    );
  }

  /**
   * The user's access when this session of theirs is open, otherwise null. One
   * opened a moment ago on another instance is not in the cache yet, so an
   * unknown session is looked up before it is refused.
   */
  async resolveSession(userId: UUID, sessionId: UUID): Promise<ResolvedAccess | null> {
    let access = await this.resolve(userId);
    if (access && !access.sessionIds.includes(sessionId)) {
      this.invalidateUser(userId);
      access = await this.resolve(userId);
    }
    return access?.sessionIds.includes(sessionId) ? access : null;
  }

  /**
   * Every account has a workspace of its own. It is made the first time the
   * account is used, so no way of creating a user has to remember to.
   */
  private async createPersonalWorkspace(userId: UUID): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `INSERT INTO "workspaces" ("name", "type", "personal_user_id", "created_by_id")
         SELECT u."name", $2::"workspaces_type_enum", u."id", u."id" FROM "user" u WHERE u."id" = $1
         ON CONFLICT ("personal_user_id") DO NOTHING`,
        [userId, WorkspaceType.ARTIST],
      );
      await manager.query(
        `INSERT INTO "workspace_members" ("workspace_id", "user_id", "role")
         SELECT w."id", $1, 'OWNER' FROM "workspaces" w WHERE w."personal_user_id" = $1
         ON CONFLICT ("workspace_id", "user_id") DO NOTHING`,
        [userId],
      );
    });
  }

  async forUser(userId: UUID): Promise<string[]> {
    return (await this.resolve(userId))?.permissions ?? [];
  }

  /** Reads past the cache, inside the caller's transaction when one is given. */
  async read(userId: UUID, manager: EntityManager = this.dataSource.manager): Promise<ResolvedAccess | null> {
    const [row]: Array<
      Pick<ResolvedAccess, 'id' | 'email' | 'status' | 'mustChangePassword'> & { isOn: boolean; dueAt: Date | null }
    > = await manager.query(
      `SELECT u."id", u."email", u."status", u."must_change_password" AS "mustChangePassword",
         u."mfa_due_at" AS "dueAt", m."confirmed_at" IS NOT NULL AS "isOn"
       FROM "user" u LEFT JOIN "user_mfa" m ON m."user_id" = u."id" WHERE u."id" = $1`,
      [userId],
    );
    if (!row) return null;
    const { isOn, dueAt, ...user } = row;
    const [roles, permissions, workspaces, sessions]: [
      Array<{ id: UUID; name: string }>,
      Array<{ name: string }>,
      ResolvedWorkspace[],
      Array<{ id: UUID }>,
    ] = await Promise.all([
      manager.query(
        `SELECT r."id", r."name" FROM "user_roles" ur
         JOIN "roles" r ON r."id" = ur."role_id"
         WHERE ur."user_id" = $1 ORDER BY r."name"`,
        [userId],
      ),
      manager.query(
        `SELECT DISTINCT p."name" FROM "user_roles" ur
         JOIN "role_permissions" rp ON rp."role_id" = ur."role_id"
         JOIN "permissions" p ON p."id" = rp."permission_id"
         WHERE ur."user_id" = $1 ORDER BY p."name"`,
        [userId],
      ),
      manager.query(
        `SELECT w."id", w."name", w."type", m."role",
           COALESCE(w."personal_user_id" = m."user_id", false) AS "isPersonal"
         FROM "workspace_members" m JOIN "workspaces" w ON w."id" = m."workspace_id"
         WHERE m."user_id" = $1 ORDER BY "isPersonal" DESC, lower(w."name")`,
        [userId],
      ),
      manager.query(
        `SELECT "id" FROM "sessions" WHERE "user_id" = $1 AND "revoked_at" IS NULL AND "expires_at" > now()`,
        [userId],
      ),
    ]);
    const isRequired = permissions.some(({ name }) => PRIVILEGED_PERMISSIONS.has(name));
    return {
      ...user,
      mfa: { isOn, isRequired, dueAt: isRequired && !isOn ? dueAt : null },
      mustSetUpMfa: isRequired && !isOn && dueAt !== null && dueAt.getTime() <= Date.now(),
      roles,
      permissions: permissions.map(({ name }) => name),
      workspaces,
      sessionIds: sessions.map(({ id }) => id),
    };
  }

  /** Call after a user's roles, status or workspaces change. */
  invalidateUser(userId: UUID): void {
    this.cache.delete(userId);
  }

  /** Call after a role's permissions change or a role is deleted. */
  invalidateAll(): void {
    this.cache.clear();
  }
}
