import { INestApplication } from '@nestjs/common';
import { getRounds, hash } from 'bcrypt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, lastLinkTo, registerUser, TEST_PASSWORD } from './utils/users';

describe('Password rules (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let admin: { id: string; token: string };
  let user: { id: string; token: string };
  const http = () => request(app.getHttpServer());
  const post = (path: string, body: object, token?: string) =>
    http().post(`/api/auth/${path}`).set(token ? bearer(token) : {}).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    admin = await registerUser(app, 'pwd-admin@example.com', ['USER_ADMIN']);
    user = await registerUser(app, 'pwd-person@example.com');
  });
  afterAll(async () => {
    await app?.close();
  });

  it.each([
    ['password', 'short'],
    ['password1', 'short'],
    ['Password2026', 'common'],
    ['pwd-person-2026', 'email'],
    ['x'.repeat(73), 'long'],
  ])('refuses %s everywhere a password is chosen', async (password, reason) => {
    await post('invitations', { email: 'pwd-person-invited@example.com' }, admin.token).expect(201);
    const invitation = lastLinkTo('pwd-person-invited@example.com');
    await dataSource.query(`DELETE FROM "password_reset_tokens"`);
    await post('password-reset/request', { email: 'pwd-person@example.com' }).expect(200);
    const reset = lastLinkTo('pwd-person@example.com');

    const answers = {
      signUp: await post('register', { email: 'pwd-person@example.org', name: 'A', password }),
      invitation: await post('invitations/complete', {
        token: invitation,
        name: 'A',
        password: reason === 'email' ? 'pwd-person-invited-1' : password,
      }),
      reset: await post('password-reset/confirm', { token: reset, password }),
      change: await post('password', { currentPassword: TEST_PASSWORD, newPassword: password }, user.token),
    };
    for (const [route, answer] of Object.entries(answers)) {
      expect({ route, status: answer.status, code: answer.body.errorCode }).toEqual({ route, status: 400, code: `password.${reason}` });
    }
    // A refused password does not use the link up.
    await post('password-reset/check', { token: reset }).expect(200);
  });

  it('strengthens an old hash at the next sign-in, and only then', async () => {
    const roundsNow = async () => {
      const [{ password }] = await dataSource.query(`SELECT "password" FROM "user" WHERE "id" = $1`, [user.id]);
      return getRounds(password);
    };
    const usual = await roundsNow();
    await dataSource.query(`UPDATE "user" SET "password" = $2 WHERE "id" = $1`, [user.id, await hash(TEST_PASSWORD, usual - 2)]);
    await post('login', { email: 'pwd-person@example.com', password: 'not the right one' }).expect(400);
    expect(await roundsNow()).toBe(usual - 2);
    await post('login', { email: 'pwd-person@example.com', password: TEST_PASSWORD }).expect(200);
    expect(await roundsNow()).toBe(usual);
    await post('login', { email: 'pwd-person@example.com', password: TEST_PASSWORD }).expect(200);
  });

  it('takes as long to refuse an account with an old hash as an unknown address', async () => {
    await dataSource.query(`UPDATE "user" SET "password" = $2 WHERE "id" = $1`, [user.id, await hash(TEST_PASSWORD, 8)]);
    const timed = async (work: () => PromiseLike<unknown>) => {
      const startedAt = performance.now();
      await work();
      return performance.now() - startedAt;
    };
    const median = (times: number[]) => times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
    const attempt = async (email: string) => {
      await dataSource.query(`DELETE FROM "auth_attempts"`);
      return timed(() => post('login', { email, password: 'not the right one' }));
    };
    const [old, unknown, oneHash]: number[][] = [[], [], []];
    // In turn, so a busy moment on the machine slows all three alike.
    for (let i = 0; i < 20; i += 1) {
      old.push(await attempt('pwd-person@example.com'));
      unknown.push(await attempt(`pwd-nobody-${i}@example.com`));
      oneHash.push(await timed(() => hash(TEST_PASSWORD, 10)));
    }
    // Skipping the extra work for an old hash would show as three quarters of one.
    expect(Math.abs(median(old) - median(unknown))).toBeLessThan(median(oneHash) / 2);
  });
});
