import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';
import { Label } from '../../entities/label.entity';
import { Release } from '../../entities/release.entity';
import { Role } from '../../entities/role.entity';
import { RolePermission } from '../../entities/role-permission.entity';
import { UUID } from '../../types/common.types';
import { getPagingData, getPagination, Pagination } from '../../helpers/pagination.helper';

/** User payload for detail views (no password; includes role + workspace). */
export type UserDetailsResponse = Omit<User, 'password' | 'assignedRole'> & {
  permissions: string[];
  roleName?: string;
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
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(RolePermission)
    private readonly rolePermissionRepository: Repository<RolePermission>,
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

  /**
   * Load a user for the details page: identity fields, role/permissions,
   * and labels/releases created by this user (createdById proxy).
   */
  async getUserDetails(id: UUID): Promise<UserDetailsResponse | null> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.assignedRole', 'role')
      .leftJoinAndSelect('role.permissions', 'rolePermission')
      .leftJoinAndSelect('rolePermission.permission', 'permission')
      .where('user.id = :id', { id })
      .getOne();

    if (!user) {
      return null;
    }

    const [labels, releases] = await Promise.all([
      this.labelRepository.find({
        where: { createdById: id },
        select: ['id', 'name', 'email', 'description', 'country', 'createdAt', 'updatedAt'],
        order: { createdAt: 'DESC' },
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
      }),
    ]);

    const permissions =
      user.assignedRole?.permissions
        ?.map((rp) => rp.permission?.name)
        .filter((name): name is string => Boolean(name)) ?? [];
    const roleName = user.assignedRole?.name;
    const { password: _password, assignedRole: _assignedRole, ...rest } = user;

    return {
      ...rest,
      permissions,
      roleName,
      labels,
      releases,
    };
  }

  async listUsers({
    page,
    size,
  }: {
    page: number;
    size: number;
  }): Promise<Pagination> {
    const { take, skip } = getPagination({ page, size });
    const data = await this.userRepository.findAndCount({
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

    return getPagingData({ data, page, size });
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

  async updatePassword(id: UUID, password: string): Promise<void> {
    await this.userRepository.update(id, { password });
  }

  /**
   * Assign a role to a user. Returns null when the user does not exist;
   * throws when the role does not exist. Returns the refreshed details
   * payload so consumers get the updated roleName/permissions.
   *
   * Granting rules (FIX-6): nobody changes their own role, and the actor must
   * already hold every permission in the role being granted and every
   * permission the target holds now. So a role can never give more than the
   * person assigning it has, and nobody can demote someone above them.
   * Permissions are read from the database, not from the actor's token.
   */
  async assignUserRole(
    id: UUID,
    roleId: UUID,
    actorId: UUID,
  ): Promise<UserDetailsResponse | null> {
    const target = await this.userRepository.findOne({ where: { id } });
    if (!target) return null;

    const role = await this.roleRepository.findOne({ where: { id: roleId } });
    if (!role) {
      throw new NotFoundException('Role not found');
    }

    if (actorId === id) {
      throw new ForbiddenException('You cannot change your own role');
    }

    const actorPermissions = await this.permissionsOfUser(actorId);
    const missingFromRole = (await this.permissionsOfRole(roleId)).filter(
      (permission) => !actorPermissions.has(permission),
    );
    if (missingFromRole.length > 0) {
      throw new ForbiddenException(
        `You cannot assign the role ${role.name}: it grants permissions you do not hold`,
      );
    }
    await this.assertActorCovers(actorPermissions, target, 'change the role of');

    await this.userRepository.update(id, { roleId });
    return this.getUserDetails(id);
  }

  async deleteUser(id: UUID, actorId: UUID): Promise<User | null> {
    const target = await this.userRepository.findOne({ where: { id } });
    if (!target) return null;
    if (actorId === id) {
      throw new ForbiddenException('You cannot delete your own account');
    }
    await this.assertActorCovers(await this.permissionsOfUser(actorId), target, 'delete');
    return this.userRepository.remove(target);
  }

  /** The actor must hold every permission the target holds. */
  private async assertActorCovers(
    actorPermissions: Set<string>,
    target: User,
    action: string,
  ): Promise<void> {
    if (!target.roleId) return;
    const targetPermissions = await this.permissionsOfRole(target.roleId);
    if (targetPermissions.some((permission) => !actorPermissions.has(permission))) {
      throw new ForbiddenException(
        `You cannot ${action} a user who holds permissions you do not hold`,
      );
    }
  }

  private async permissionsOfRole(roleId: UUID): Promise<string[]> {
    const rows = await this.rolePermissionRepository.find({
      where: { roleId },
      relations: { permission: true },
    });
    return rows.map((row) => row.permission?.name).filter(Boolean) as string[];
  }

  private async permissionsOfUser(userId: UUID): Promise<Set<string>> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user?.roleId) return new Set();
    return new Set(await this.permissionsOfRole(user.roleId));
  }
}
