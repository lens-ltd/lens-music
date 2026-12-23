import { DataSource, In } from 'typeorm';
import { Role } from '../entities/role.entity';
import { RolePermission } from '../entities/role-permission.entity';
import { Permission } from '../entities/permission.entity';
import { User } from '../entities/user.entity';
import { UserRole } from '../entities/user-role.entity';
import {
  DEFAULT_SIGNUP_ROLE,
  SUPER_ADMIN_ROLE,
  SYSTEM_ROLES,
} from '../constants/system-roles.constants';
import { UserStatus } from '../constants/user.constants';
import { adminEmail } from '../config/admin.config';
import logger from '../utils/logger';


/**
 * Creates the system roles and keeps their permissions as the definitions say
 * (RBAC-6). Safe to run any number of times. Custom roles are never touched.
 */
export const seedRoles = async (dataSource: DataSource) => {
  const roleRepo = dataSource.getRepository(Role);
  const rolePermissionRepo = dataSource.getRepository(RolePermission);
  const permissionRepo = dataSource.getRepository(Permission);
  const userRepo = dataSource.getRepository(User);
  const userRoleRepo = dataSource.getRepository(UserRole);
  const seedLog = logger.child({ seed: 'roles' });

  const email = adminEmail();
  const adminUser = await userRepo.findOne({ where: { email } });
  if (!adminUser) {
    seedLog.warn({ email }, 'Skipped roles seed (admin user not found)');
    return;
  }

  const permissions = await permissionRepo.find();
  const permissionByName = new Map(permissions.map((permission) => [permission.name, permission]));
  const roleByName = new Map<string, Role>();

  for (const definition of SYSTEM_ROLES) {
    let role = await roleRepo.findOneBy({ name: definition.name });
    if (!role) {
      role = await roleRepo.save(
        roleRepo.create({
          name: definition.name,
          description: definition.description,
          isSystem: true,
          createdById: adminUser.id,
        }),
      );
      seedLog.info({ role: definition.name }, 'Added role');
    } else if (!role.isSystem || role.description !== definition.description) {
      role.isSystem = true;
      role.description = definition.description;
      role = await roleRepo.save(role);
    }
    roleByName.set(definition.name, role);

    const expectedPermissionNames =
      definition.permissions === 'ALL'
        ? permissions.map((permission) => permission.name)
        : definition.permissions;
    const expectedPermissionIds = expectedPermissionNames
      .map((permissionName) => permissionByName.get(permissionName)?.id)
      .filter((permissionId): permissionId is string => Boolean(permissionId));
    const expectedPermissionIdSet = new Set(expectedPermissionIds);

    const existingRolePermissions = await rolePermissionRepo.find({
      where: { roleId: role.id },
    });
    const existingPermissionIdSet = new Set(
      existingRolePermissions.map((rolePermission) => rolePermission.permissionId),
    );

    const missing = expectedPermissionIds.filter((id) => !existingPermissionIdSet.has(id));
    if (missing.length) {
      await rolePermissionRepo.save(
        missing.map((permissionId) =>
          rolePermissionRepo.create({ roleId: role!.id, permissionId, createdById: adminUser.id }),
        ),
      );
    }

    const staleRolePermissionIds = existingRolePermissions
      .filter((rolePermission) => !expectedPermissionIdSet.has(rolePermission.permissionId))
      .map((rolePermission) => rolePermission.id);
    if (staleRolePermissionIds.length) {
      await rolePermissionRepo.delete({ id: In(staleRolePermissionIds) });
    }

    seedLog.info(
      {
        role: definition.name,
        permissionsAdded: missing.length,
        stalePermissionsRemoved: staleRolePermissionIds.length,
      },
      'Role permissions seed complete',
    );
  }

  const give = async (userId: string, roleName: string): Promise<boolean> => {
    const role = roleByName.get(roleName);
    if (!role) return false;
    const held = await userRoleRepo.findOne({ where: { userId, roleId: role.id } });
    if (held) return false;
    await userRoleRepo.save({ userId, roleId: role.id, assignedById: null });
    return true;
  };

  if (await give(adminUser.id, SUPER_ADMIN_ROLE)) {
    seedLog.info({ userId: adminUser.id, role: SUPER_ADMIN_ROLE }, 'Assigned role to admin user');
  }

  // An active account with no role can do nothing at all: give it the sign-up default.
  const roleless: Array<{ id: string }> = await dataSource.query(
    `SELECT u."id" FROM "user" u
     WHERE u."status" = $1 AND NOT EXISTS (SELECT 1 FROM "user_roles" ur WHERE ur."user_id" = u."id")`,
    [UserStatus.ACTIVE],
  );
  for (const user of roleless) await give(user.id, DEFAULT_SIGNUP_ROLE);
  seedLog.info(
    { usersUpdated: roleless.length, role: DEFAULT_SIGNUP_ROLE },
    'Assigned the default role to active users without one',
  );
};
