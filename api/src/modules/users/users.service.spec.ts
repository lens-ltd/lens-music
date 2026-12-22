import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserService } from './users.service';
import { UUID } from '../../types/common.types';

const id = (value: string) => value as UUID;

/** role id -> permission names */
const ROLES: Record<string, string[]> = {
  super: ['READ_USER', 'UPDATE_USER', 'DELETE_USER', 'APPROVE_RELEASE', 'MANAGE_ALL_RELEASES'],
  admin: ['READ_USER', 'UPDATE_USER', 'DELETE_USER'],
  reviewer: ['READ_USER'],
  empty: [],
};

/** user id -> role id */
const USERS: Record<string, string | null> = {
  root: 'super',
  admin: 'admin',
  otherAdmin: 'admin',
  reviewer: 'reviewer',
  artist: null,
};

const setup = () => {
  const userRepository = {
    findOne: jest.fn(async ({ where }: { where: { id: string } }) =>
      where.id in USERS ? { id: where.id, roleId: USERS[where.id] } : null,
    ),
    update: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn(async (user: unknown) => user),
  };
  const roleRepository = {
    findOne: jest.fn(async ({ where }: { where: { id: string } }) =>
      where.id in ROLES ? { id: where.id, name: where.id.toUpperCase() } : null,
    ),
  };
  const rolePermissionRepository = {
    find: jest.fn(async ({ where }: { where: { roleId: string } }) =>
      (ROLES[where.roleId] ?? []).map((name) => ({ permission: { name } })),
    ),
  };
  const service = new UserService(
    userRepository as never,
    {} as never,
    {} as never,
    roleRepository as never,
    rolePermissionRepository as never,
  );
  jest.spyOn(service, 'getUserDetails').mockResolvedValue({ id: 'details' } as never);
  return { service, userRepository };
};

describe('UserService granting rules (FIX-6)', () => {
  it('lets a user assign a role whose permissions they all hold', async () => {
    const { service, userRepository } = setup();

    await service.assignUserRole(id('artist'), id('reviewer'), id('admin'));

    expect(userRepository.update).toHaveBeenCalledWith('artist', { roleId: 'reviewer' });
  });

  it('refuses a role that contains a permission the actor lacks', async () => {
    const { service, userRepository } = setup();

    await expect(
      service.assignUserRole(id('artist'), id('super'), id('admin')),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('refuses to let anyone change their own role, even downwards', async () => {
    const { service, userRepository } = setup();

    await expect(service.assignUserRole(id('admin'), id('super'), id('admin'))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.assignUserRole(id('root'), id('reviewer'), id('root'))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('refuses to change the role of a user who holds more than the actor', async () => {
    const { service, userRepository } = setup();

    await expect(
      service.assignUserRole(id('root'), id('reviewer'), id('admin')),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('reads the actor permissions from the database, so an actor without a role can grant nothing', async () => {
    const { service } = setup();

    await expect(
      service.assignUserRole(id('reviewer'), id('reviewer'), id('artist')),
    ).rejects.toBeInstanceOf(ForbiddenException);
    // A role with no permissions is still assignable to a user with none.
    await expect(service.assignUserRole(id('artist'), id('empty'), id('admin'))).resolves.toBeDefined();
  });

  it('answers 404 for a missing role and null for a missing user', async () => {
    const { service } = setup();

    await expect(
      service.assignUserRole(id('artist'), id('nope'), id('admin')),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.assignUserRole(id('ghost'), id('reviewer'), id('admin'))).resolves.toBeNull();
  });

  it('applies the same rules to deleting a user', async () => {
    const { service, userRepository } = setup();

    await expect(service.deleteUser(id('admin'), id('admin'))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.deleteUser(id('root'), id('admin'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(userRepository.remove).not.toHaveBeenCalled();

    await service.deleteUser(id('otherAdmin'), id('admin'));
    expect(userRepository.remove).toHaveBeenCalledTimes(1);
  });
});
