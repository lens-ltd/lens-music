import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from '../security/security-events.service';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, ILike, In, IsNull, Not, Repository } from 'typeorm';
import { User } from '../../entities/user.entity';
import { Label } from '../../entities/label.entity';
import { Release } from '../../entities/release.entity';
import { Role } from '../../entities/role.entity';
import { UserRole } from '../../entities/user-role.entity';
import { isDeletedAddress } from '../../constants/account.constants';
import { UserStatus } from '../../constants/user.constants';
import { UUID } from '../../types/common.types';
import { MAX_PAGE_SIZE, escapeLike, getPagingData, getPagination, Pagination } from '../../helpers/pagination.helper';
import { SessionEndReason } from '../../entities/session.entity';
import { MfaRecoveryCode } from '../../entities/mfa-recovery-code.entity';
import { UserMfa } from '../../entities/user-mfa.entity';
import { SecurityNoticesService } from '../email/security-notices.service';
import { SessionsService } from '../access/sessions.service';
import { PermissionResolver } from '../access/permission-resolver.service';
import { RoleGrantService } from '../access/role-grant.service';

export interface UserRoleSummary {
  id: UUID;
  name: string;
  description: string | null;
  isSystem: boolean;
}

/** User payload for detail views (no password). */
export type UserDetailsResponse = Omit<User, 'password' | 'userRoles'> & {
  roles: UserRoleSummary[];
  /** Everything the user may do: the union across their roles. */
  permissions: string[];
  /** For each permission, the names of the roles that grant it. */
  permissionSources: Record<string, string[]>;
  usesTwoSteps: boolean;
  isDeleted: boolean;
  labels: Label[];
  releases: Release[];
};

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Label)
    private readonly labelRepository: Repository<Label>,
    @InjectRepository(Release)
    private readonly releaseRepository: Repository<Release>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly resolver: PermissionResolver,
    private readonly sessions: SessionsService,
    private readonly notices: SecurityNoticesService,
    private readonly roleGrants: RoleGrantService,
    private readonly events: SecurityEventsService,
  ) {}

  async findUserByEmail(email: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .where('user.email = :email', { email })
      .addSelect('user.password')
      .getOne();
  }

  async findUserById(id: UUID): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  /** The roles each of these users holds, by user id. */
  private async rolesOfUsers(
    userIds: UUID[],
    manager: EntityManager = this.dataSource.manager,
  ): Promise<Map<UUID, UserRoleSummary[]>> {
    const byUser = new Map<UUID, UserRoleSummary[]>();
    if (userIds.length === 0) return byUser;
    const rows: Array<UserRoleSummary & { userId: UUID }> = await manager.query(
      `SELECT ur."user_id" AS "userId", r."id", r."name", r."description", r."is_system" AS "isSystem"
       FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."role_id"
       WHERE ur."user_id" = ANY($1::uuid[]) ORDER BY r."name"`,
      [userIds],
    );
    for (const { userId, ...role } of rows) {
      byUser.set(userId, [...(byUser.get(userId) ?? []), role]);
    }
    return byUser;
  }

  /**
   * Load a user for the details page: identity fields, roles, what those
   * roles allow and which role grants what, and the labels and releases
   * this user created.
   */
  async getUserDetails(id: UUID): Promise<UserDetailsResponse | null> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      return null;
    }

    const [labels, releases, roles, grants, usesTwoSteps] = await Promise.all([
      this.labelRepository.find({
        where: { createdById: id },
        select: ['id', 'name', 'email', 'description', 'country', 'createdAt', 'updatedAt'],
        order: { createdAt: 'DESC' },
        take: MAX_PAGE_SIZE,
      }),
      this.releaseRepository.find({
        where: { createdById: id },
        select: [
          'id',
          'title',
          'version',
          'status',
          'upc',
          'coverArtUrl',
          'createdAt',
          'updatedAt',
        ],
        order: { createdAt: 'DESC' },
        take: MAX_PAGE_SIZE,
      }),
      this.rolesOfUsers([id]),
      this.dataSource.manager.query(
        `SELECT p."name" AS "permission", r."name" AS "role"
         FROM "user_roles" ur
         JOIN "roles" r ON r."id" = ur."role_id"
         JOIN "role_permissions" rp ON rp."role_id" = r."id"
         JOIN "permissions" p ON p."id" = rp."permission_id"
         WHERE ur."user_id" = $1 ORDER BY p."name", r."name"`,
        [id],
      ) as Promise<Array<{ permission: string; role: string }>>,
      this.dataSource.getRepository(UserMfa).exist({ where: { userId: id, confirmedAt: Not(IsNull()) } }),
    ]);

    const permissionSources: Record<string, string[]> = {};
    for (const { permission, role } of grants) {
      (permissionSources[permission] ??= []).push(role);
    }
    const { password: _password, userRoles: _userRoles, ...rest } = user;

    return {
      ...rest,
      roles: roles.get(id) ?? [],
      permissions: Object.keys(permissionSources),
      permissionSources,
      usesTwoSteps,
      isDeleted: isDeletedAddress(user.email ?? ''),
      labels,
      releases,
    };
  }

  async listUsers({
    page,
    size,
    searchKey,
  }: {
    page: number;
    size: number;
    searchKey?: string;
  }): Promise<Pagination> {
    const { take, skip } = getPagination({ page, size });
    const search = searchKey?.trim();
    const matches = ILike(`%${escapeLike(search ?? '')}%`);
    const [users, count] = await this.userRepository.findAndCount({
      where: search ? [{ name: matches }, { email: matches }] : {},
      select: [
        'id',
        'name',
        'email',
        'phoneNumber',
        'status',
        'createdAt',
        'updatedAt',
        'createdById',
      ],
      order: { createdAt: 'DESC' },
      take,
      skip,
    });
    const roles = await this.rolesOfUsers(users.map((user) => user.id));
    const rows = users.map((user) => ({ ...user, roles: roles.get(user.id) ?? [] }));

    return getPagingData({ data: [rows, count], page, size });
  }

  async createUser({
    email,
    name,
    phoneNumber,
    password,
  }: {
    email: string;
    name: string;
    phoneNumber?: string | null;
    password: string;
  }): Promise<User> {
    const user = this.userRepository.create({
      email,
      name,
      phoneNumber,
      password,
    });

    return this.userRepository.save(user);
  }

  /** Takes turns with the deletion of the account. */
  private lockTarget(manager: EntityManager, id: UUID): Promise<User | null> {
    return manager
      .getRepository(User)
      .createQueryBuilder('user')
      .addSelect('user.erasedAt')
      .where({ id })
      .setLock('pessimistic_write')
      .getOne();
  }

  private assertNotErased(user: User): void {
    if (user.erasedAt) throw new ConflictException('This account was deleted');
  }

  /**
   * Sets the roles a user holds to exactly this list (RBAC-1). Returns null
   * when the user does not exist.
   *
   * Granting rules (RBAC-3), all read from the database inside one
   * transaction: nobody changes their own roles; the actor must hold every
   * permission of each role being added or taken away, so nobody grants or
   * removes what they do not hold; and the change is refused when it would
   * leave nobody able to assign and edit roles.
   */
  async setUserRoles(
    id: UUID,
    roleIds: UUID[],
    actorId: UUID,
  ): Promise<UserDetailsResponse | null> {
    const wanted = [...new Set(roleIds)];
    const changed = await this.dataSource.transaction(async (manager) => {
      const target = await this.lockTarget(manager, id);
      if (!target) return null;

      this.assertNotErased(target);
      if (actorId === id) {
        throw new ForbiddenException('You cannot change your own roles');
      }

      const roles = wanted.length
        ? await manager.getRepository(Role).find({ where: { id: In(wanted) } })
        : [];
      if (roles.length !== wanted.length) {
        throw new NotFoundException('Role not found');
      }

      const userRoleRepository = manager.getRepository(UserRole);
      const current = (await userRoleRepository.find({ where: { userId: id } })).map(
        (row) => row.roleId,
      );
      const added = wanted.filter((roleId) => !current.includes(roleId));
      const removed = current.filter((roleId) => !wanted.includes(roleId));

      const actorPermissions = await this.roleGrants.actorPermissions(actorId, manager);
      const given = await this.roleGrants.permissionsOfRoles(added, manager);
      this.roleGrants.assertCovers(
        actorPermissions,
        given,
        'You cannot give a role that grants permissions you do not hold',
      );
      this.roleGrants.assertCovers(
        actorPermissions,
        await this.roleGrants.permissionsOfRoles(removed, manager),
        'You cannot take away a role that grants permissions you do not hold',
      );

      if (removed.length > 0) {
        await userRoleRepository.delete({ userId: id, roleId: In(removed) });
      }
      if (added.length > 0) {
        await userRoleRepository.save(
          added.map((roleId) => ({ userId: id, roleId, assignedById: actorId })),
        );
      }
      if (removed.length > 0) {
        await this.roleGrants.assertSomeoneCanStillGrant(manager);
      }
      return { added, removed, given };
    });
    if (!changed) return null;

    const { added, removed, given } = changed;
    if (added.length > 0 || removed.length > 0) {
      await this.roleGrants.recordChange({ actorId, subjectId: id, given, details: { added, removed } });
    }

    this.resolver.invalidateUser(id);
    return this.getUserDetails(id);
  }

  /**
   * Deactivates or reactivates an account (ADMIN-4). A deactivated user is
   * turned away on their next request, and nothing they made is deleted.
   * Nobody changes their own status, the actor must hold every permission the
   * user holds, and the last person able to assign and edit roles stays active.
   */
  async setUserStatus(
    id: UUID,
    status: UserStatus,
    actorId: UUID,
  ): Promise<UserDetailsResponse | null> {
    const changed = await this.dataSource.transaction(async (manager) => {
      const target = await this.lockTarget(manager, id);
      if (!target) return false;
      this.assertNotErased(target);
      if (actorId === id) {
        throw new ForbiddenException('You cannot deactivate or reactivate your own account');
      }
      this.roleGrants.assertCovers(
        await this.roleGrants.actorPermissions(actorId, manager),
        (await this.resolver.read(id, manager))?.permissions ?? [],
        'You cannot change the status of a user who holds permissions you do not hold',
      );
      await manager.getRepository(User).update(id, { status });
      if (status !== UserStatus.ACTIVE) {
        await this.sessions.endAll(id, SessionEndReason.DEACTIVATED, { manager });
        await this.roleGrants.assertSomeoneCanStillGrant(manager);
      }
      return true;
    });
    if (!changed) return null;

    this.resolver.invalidateUser(id);
    return this.getUserDetails(id);
  }

  /**
   * Removes someone's authenticator app, for one who lost their phone and
   * their recovery codes (SEC-12). The rules are those of `setUserStatus`.
   * Whoever holds the phone may be signed in, so every session ends.
   */
  async resetMfa(id: UUID, actorId: UUID): Promise<UserDetailsResponse | null> {
    const email = await this.dataSource.transaction(async (manager) => {
      const target = await manager.getRepository(User).findOne({ where: { id } });
      if (!target) return null;
      if (actorId === id) {
        throw new ForbiddenException('You cannot reset your own two-step sign-in');
      }
      this.roleGrants.assertCovers(
        await this.roleGrants.actorPermissions(actorId, manager),
        (await this.resolver.read(id, manager))?.permissions ?? [],
        'You cannot reset the two-step sign-in of a user who holds permissions you do not hold',
      );
      const { affected } = await manager.getRepository(UserMfa).delete({ userId: id });
      if (!affected) throw new ConflictException('This user does not use two-step sign-in');
      await manager.getRepository(MfaRecoveryCode).delete({ userId: id });
      await this.sessions.endAll(id, SessionEndReason.MFA_RESET, { manager });
      return target.email;
    });
    if (email === null) return null;

    this.resolver.invalidateUser(id);
    await this.events.record({
      kind: SecurityEventKind.MFA_CHANGED, actorId, subjectId: id, details: { change: 'MFA_RESET' },
    });
    await this.notices.send(email, 'MFA_RESET');
    return this.getUserDetails(id);
  }
}
