import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, FindOptionsWhere, ILike, In, Repository } from 'typeorm';
import { Role } from '../../entities/role.entity';
import { Permission } from '../../entities/permission.entity';
import { RolePermission } from '../../entities/role-permission.entity';
import { PERMISSION_AREAS, PERMISSIONS } from '../../constants/permission.constants';
import { UUID } from '../../types/common.types';
import { escapeLike, getPagination, getPagingData } from '../../helpers/pagination.helper';
import { PermissionResolver } from '../access/permission-resolver.service';
import { RoleGrantService } from '../access/role-grant.service';
import { CreateRoleDto, UpdateRoleDto } from './dto/create-role.dto';

export interface RoleHolder {
  id: UUID;
  name: string;
  email: string;
  status: string;
}

export interface RoleDetails {
  id: UUID;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
  permissions: string[];
  users: RoleHolder[];
}

const KNOWN_PERMISSIONS = new Set<string>(Object.values(PERMISSIONS));

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly resolver: PermissionResolver,
    private readonly roleGrants: RoleGrantService,
  ) {}

  /** Every permission, grouped the way the role editor shows them. */
  listPermissionAreas(): Array<{ area: string; permissions: string[] }> {
    return PERMISSION_AREAS.map(({ area, permissions }) => ({ area, permissions: [...permissions] }));
  }

  private cleanName(name: string): string {
    const cleaned = name.trim().replace(/\s+/g, ' ');
    if (!cleaned) throw new BadRequestException('A role needs a name');
    return cleaned;
  }

  private cleanPermissions(permissions: string[]): string[] {
    const wanted = [...new Set(permissions)];
    const unknown = wanted.filter((name) => !KNOWN_PERMISSIONS.has(name));
    if (unknown.length > 0) {
      throw new BadRequestException(`Unknown permission: ${unknown.join(', ')}`);
    }
    return wanted;
  }

  private async assertNameIsFree(manager: EntityManager, name: string, exceptId?: UUID) {
    const taken = await manager.getRepository(Role).findOne({ where: { name: ILike(name) } });
    if (taken && taken.id !== exceptId) {
      throw new ConflictException('A role with this name already exists');
    }
  }

  private async permissionNames(manager: EntityManager, roleId: UUID): Promise<string[]> {
    return (await this.roleGrants.permissionsOfRoles([roleId], manager)).sort();
  }

  /** Replaces the role's permissions with exactly this list. */
  private async writePermissions(manager: EntityManager, roleId: UUID, names: string[]) {
    const permissions = names.length
      ? await manager.getRepository(Permission).find({ where: { name: In(names) } })
      : [];
    if (permissions.length !== names.length) {
      throw new BadRequestException('A permission in the list is not installed yet');
    }
    const repository = manager.getRepository(RolePermission);
    await repository.delete({ roleId });
    if (permissions.length > 0) {
      await repository.save(
        permissions.map((permission) => ({ roleId, permissionId: permission.id })),
      );
    }
  }

  /**
   * Creates a role (RBAC-4). The creator is taken from the session, and the
   * role can only hold permissions its creator holds (RBAC-3).
   */
  async createRole(dto: CreateRoleDto, actorId: UUID): Promise<RoleDetails> {
    const name = this.cleanName(dto.name);
    const permissions = this.cleanPermissions(dto.permissions ?? []);
    const id = await this.dataSource.transaction(async (manager) => {
      await this.assertNameIsFree(manager, name);
      this.roleGrants.assertCovers(
        await this.roleGrants.actorPermissions(actorId, manager),
        permissions,
        'You cannot create a role with permissions you do not hold',
      );
      const role = await manager.getRepository(Role).save(
        manager.getRepository(Role).create({
          name,
          description: dto.description?.trim() || undefined,
          isSystem: false,
          createdById: actorId,
        }),
      );
      await this.writePermissions(manager, role.id, permissions);
      return role.id;
    });
    return this.getRoleById(id);
  }

  /** A role with the permissions it grants and the users who hold it. */
  async getRoleById(id: UUID): Promise<RoleDetails> {
    const role = await this.roleRepository.findOneBy({ id });
    if (!role) throw new NotFoundException('Role not found');
    const manager = this.dataSource.manager;
    const [permissions, users] = await Promise.all([
      this.permissionNames(manager, id),
      manager.query(
        `SELECT u."id", u."name", u."email", u."status"
         FROM "user_roles" ur JOIN "user" u ON u."id" = ur."user_id"
         WHERE ur."role_id" = $1 ORDER BY u."name"`,
        [id],
      ) as Promise<RoleHolder[]>,
    ]);
    return {
      id: role.id,
      name: role.name,
      description: role.description ?? null,
      isSystem: role.isSystem,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
      permissions,
      users,
    };
  }

  /** Roles, each with how many permissions it grants and how many users hold it. */
  async fetchRoles({
    size,
    page,
    name,
  }: {
    size: number;
    page: number;
    name?: string;
  }) {
    const condition: FindOptionsWhere<Role> = {};
    if (name) condition.name = ILike(`%${escapeLike(name)}%`);

    const { take, skip } = getPagination({ size, page });
    const [roles, count] = await this.roleRepository.findAndCount({
      where: condition,
      order: { isSystem: 'DESC', name: 'ASC' },
      take,
      skip,
    });
    const counts: Array<{ id: UUID; permissionCount: string; userCount: string }> = roles.length
      ? await this.dataSource.manager.query(
          `SELECT r."id",
             (SELECT COUNT(*) FROM "role_permissions" rp WHERE rp."role_id" = r."id") AS "permissionCount",
             (SELECT COUNT(*) FROM "user_roles" ur WHERE ur."role_id" = r."id") AS "userCount"
           FROM "roles" r WHERE r."id" = ANY($1::uuid[])`,
          [roles.map((role) => role.id)],
        )
      : [];
    const byId = new Map(counts.map((row) => [row.id, row]));
    const granted: Array<{ roleId: UUID; name: string }> = roles.length
      ? await this.dataSource.manager.query(
          `SELECT rp."role_id" AS "roleId", p."name" FROM "role_permissions" rp
           JOIN "permissions" p ON p."id" = rp."permission_id"
           WHERE rp."role_id" = ANY($1::uuid[]) ORDER BY p."name"`,
          [roles.map((role) => role.id)],
        )
      : [];
    const rows = roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description ?? null,
      isSystem: role.isSystem,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
      // The names let the client tell which roles a person may hand out.
      permissions: granted.filter((row) => row.roleId === role.id).map((row) => row.name),
      permissionCount: Number(byId.get(role.id)?.permissionCount ?? 0),
      userCount: Number(byId.get(role.id)?.userCount ?? 0),
    }));
    return getPagingData({ data: [rows, count], size, page });
  }

  /** Renames a role or changes its description. System roles keep their name. */
  async updateRole(id: UUID, dto: UpdateRoleDto): Promise<RoleDetails> {
    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Role);
      const role = await repository.findOneBy({ id });
      if (!role) throw new NotFoundException('Role not found');
      if (dto.name !== undefined) {
        const name = this.cleanName(dto.name);
        if (name !== role.name) {
          if (role.isSystem) throw new ForbiddenException('A system role cannot be renamed');
          await this.assertNameIsFree(manager, name, id);
          role.name = name;
        }
      }
      if (dto.description !== undefined) {
        role.description = (dto.description?.trim() || null) as string;
      }
      await repository.save(role);
    });
    return this.getRoleById(id);
  }

  /**
   * Replaces a role's permissions. System roles follow the seed and cannot be
   * edited. The actor must hold every permission being added or taken away
   * (RBAC-3), and the change is refused when it would leave nobody able to
   * assign and edit roles.
   */
  async setRolePermissions(id: UUID, permissions: string[], actorId: UUID): Promise<RoleDetails> {
    const wanted = this.cleanPermissions(permissions);
    const { added, removed } = await this.dataSource.transaction(async (manager) => {
      const role = await manager.getRepository(Role).findOneBy({ id });
      if (!role) throw new NotFoundException('Role not found');
      if (role.isSystem) {
        throw new ForbiddenException(
          'The permissions of a system role are fixed. Copy them into a new role to change them.',
        );
      }
      const current = await this.permissionNames(manager, id);
      const added = wanted.filter((name) => !current.includes(name));
      const removed = current.filter((name) => !wanted.includes(name));
      this.roleGrants.assertCovers(
        await this.roleGrants.actorPermissions(actorId, manager),
        [...added, ...removed],
        'You cannot add or remove a permission you do not hold',
      );
      await this.writePermissions(manager, id, wanted);
      await this.roleGrants.assertSomeoneCanStillGrant(manager);
      return { added, removed };
    });
    this.resolver.invalidateAll();
    if (added.length > 0 || removed.length > 0) {
      await this.roleGrants.recordChange({ actorId, given: added, details: { roleId: id, added, removed } });
    }
    return this.getRoleById(id);
  }

  /**
   * Deletes a role and takes it away from everyone who holds it (ADMIN-5).
   * Returns how many users held it. The actor must hold every permission the
   * role grants.
   */
  async deleteRole(id: UUID, actorId: UUID): Promise<{ removedFromUsers: number }> {
    const removedFromUsers = await this.dataSource.transaction(async (manager) => {
      const role = await manager.getRepository(Role).findOneBy({ id });
      if (!role) throw new NotFoundException('Role not found');
      if (role.isSystem) throw new ForbiddenException('A system role cannot be deleted');
      this.roleGrants.assertCovers(
        await this.roleGrants.actorPermissions(actorId, manager),
        await this.permissionNames(manager, id),
        'You cannot delete a role that grants permissions you do not hold',
      );
      const [{ count }]: Array<{ count: string }> = await manager.query(
        `SELECT COUNT(*) AS "count" FROM "user_roles" WHERE "role_id" = $1`,
        [id],
      );
      await manager.getRepository(RolePermission).delete({ roleId: id });
      // Assignments go with the role (ON DELETE CASCADE on user_roles).
      await manager.getRepository(Role).delete(id);
      await this.roleGrants.assertSomeoneCanStillGrant(manager);
      return Number(count);
    });
    this.resolver.invalidateAll();
    return { removedFromUsers };
  }
}
