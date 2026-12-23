import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { PermissionResolver } from '../../src/modules/access/permission-resolver.service';

export const TEST_PASSWORD = 'Str0ng!Passw0rd';

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Sets a user's roles straight in the database, by role name, and drops the cached access. */
export const setRoles = async (app: INestApplication, email: string, roleNames: string[]) => {
  const dataSource = app.get(DataSource);
  const [user]: Array<{ id: string }> = await dataSource.query(
    `SELECT "id" FROM "user" WHERE "email" = $1`,
    [email],
  );
  if (!user) throw new Error(`No user ${email}`);
  await dataSource.query(`DELETE FROM "user_roles" WHERE "user_id" = $1`, [user.id]);
  const inserted: unknown[] = await dataSource.query(
    `INSERT INTO "user_roles" ("user_id", "role_id")
     SELECT $1, r."id" FROM "roles" r WHERE r."name" = ANY($2) RETURNING "id"`,
    [user.id, roleNames],
  );
  if (inserted.length !== roleNames.length) throw new Error(`Unknown role in ${roleNames.join(', ')}`);
  app.get(PermissionResolver).invalidateUser(user.id);
  return user.id;
};

/**
 * Registers a user and signs them in. Without role names they keep the
 * sign-up default; with them they hold exactly those roles.
 */
export const registerUser = async (
  app: INestApplication,
  email: string,
  roleNames?: string[],
  options: { confirmEmail?: boolean } = {},
): Promise<{ id: string; token: string }> => {
  const credentials = { email, password: TEST_PASSWORD };
  const http = request(app.getHttpServer());
  const registered = await http
    .post('/api/auth/register')
    .send({ ...credentials, name: email })
    .expect(200);
  const id: string = registered.body.data.user.id;
  // An open sign-up has to confirm its address before it can submit (VER-6).
  // Tests that are not about that start from a confirmed one.
  if (options.confirmEmail !== false) {
    await app
      .get(DataSource)
      .query(`UPDATE "user" SET "email_verified_at" = now() WHERE "id" = $1`, [id]);
  }
  if (roleNames) await setRoles(app, email, roleNames);
  const login = await http.post('/api/auth/login').send(credentials).expect(200);
  return { id, token: login.body.data.accessToken };
};
