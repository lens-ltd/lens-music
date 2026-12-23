import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import logger from '../src/utils/logger';
import { createTestApp } from './utils/create-test-app';
import { bearer, lastLinkTo, registerUser } from './utils/users';

const PASSWORD = 'violet kettle harbour';

describe('Emailed links (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let admin: { id: string; token: string };
  const http = () => request(app.getHttpServer());
  const post = (path: string, body: object) => http().post(`/api/auth/${path}`).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    admin = await registerUser(app, 'lnk-admin@example.com', ['USER_ADMIN']);
    await registerUser(app, 'lnk-artist@example.com');
  });
  afterAll(async () => {
    await app?.close();
  });

  it('leaves no working link in any table or log line after a reset and an invitation', async () => {
    const lines: string[] = [];
    const write = (...args: unknown[]) => void lines.push(JSON.stringify(args));
    const spies = (['info', 'warn', 'error'] as const).map((level) => jest.spyOn(logger, level).mockImplementation(write as never));
    // Every request counts as slow, so each one is logged.
    const clock = jest.spyOn(process.hrtime, 'bigint');
    let ticks = BigInt(0);
    clock.mockImplementation(() => (ticks += BigInt(2_000_000_000)));

    await post('password-reset/request', { email: 'lnk-artist@example.com' }).expect(200);
    const reset = lastLinkTo('lnk-artist@example.com');
    await http().post('/api/auth/invitations').set(bearer(admin.token)).send({ email: 'lnk-new@example.com' }).expect(201);
    const invitation = lastLinkTo('lnk-new@example.com');

    // While both links still work, nothing stored opens them.
    const stored = async () => {
      const tables: Array<{ name: string }> = await dataSource.query(
        `SELECT quote_ident(table_name) AS "name" FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
      );
      const found: string[] = [];
      for (const { name } of tables) {
        const [{ hits }] = await dataSource.query(
          `SELECT count(*)::int AS "hits" FROM ${name} AS "row" WHERE "row"::text LIKE $1 OR "row"::text LIKE $2`,
          [`%${reset}%`, `%${invitation}%`],
        );
        if (hits > 0) found.push(name);
      }
      return found;
    };
    expect(await stored()).toEqual([]);

    await post('password-reset/check', { token: reset }).expect(200);
    await post('password-reset/confirm', { token: reset, password: PASSWORD }).expect(200);
    const checked = await post('invitations/check', { token: invitation }).expect(200);
    expect(checked.body.data.email).toBe('lnk-new@example.com');
    await post('invitations/complete', { token: invitation, name: 'New', password: PASSWORD }).expect(200);
    expect(await stored()).toEqual([]);

    clock.mockRestore();
    spies.forEach((spy) => spy.mockRestore());
    const log = lines.join('\n');
    expect(log).toContain('Slow request');
    expect(log).toContain('/api/auth/password-reset/confirm');
    expect(log).not.toContain(reset);
    expect(log).not.toContain(invitation);
  });

  it('uses a reset link once, even for two requests at the same time', async () => {
    await post('password-reset/request', { email: 'lnk-artist@example.com' }).expect(200);
    const token = lastLinkTo('lnk-artist@example.com');
    const answers = await Promise.all(
      ['first long password', 'second long password'].map((password) => post('password-reset/confirm', { token, password })),
    );
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 404]);
    await post('password-reset/check', { token }).expect(404);
  });

  it('no longer takes a link in the address', async () => {
    const token = 'a'.repeat(64);
    await http().get(`/api/auth/password-reset/${token}`).expect(404);
    await http().get(`/api/auth/invitations/${token}`).expect(404);
    await post(`invitations/${token}/complete`, { name: 'x', password: PASSWORD }).expect(404);
  });

  it('replaces the link when someone is invited again', async () => {
    const invite = async () => {
      await http().post('/api/auth/invitations').set(bearer(admin.token)).send({ email: 'lnk-again@example.com' }).expect(201);
      return lastLinkTo('lnk-again@example.com');
    };
    const [first, second] = [await invite(), await invite()];
    await post('invitations/check', { token: first }).expect(404);
    await post('invitations/check', { token: second }).expect(200);
  });
});
