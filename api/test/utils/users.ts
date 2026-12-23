import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { EmailService } from '../../src/modules/email/email.service';
import { PermissionResolver } from '../../src/modules/access/permission-resolver.service';

export const TEST_PASSWORD = 'Str0ng!Passw0rd';

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

type Mail = { to: string; subject: string; html: string };

/** The emails sent to an address, oldest first. */
export const mailsTo = (email: string): Mail[] =>
  jest
    .mocked((EmailService.prototype as never as { sendEmail: (mail: Mail) => Promise<void> }).sendEmail)
    .mock.calls.map(([mail]) => mail)
    .filter((mail) => mail.to === email);

/** The secret in the link of the newest email to an address. Only the email holds it. */
export const lastLinkTo = (email: string): string =>
  mailsTo(email).at(-1)?.html.match(/\/([a-f0-9]{64})/)?.[1] as string;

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
  await http
    .post('/api/auth/register')
    .send({ ...credentials, name: email })
    .expect(200);
  const dataSource = app.get(DataSource);
  const [{ id }]: Array<{ id: string }> = await dataSource.query(`SELECT "id" FROM "user" WHERE "email" = $1`, [email]);
  // An open sign-up signs in once its address is confirmed. Without that, the
  // user is like one who has since changed their address: signed in, unconfirmed (VER-6).
  await dataSource.query(
    options.confirmEmail === false
      ? `UPDATE "email_verification_tokens" SET "is_sign_up" = false WHERE "user_id" = $1`
      : `UPDATE "user" SET "email_verified_at" = now() WHERE "id" = $1`,
    [id],
  );
  if (roleNames) await setRoles(app, email, roleNames);
  const login = await http.post('/api/auth/login').send(credentials).expect(200);
  return { id, token: login.body.data.accessToken };
};
