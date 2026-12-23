import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { PERMISSIONS, PRIVILEGED_PERMISSIONS } from '../../constants/permission.constants';
import { UserStatus } from '../../constants/user.constants';
import { UUID } from '../../types/common.types';
import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from '../security/security-events.service';
import { PermissionResolver } from './permission-resolver.service';

/**
 * The rules for handing out access (RBAC-3). Granting is itself a matter of
 * permissions, never of a role's name:
 *
 * - nobody changes their own roles;
 * - nobody grants, edits or removes what they do not hold themselves;
 * - there is always an active user who holds both ASSIGN_ROLE and MANAGE_ROLE,
 *   so the ability to repair roles cannot be lost.
 */
@Injectable()
export class RoleGrantService {
  constructor(
    private readonly resolver: PermissionResolver,
    private readonly events: SecurityEventsService,
  ) {}

  /** Tells the security log about access that was given or taken, once it is saved. */
  async recordChange(change: {
    actorId: UUID | null;
    /** The user, or none when a role itself changed. */
    subjectId?: UUID;
    /** The permissions that were given. */
    given: string[];
    details: Record<string, unknown>;
  }): Promise<void> {
    await this.events.record({
      kind: SecurityEventKind.ROLE_CHANGED,
      actorId: change.actorId,
      subjectId: change.subjectId,
      details: { ...change.details, privileged: change.given.some((name) => PRIVILEGED_PERMISSIONS.has(name)) },
    });
  }

  /** The actor's permissions, read fresh inside the transaction. */
  async actorPermissions(actorId: UUID, manager: EntityManager): Promise<Set<string>> {
    return new Set((await this.resolver.read(actorId, manager))?.permissions ?? []);
  }

  /** Throws unless the actor holds every one of the permissions. */
  assertCovers(actorPermissions: Set<string>, permissions: Iterable<string>, message: string): void {
    for (const permission of permissions) {
      if (!actorPermissions.has(permission)) throw new ForbiddenException(message);
    }
  }

  async permissionsOfRoles(roleIds: UUID[], manager: EntityManager): Promise<string[]> {
    if (roleIds.length === 0) return [];
    const rows: Array<{ name: string }> = await manager.query(
      `SELECT DISTINCT p."name" FROM "role_permissions" rp
       JOIN "permissions" p ON p."id" = rp."permission_id"
       WHERE rp."role_id" = ANY($1::uuid[])`,
      [roleIds],
    );
    return rows.map((row) => row.name);
  }

  /**
   * Run at the end of any change to roles, assignments or user status, inside
   * its transaction: the change is refused when it would leave nobody able to
   * both assign and edit roles.
   */
  async assertSomeoneCanStillGrant(manager: EntityManager): Promise<void> {
    if (!(await this.someoneCanGrant(manager))) {
      throw new ConflictException(
        'This would leave nobody able to assign and edit roles. Give those permissions to someone else first.',
      );
    }
  }

  /** Whether an active user, other than `exceptId`, can both assign and edit roles. */
  async someoneCanGrant(manager: EntityManager, exceptId: UUID | null = null): Promise<boolean> {
    const [row]: Array<{ count: string }> = await manager.query(
      `SELECT COUNT(*) AS "count" FROM (
         SELECT ur."user_id"
         FROM "user_roles" ur
         JOIN "user" u ON u."id" = ur."user_id" AND u."status" = $1
         JOIN "role_permissions" rp ON rp."role_id" = ur."role_id"
         JOIN "permissions" p ON p."id" = rp."permission_id"
         WHERE p."name" IN ($2, $3) AND u."id" IS DISTINCT FROM $4::uuid
         GROUP BY ur."user_id"
         HAVING COUNT(DISTINCT p."name") = 2
       ) holders`,
      [UserStatus.ACTIVE, PERMISSIONS.ASSIGN_ROLE, PERMISSIONS.MANAGE_ROLE, exceptId],
    );
    return Number(row?.count ?? 0) > 0;
  }
}
