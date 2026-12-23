import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { ACCESS_CACHE_MS, PermissionResolver } from '../src/modules/access/permission-resolver.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser, TEST_PASSWORD, lastLinkTo } from './utils/users';

/**
 * Roles and permissions against a real database (RBAC-1 to RBAC-4): what a
 * user may do is the union of their roles, it is read fresh, and handing out
 * access follows the granting rules.
 */
describe('Roles and permissions (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let root: { id: string; token: string };
  const roleIds: Record<string, string> = {};

  const http = () => request(app.getHttpServer());
  const me = async (token: string) =>
    (await http().get('/api/auth/me').set(bearer(token)).expect(200)).body.data;
  const customRole = async (name: string, permissions: string[]): Promise<string> => {
    const created = await http()
      .post('/api/roles')
      .set(bearer(root.token))
      .send({ name, permissions })
      .expect(201);
    return created.body.data.id;
  };

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    const roles: Array<{ id: string; name: string }> = await dataSource.query(
      `SELECT "id", "name" FROM "roles"`,
    );
    for (const role of roles) roleIds[role.name] = role.id;
    root = await registerUser(app, 'rbac-root@example.com', ['SUPER_ADMIN']);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  describe('what a user may do', () => {
    it('gives a new account the Artist role', async () => {
      const artist = await registerUser(app, 'rbac-new@example.com');
      const session = await me(artist.token);
      expect(session.roles).toEqual([{ id: roleIds.ARTIST, name: 'ARTIST' }]);
      expect(session.permissions).toContain('CREATE_RELEASE');
      expect(session.permissions).not.toContain('APPROVE_RELEASE');
      expect(session.user.password).toBeUndefined();
    });

    it('is the union of the permissions of every role held', async () => {
      const both = await registerUser(app, 'rbac-union@example.com', ['ARTIST', 'REVIEWER']);
      const session = await me(both.token);
      expect(session.roles.map((role: { name: string }) => role.name)).toEqual(['ARTIST', 'REVIEWER']);
      expect(session.permissions).toEqual(
        expect.arrayContaining(['CREATE_RELEASE', 'APPROVE_RELEASE', 'READ_DELIVERY']),
      );
      expect(new Set(session.permissions).size).toBe(session.permissions.length);
    });

    it('keeps nothing but the user and the session in the token', async () => {
      const payload = app.get(JwtService).decode(root.token) as Record<string, unknown>;
      expect(Object.keys(payload).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'sid', 'sub']);
    });

    it('ignores permissions an old token still carries', async () => {
      const artist = await registerUser(app, 'rbac-oldtoken@example.com');
      const { sub, sid } = app.get(JwtService).decode(artist.token) as { sub: string; sid: string };
      const forged = app.get(JwtService).sign({
        sub,
        sid,
        email: 'rbac-oldtoken@example.com',
        permissions: ['READ_USER'],
        roleName: 'SUPER_ADMIN',
      });
      await http().get('/api/users').set(bearer(forged)).expect(403);
      await http().get('/api/releases').set(bearer(forged)).expect(200);
    });

    it('applies a role change on the next request, with the same token', async () => {
      const user = await registerUser(app, 'rbac-change@example.com');
      await http().get('/api/users').set(bearer(user.token)).expect(403);
      await http()
        .put(`/api/users/${user.id}/roles`)
        .set(bearer(root.token))
        .send({ roleIds: [roleIds.ARTIST, roleIds.USER_ADMIN] })
        .expect(200);
      await http().get('/api/users').set(bearer(user.token)).expect(200);
    });

    it('picks up a change made elsewhere once the cache window has passed', async () => {
      const user = await registerUser(app, 'rbac-cache@example.com');
      await http().get('/api/users').set(bearer(user.token)).expect(403);
      // Written behind the resolver's back, as another instance would.
      await dataSource.query(
        `INSERT INTO "user_roles" ("user_id", "role_id") VALUES ($1, $2)`,
        [user.id, roleIds.USER_ADMIN],
      );
      await http().get('/api/users').set(bearer(user.token)).expect(403);
      const now = Date.now();
      const clock = jest.spyOn(Date, 'now').mockReturnValue(now + ACCESS_CACHE_MS + 1);
      await http().get('/api/users').set(bearer(user.token)).expect(200);
      clock.mockRestore();
    });

    it('turns a deactivated user away at once, and lets them back when reactivated', async () => {
      const user = await registerUser(app, 'rbac-inactive@example.com');
      await http().get('/api/releases').set(bearer(user.token)).expect(200);
      await http()
        .patch(`/api/users/${user.id}/status`)
        .set(bearer(root.token))
        .send({ status: 'INACTIVE' })
        .expect(200);
      await http().get('/api/releases').set(bearer(user.token)).expect(401);
      const login = await http()
        .post('/api/auth/login')
        .send({ email: 'rbac-inactive@example.com', password: TEST_PASSWORD });
      expect(login.status).toBeGreaterThanOrEqual(400);
      await http()
        .patch(`/api/users/${user.id}/status`)
        .set(bearer(root.token))
        .send({ status: 'ACTIVE' })
        .expect(200);
      // Their sessions ended for good, so they sign in again.
      await http().get('/api/releases').set(bearer(user.token)).expect(401);
      const back = await http()
        .post('/api/auth/login')
        .send({ email: 'rbac-inactive@example.com', password: TEST_PASSWORD })
        .expect(200);
      await http().get('/api/releases').set(bearer(back.body.data.accessToken)).expect(200);
    });

    it('has no endpoint that deletes a user', async () => {
      await http().delete(`/api/users/${root.id}`).set(bearer(root.token)).expect(404);
    });

    it('shows on a user which role grants each permission', async () => {
      const both = await registerUser(app, 'rbac-sources@example.com', ['ARTIST', 'REVIEWER']);
      const details = (
        await http().get(`/api/users/${both.id}`).set(bearer(root.token)).expect(200)
      ).body.data;
      expect(details.permissionSources.READ_RELEASE).toEqual(['ARTIST', 'REVIEWER']);
      expect(details.permissionSources.APPROVE_RELEASE).toEqual(['REVIEWER']);
      expect(details.roles).toHaveLength(2);
    });
  });

  describe('granting rules', () => {
    it('lets nobody change their own roles', async () => {
      const response = await http()
        .put(`/api/users/${root.id}/roles`)
        .set(bearer(root.token))
        .send({ roleIds: [roleIds.ARTIST] })
        .expect(403);
      expect(response.body.message).toMatch(/your own roles/);
    });

    it('needs ASSIGN_ROLE, which UPDATE_USER no longer implies', async () => {
      const editorRole = await customRole('User editor', ['READ_USER', 'UPDATE_USER']);
      const editor = await registerUser(app, 'rbac-editor@example.com');
      const target = await registerUser(app, 'rbac-editor-target@example.com');
      await dataSource.query(`INSERT INTO "user_roles" ("user_id", "role_id") VALUES ($1, $2)`, [
        editor.id,
        editorRole,
      ]);
      app.get(PermissionResolver).invalidateAll();
      await http()
        .put(`/api/users/${target.id}/roles`)
        .set(bearer(editor.token))
        .send({ roleIds: [roleIds.ARTIST] })
        .expect(403);
    });

    it('refuses to give a role that holds a permission the giver lacks', async () => {
      const userAdmin = await registerUser(app, 'rbac-useradmin@example.com', ['USER_ADMIN']);
      const target = await registerUser(app, 'rbac-target@example.com');
      const refused = await http()
        .put(`/api/users/${target.id}/roles`)
        .set(bearer(userAdmin.token))
        .send({ roleIds: [roleIds.ARTIST, roleIds.SUPER_ADMIN] })
        .expect(403);
      expect(refused.body.message).toMatch(/permissions you do not hold/);
      expect((await me(target.token)).roles).toHaveLength(1);

      // A role made only of what they hold is theirs to give.
      await http()
        .put(`/api/users/${target.id}/roles`)
        .set(bearer(userAdmin.token))
        .send({ roleIds: [roleIds.ARTIST, roleIds.USER_ADMIN] })
        .expect(200);
    });

    it('refuses to take away a role that holds a permission the actor lacks', async () => {
      const userAdmin = await registerUser(app, 'rbac-useradmin2@example.com', ['USER_ADMIN']);
      const reviewer = await registerUser(app, 'rbac-reviewer@example.com', ['REVIEWER']);
      await http()
        .put(`/api/users/${reviewer.id}/roles`)
        .set(bearer(userAdmin.token))
        .send({ roleIds: [] })
        .expect(403);
      await http()
        .patch(`/api/users/${reviewer.id}/status`)
        .set(bearer(userAdmin.token))
        .send({ status: 'INACTIVE' })
        .expect(403);
    });

    it('refuses to create or edit a role with a permission the editor lacks', async () => {
      const roleAdmin = await registerUser(app, 'rbac-roleadmin@example.com', ['ROLE_ADMIN']);
      await http()
        .post('/api/roles')
        .set(bearer(roleAdmin.token))
        .send({ name: 'Too much', permissions: ['READ_ROLE', 'APPROVE_RELEASE'] })
        .expect(403);

      const created = await http()
        .post('/api/roles')
        .set(bearer(roleAdmin.token))
        .send({ name: 'Role reader', permissions: ['READ_ROLE'], createdById: root.id })
        .expect(201);
      const id = created.body.data.id;
      const [row] = await dataSource.query(`SELECT "created_by_id" FROM "roles" WHERE "id" = $1`, [id]);
      expect(row.created_by_id).toBe(roleAdmin.id);

      await http()
        .put(`/api/roles/${id}/permissions`)
        .set(bearer(roleAdmin.token))
        .send({ permissions: ['READ_ROLE', 'APPROVE_RELEASE'] })
        .expect(403);

      // Nor can they take out a permission they do not hold.
      const reviewDesk = await customRole('Review desk', ['READ_RELEASE', 'APPROVE_RELEASE']);
      await http()
        .put(`/api/roles/${reviewDesk}/permissions`)
        .set(bearer(roleAdmin.token))
        .send({ permissions: [] })
        .expect(403);
      await http().delete(`/api/roles/${reviewDesk}`).set(bearer(roleAdmin.token)).expect(403);

      const edited = await http()
        .put(`/api/roles/${id}/permissions`)
        .set(bearer(roleAdmin.token))
        .send({ permissions: ['READ_ROLE', 'READ_USER'] })
        .expect(200);
      expect(edited.body.data.permissions).toEqual(['READ_ROLE', 'READ_USER']);
    });

    it('never leaves the platform without someone who can assign and edit roles', async () => {
      // One person holds both permissions, through a custom role.
      const granters = await customRole('Granters', ['READ_ROLE', 'READ_USER', 'ASSIGN_ROLE', 'MANAGE_ROLE']);
      const last = await registerUser(app, 'rbac-last@example.com');
      await dataSource.query(`INSERT INTO "user_roles" ("user_id", "role_id") VALUES ($1, $2)`, [
        last.id,
        granters,
      ]);
      const superAdmins: Array<{ user_id: string }> = await dataSource.query(
        `SELECT "user_id" FROM "user_roles" WHERE "role_id" = $1`,
        [roleIds.SUPER_ADMIN],
      );
      await dataSource.query(`DELETE FROM "user_roles" WHERE "role_id" = $1`, [roleIds.SUPER_ADMIN]);
      app.get(PermissionResolver).invalidateAll();
      try {
        const editRefused = await http()
          .put(`/api/roles/${granters}/permissions`)
          .set(bearer(last.token))
          .send({ permissions: ['READ_ROLE', 'READ_USER', 'ASSIGN_ROLE'] })
          .expect(409);
        expect(editRefused.body.message).toMatch(/nobody able to assign and edit roles/);
        await http().delete(`/api/roles/${granters}`).set(bearer(last.token)).expect(409);
        expect((await me(last.token)).permissions).toContain('MANAGE_ROLE');
      } finally {
        for (const { user_id } of superAdmins) {
          await dataSource.query(`INSERT INTO "user_roles" ("user_id", "role_id") VALUES ($1, $2)`, [
            user_id,
            roleIds.SUPER_ADMIN,
          ]);
        }
        app.get(PermissionResolver).invalidateAll();
      }

      // With another holder around, the same edits go through.
      await http()
        .put(`/api/roles/${granters}/permissions`)
        .set(bearer(root.token))
        .send({ permissions: ['READ_ROLE'] })
        .expect(200);
    });

    it('refuses to deactivate the last person who can assign and edit roles', async () => {
      const others: Array<{ user_id: string }> = await dataSource.query(
        `SELECT "user_id" FROM "user_roles" WHERE "role_id" = $1 AND "user_id" <> $2`,
        [roleIds.SUPER_ADMIN, root.id],
      );
      await dataSource.query(
        `DELETE FROM "user_roles" WHERE "role_id" = $1 AND "user_id" <> $2`,
        [roleIds.SUPER_ADMIN, root.id],
      );
      // Someone who holds everything root holds, except the two role permissions.
      const all: Array<{ name: string }> = await dataSource.query(`SELECT "name" FROM "permissions"`);
      const almost = await customRole(
        'Almost everything',
        all.map((row) => row.name).filter((name) => name !== 'MANAGE_ROLE' && name !== 'ASSIGN_ROLE'),
      );
      const deputy = await registerUser(app, 'rbac-deputy@example.com');
      await dataSource.query(`INSERT INTO "user_roles" ("user_id", "role_id") VALUES ($1, $2)`, [
        deputy.id,
        almost,
      ]);
      app.get(PermissionResolver).invalidateAll();
      try {
        // The subset rule already stops the deputy; the last-holder rule is the backstop.
        await http()
          .patch(`/api/users/${root.id}/status`)
          .set(bearer(deputy.token))
          .send({ status: 'INACTIVE' })
          .expect(403);
        await http()
          .patch(`/api/users/${root.id}/status`)
          .set(bearer(root.token))
          .send({ status: 'INACTIVE' })
          .expect(403);
      } finally {
        for (const { user_id } of others) {
          await dataSource.query(`INSERT INTO "user_roles" ("user_id", "role_id") VALUES ($1, $2)`, [
            user_id,
            roleIds.SUPER_ADMIN,
          ]);
        }
        app.get(PermissionResolver).invalidateAll();
      }
    });
  });

  describe('role editing', () => {
    it('lists the permissions by area', async () => {
      const areas = (await http().get('/api/permissions').set(bearer(root.token)).expect(200)).body.data;
      expect(areas.map((area: { area: string }) => area.area)).toEqual(
        expect.arrayContaining(['RELEASES', 'DELIVERY', 'ROLES', 'MONEY']),
      );
      expect(areas.flatMap((area: { permissions: string[] }) => area.permissions)).toContain('MANAGE_ROLE');
    });

    it('protects system roles', async () => {
      const id = roleIds.REVIEWER;
      await http().patch(`/api/roles/${id}`).set(bearer(root.token)).send({ name: 'Critic' }).expect(403);
      await http()
        .put(`/api/roles/${id}/permissions`)
        .set(bearer(root.token))
        .send({ permissions: ['READ_RELEASE'] })
        .expect(403);
      await http().delete(`/api/roles/${id}`).set(bearer(root.token)).expect(403);
      const role = (await http().get(`/api/roles/${id}`).set(bearer(root.token)).expect(200)).body.data;
      expect(role).toMatchObject({ name: 'REVIEWER', isSystem: true });
      expect(role.permissions).toContain('APPROVE_RELEASE');
    });

    it('renames a custom role, refuses a taken name and an unknown permission', async () => {
      const id = await customRole('Press office', ['READ_RELEASE']);
      const renamed = await http()
        .patch(`/api/roles/${id}`)
        .set(bearer(root.token))
        .send({ name: 'Press desk', description: 'Reads the catalogue' })
        .expect(200);
      expect(renamed.body.data).toMatchObject({ name: 'Press desk', description: 'Reads the catalogue' });
      await http().patch(`/api/roles/${id}`).set(bearer(root.token)).send({ name: 'reviewer' }).expect(409);
      await http()
        .put(`/api/roles/${id}/permissions`)
        .set(bearer(root.token))
        .send({ permissions: ['FLY_TO_THE_MOON'] })
        .expect(400);
    });

    it('deletes a custom role and takes it away from its holders', async () => {
      const id = await customRole('Temporary', ['READ_USER']);
      const holder = await registerUser(app, 'rbac-holder@example.com');
      await http()
        .put(`/api/users/${holder.id}/roles`)
        .set(bearer(root.token))
        .send({ roleIds: [roleIds.ARTIST, id] })
        .expect(200);
      await http().get('/api/users').set(bearer(holder.token)).expect(200);

      const role = (await http().get(`/api/roles/${id}`).set(bearer(root.token)).expect(200)).body.data;
      expect(role.users.map((user: { id: string }) => user.id)).toEqual([holder.id]);

      const deleted = await http().delete(`/api/roles/${id}`).set(bearer(root.token)).expect(200);
      expect(deleted.body.data).toEqual({ removedFromUsers: 1 });
      await http().get('/api/users').set(bearer(holder.token)).expect(403);
      expect((await me(holder.token)).roles).toEqual([{ id: roleIds.ARTIST, name: 'ARTIST' }]);
    });

    it('seeds the system roles the same way twice', async () => {
      const snapshot = () =>
        dataSource.query(
          `SELECT r."name", COUNT(rp."id")::int AS "count" FROM "roles" r
           LEFT JOIN "role_permissions" rp ON rp."role_id" = r."id"
           WHERE r."is_system" GROUP BY r."name" ORDER BY r."name"`,
        );
      const before = await snapshot();
      await seedRoles(dataSource);
      expect(await snapshot()).toEqual(before);
      expect(before).toHaveLength(8);
    });
  });

  describe('invitations', () => {
    it('carry roles, within what the inviter holds', async () => {
      const userAdmin = await registerUser(app, 'rbac-inviter@example.com', ['USER_ADMIN']);
      await http()
        .post('/api/auth/invitations')
        .set(bearer(userAdmin.token))
        .send({ email: 'rbac-invited@example.com', roleIds: [roleIds.SUPER_ADMIN] })
        .expect(403);
      await http()
        .post('/api/auth/invitations')
        .set(bearer(root.token))
        .send({ email: 'rbac-invited@example.com', roleIds: [roleIds.ARTIST, roleIds.REVIEWER] })
        .expect(201);
      const token = lastLinkTo('rbac-invited@example.com');
      const completed = await http()
        .post('/api/auth/invitations/complete')
        .send({ token, name: 'Invited', password: TEST_PASSWORD })
        .expect(200);
      const session = await me(completed.body.data.accessToken);
      expect(session.roles.map((role: { name: string }) => role.name)).toEqual(['ARTIST', 'REVIEWER']);
    });
  });
});
