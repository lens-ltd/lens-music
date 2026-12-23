import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { EmailService } from '../src/modules/email/email.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { registerUser, TEST_PASSWORD } from './utils/users';

const NEW_PASSWORD = 'violet kettle harbour';

describe('Sign-in attempts and account discovery (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  /** Milliseconds each attempt was held back, instead of really waiting. */
  const waits: number[] = [];

  const http = () => request(app.getHttpServer());
  const signIn = (email: string, password = 'wrong password') =>
    http().post('/api/auth/login').send({ email, password });
  const signUp = (email: string, password = TEST_PASSWORD) =>
    http().post('/api/auth/register').send({ email, password, name: 'Someone' });
  const mailsTo = (email: string) =>
    jest
      .mocked((EmailService.prototype as never as { sendEmail: (mail: { to: string; subject: string; html: string }) => Promise<void> }).sendEmail)
      .mock.calls.map(([mail]) => mail)
      .filter((mail) => mail.to === email);
  const linkIn = (html: string) => html.match(/([a-f0-9]{64})/)?.[1] as string;
  const fail = async (email: string, times: number) => {
    const answers = [];
    for (let i = 0; i < times; i += 1) answers.push(await signIn(email));
    return answers;
  };
  const age = (minutes: number) =>
    dataSource.query(`UPDATE "auth_attempts" SET "created_at" = "created_at" - make_interval(mins => $1)`, [minutes]);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { SignInAttemptsService } = require('../src/modules/auth/sign-in-attempts.service');
    jest.spyOn(SignInAttemptsService.prototype as { pause(ms: number): Promise<void> }, 'pause').mockImplementation(async (ms) => {
      waits.push(ms);
    });
    for (const name of ['slow', 'locked', 'reset', 'known', 'inactive']) await registerUser(app, `att-${name}@example.com`);
  });
  beforeEach(() => {
    waits.length = 0;
  });
  afterAll(async () => {
    try {
      await dataSource?.query(`DELETE FROM "auth_attempts"`);
    } finally {
      await app?.close();
    }
  });

  it('holds back each try after five failures, for known and unknown addresses alike', async () => {
    for (const email of ['att-slow@example.com', 'att-nobody@example.com']) {
      waits.length = 0;
      await fail(email, 5);
      expect(waits).toEqual([]);
      await fail(email, 3);
      expect(waits).toEqual([1000, 2000, 4000]);
    }
    // The right password still works, and starts the count again.
    await signIn('Att-Slow@example.com', TEST_PASSWORD).expect(200);
    waits.length = 0;
    await fail('att-slow@example.com', 5);
    expect(waits).toEqual([]);
  });

  it('refuses even the right password after ten failures, with the same answer, for 15 minutes', async () => {
    const email = 'att-locked@example.com';
    const [first] = await fail(email, 10);
    const refused = await signIn(email, TEST_PASSWORD);
    expect(refused.status).toBe(first.status);
    expect(refused.body).toEqual(first.body);
    // Trying during the pause does not make it longer.
    await fail(email, 3);
    await age(15);
    await signIn(email, TEST_PASSWORD).expect(200);
  });

  it('lets the owner back in at once after a password reset', async () => {
    const email = 'att-reset@example.com';
    await fail(email, 10);
    await http().post('/api/auth/password-reset/request').send({ email: 'Att-Reset@Example.com' }).expect(200);
    const mail = mailsTo(email).at(-1);
    expect(mail?.subject).toBe('Reset your Lens Music password');
    await http().post('/api/auth/password-reset/confirm').send({ token: linkIn(mail!.html), password: NEW_PASSWORD }).expect(200);
    await signIn(email, NEW_PASSWORD).expect(200);
  });

  it('says an account is not active only to whoever knows its password', async () => {
    const email = 'att-inactive@example.com';
    await dataSource.query(`UPDATE "user" SET "status" = 'INACTIVE' WHERE "email" = $1`, [email]);
    const wrong = await signIn(email).expect(400);
    const unknown = await signIn('att-nobody-2@example.com').expect(400);
    expect(wrong.body).toEqual(unknown.body);
    const right = await signIn(email, TEST_PASSWORD).expect(400);
    expect(right.body.message).toMatch(/not active/);
  });

  it('answers a sign-up the same way whether or not the address has an account', async () => {
    const fresh = await signUp('att-fresh@example.com').expect(200);
    const known = await signUp('Att-Known@example.com').expect(200);
    expect(known.body).toEqual(fresh.body);
    expect(JSON.stringify(fresh.body)).not.toMatch(/accessToken|"user"/);
    expect(mailsTo('att-fresh@example.com').map((mail) => mail.subject)).toEqual(['Confirm your email for Lens Music']);
    expect(mailsTo('att-known@example.com').at(-1)?.subject).toBe('You already have a Lens Music account');
    // The password typed there changes nothing.
    await signIn('att-known@example.com', TEST_PASSWORD).expect(200);
    const [{ count }] = await dataSource.query(`SELECT count(*)::int AS "count" FROM "user" WHERE "email" = 'att-known@example.com'`);
    expect(count).toBe(1);
  });

  it('opens a new account once its address is confirmed, and not before', async () => {
    const email = 'att-new@example.com';
    await signUp(email).expect(200);
    const early = await signIn(email, TEST_PASSWORD).expect(400);
    // The same words an address with an account would give.
    expect(early.body).toEqual((await signIn('att-known@example.com', 'some other one').expect(400)).body);

    // Signing up again sends a new link and takes the new password.
    await signUp(email, NEW_PASSWORD).expect(200);
    const links = mailsTo(email).map((mail) => linkIn(mail.html));
    expect(links).toHaveLength(2);
    await http().post('/api/auth/email/verify').send({ token: links[0] }).expect(404);
    await http().post('/api/auth/email/verify').send({ token: links[1] }).expect(200);
    await signIn(email, TEST_PASSWORD).expect(400);
    await signIn(email, NEW_PASSWORD).expect(200);
  });

  it('takes a password reset as proof of the address', async () => {
    const email = 'att-lost-link@example.com';
    await signUp(email).expect(200);
    await http().post('/api/auth/password-reset/request').send({ email }).expect(200);
    await http()
      .post('/api/auth/password-reset/confirm')
      .send({ token: linkIn(mailsTo(email).at(-1)!.html), password: NEW_PASSWORD })
      .expect(200);
    await signIn(email, NEW_PASSWORD).expect(200);
  });

  it('keeps no address in clear, and forgets attempts after 30 days', async () => {
    const rows = await dataSource.query(`SELECT * FROM "auth_attempts"`);
    expect(rows.length).toBeGreaterThan(20);
    expect(JSON.stringify(rows)).not.toContain('example.com');
    await dataSource.query(`UPDATE "auth_attempts" SET "created_at" = now() - interval '31 days' WHERE "id" = $1`, [rows[0].id]);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    await app.get(require('../src/modules/auth/sign-in-attempts.service').SignInAttemptsService).removeOld();
    expect(await dataSource.query(`SELECT 1 FROM "auth_attempts" WHERE "id" = $1`, [rows[0].id])).toEqual([]);
  });

  it('takes as long for an unknown address as for a known one', async () => {
    const TRIES = 50;
    const time = async (address: (i: number) => string) => {
      const startedAt = process.hrtime.bigint();
      for (let i = 0; i < TRIES; i += 1) await signIn(address(i));
      return Number(process.hrtime.bigint() - startedAt) / 1e6 / TRIES;
    };
    await dataSource.query(`DELETE FROM "auth_attempts"`);
    await time((i) => `att-warm-${i}@example.com`);
    const known = await time(() => 'att-known@example.com');
    const unknown = await time((i) => `att-unknown-${i}@example.com`);
    expect(Math.abs(known - unknown)).toBeLessThan(20);
  }, 60_000);
});
