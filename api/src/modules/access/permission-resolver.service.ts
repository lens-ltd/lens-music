import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { UserStatus } from '../../constants/user.constants';
import { UUID } from '../../types/common.types';

export interface ResolvedAccess {
  id: UUID;
  email: string;
  status: UserStatus;
  roles: Array<{ id: UUID; name: string }>;
  /** The distinct permissions of every role the user holds. */
  permissions: string[];
}

/** How long a user's resolved access is reused before it is read again. */
export const ACCESS_CACHE_MS = 60_000;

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
    const access = await this.read(userId, this.dataSource.manager);
    this.cache.set(userId, { at: Date.now(), access });
    return access;
  }

  async forUser(userId: UUID): Promise<string[]> {
    return (await this.resolve(userId))?.permissions ?? [];
  }

  /** Reads past the cache, inside the caller's transaction when one is given. */
  async read(userId: UUID, manager: EntityManager = this.dataSource.manager): Promise<ResolvedAccess | null> {
    const [user]: Array<{ id: UUID; email: string; status: UserStatus }> = await manager.query(
      `SELECT "id", "email", "status" FROM "user" WHERE "id" = $1`,
      [userId],
    );
    if (!user) return null;
    const [roles, permissions]: [
      Array<{ id: UUID; name: string }>,
      Array<{ name: string }>,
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
    ]);
    return { ...user, roles, permissions: permissions.map((row) => row.name) };
  }

  /** Call after a user's roles or status change. */
  invalidateUser(userId: UUID): void {
    this.cache.delete(userId);
  }

  /** Call after a role's permissions change or a role is deleted. */
  invalidateAll(): void {
    this.cache.clear();
  }
}
