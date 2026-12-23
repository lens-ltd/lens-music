import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { open } from '../src/helpers/secret-box.helper';
import { codeForStep, stepAt, toBase32 } from '../src/helpers/totp.helper';
import { PermissionResolver } from '../src/modules/access/permission-resolver.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, mailsTo, registerUser, TEST_PASSWORD } from './utils/users';

describe('Two-step sign-in (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const http = () => request(app.getHttpServer());
  const post = (path: string, body: object, token?: string) =>
    http().post(`/api/auth/${path}`).set(token ? bearer(token) : {}).send(body);
  const signIn = (email: string) => post('login', { email, password: TEST_PASSWORD });

  /** What the person's app shows, `ahead` steps from now. Also lets a code of this step be used again. */
  const codeOf = async (userId: string, ahead = 0) => {
    const [{ secret }] = await dataSource.query(`SELECT "secret" FROM "user_mfa" WHERE "user_id" = $1`, [userId]);
    return codeForStep(open(secret, userId), stepAt() + ahead);
  };
  const forgetLastCode = (userId: string) =>
    dataSource.query(`UPDATE "user_mfa" SET "last_used_step" = NULL WHERE "user_id" = $1`, [userId]);

  const turnOn = async (user: { id: string; token: string }): Promise<string[]> => {
    await post('mfa/setup', { currentPassword: TEST_PASSWORD }, user.token).expect(200);
    const answer = await post('mfa/confirm', { code: await codeOf(user.id) }, user.token).expect(200);
    await forgetLastCode(user.id);
    return answer.body.data.recoveryCodes;
  };

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('is set up with the password and confirmed with a code', async () => {
    const email = 'mfa-setup@example.com';
    const user = await registerUser(app, email);
    await post('mfa/setup', { currentPassword: 'not it' }, user.token).expect(400);
    const setup = await post('mfa/setup', { currentPassword: TEST_PASSWORD }, user.token).expect(200);
    const { key, address } = setup.body.data;
    expect(address).toContain(`secret=${key}`);

    // The key is not readable in the database, and nothing has changed at sign-in yet.
    const [{ secret }] = await dataSource.query(`SELECT "secret" FROM "user_mfa" WHERE "user_id" = $1`, [user.id]);
    expect(secret).not.toContain(key);
    expect(toBase32(open(secret, user.id))).toBe(key);
    expect((await signIn(email).expect(200)).body.data.accessToken).toBeTruthy();

    await post('mfa/confirm', { code: '000000' }, user.token).expect(400);
    const confirmed = await post('mfa/confirm', { code: await codeOf(user.id) }, user.token).expect(200);
    expect(new Set(confirmed.body.data.recoveryCodes).size).toBe(10);
    const stored = JSON.stringify(await dataSource.query(`SELECT * FROM "mfa_recovery_codes" WHERE "user_id" = $1`, [user.id]));
    expect(stored).not.toContain(confirmed.body.data.recoveryCodes[0]);
    expect(mailsTo(email).filter((mail) => /Two-step sign-in is on/.test(mail.subject))).toHaveLength(1);
    // A second setup must not replace the app that is in use.
    await post('mfa/setup', { currentPassword: TEST_PASSWORD }, user.token).expect(409);
    expect((await http().get('/api/auth/mfa').set(bearer(user.token)).expect(200)).body.data).toEqual({
      isOn: true, isRequired: false, dueAt: null, recoveryCodesLeft: 10,
    });
  });

  it('asks for a code after the password, and gives no session before it', async () => {
    const email = 'mfa-login@example.com';
    const user = await registerUser(app, email);
    await turnOn(user);
    const first = await signIn(email).expect(200);
    expect(first.body.data).toEqual({ mfaRequired: true, challenge: expect.any(String) });
    expect(first.headers['set-cookie']).toBeUndefined();
    const { challenge } = first.body.data;
    await http().get('/api/auth/me').set(bearer(challenge)).expect(401);

    await post('login/code', { challenge, code: '000000' }).expect(400);
    await post('login/code', { challenge: user.token, code: await codeOf(user.id) }).expect(400);
    const code = await codeOf(user.id);
    const done = await post('login/code', { challenge, code }).expect(200);
    await http().get('/api/auth/me').set(bearer(done.body.data.accessToken)).expect(200);
    expect(done.headers['set-cookie']).toBeDefined();

    // Neither that code nor an older one opens anything again.
    expect((await post('login/code', { challenge, code }).expect(400)).body.errorCode).toBe('mfa.codeRefused');
    await post('login/code', { challenge, code: await codeOf(user.id, -1) }).expect(400);
    await post('login/code', { challenge, code: await codeOf(user.id, 1) }).expect(200);
  });

  it('accepts one code once when two requests bring it together', async () => {
    const email = 'mfa-race@example.com';
    const user = await registerUser(app, email);
    await turnOn(user);
    const { challenge } = (await signIn(email)).body.data;
    const code = await codeOf(user.id);
    const answers = await Promise.all([1, 2, 3].map(() => post('login/code', { challenge, code })));
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 400, 400]);
  });

  it('accepts a recovery code once, however it is typed', async () => {
    const email = 'mfa-recovery@example.com';
    const user = await registerUser(app, email);
    const [code, other] = await turnOn(user);
    const { challenge } = (await signIn(email)).body.data;
    await post('login/code', { challenge, code: ` ${code.toUpperCase().replace('-', ' ')} ` }).expect(200);
    await post('login/code', { challenge, code }).expect(400);

    // New ones replace the rest.
    const renewed = await post('mfa/recovery-codes', { code: await codeOf(user.id) }, user.token).expect(200);
    await post('login/code', { challenge, code: other }).expect(400);
    await post('login/code', { challenge, code: renewed.body.data.recoveryCodes[0] }).expect(200);
  });

  it('stops guesses, and the right password does not start the count again', async () => {
    const email = 'mfa-guess@example.com';
    const user = await registerUser(app, email);
    await turnOn(user);
    await dataSource.query(
      `INSERT INTO "auth_attempts" ("email_hash", "outcome")
       SELECT encode(sha256(convert_to($1, 'UTF8')), 'hex'), 'FAILED' FROM generate_series(1, 10)`,
      [`mfa:${user.id}`],
    );
    const { challenge } = (await signIn(email).expect(200)).body.data;
    await post('login/code', { challenge, code: await codeOf(user.id) }).expect(400);
  });

  it('forgets the password step once the password changes', async () => {
    const email = 'mfa-stale@example.com';
    const user = await registerUser(app, email);
    await turnOn(user);
    const { challenge } = (await signIn(email)).body.data;
    await post('password', { currentPassword: TEST_PASSWORD, newPassword: 'copper lantern field' }, user.token).expect(200);
    const late = await post('login/code', { challenge, code: await codeOf(user.id) }).expect(400);
    expect(late.body.errorCode).toBe('mfa.challengeExpired');
  });

  it('is turned off with the password and a code, unless the role needs it', async () => {
    const email = 'mfa-off@example.com';
    const user = await registerUser(app, email);
    await turnOn(user);
    const stop = (token: string, body: object) => post('mfa/disable', body, token);
    await stop(user.token, { currentPassword: TEST_PASSWORD, code: '000000' }).expect(400);
    await stop(user.token, { currentPassword: 'not it', code: await codeOf(user.id) }).expect(400);
    await stop(user.token, { currentPassword: TEST_PASSWORD, code: await codeOf(user.id) }).expect(200);
    expect((await signIn(email).expect(200)).body.data.accessToken).toBeTruthy();
    expect(mailsTo(email).filter((mail) => /Two-step sign-in is off/.test(mail.subject))).toHaveLength(1);

    const reviewer = await registerUser(app, 'mfa-required@example.com', ['REVIEWER']);
    await turnOn(reviewer);
    const refused = await stop(reviewer.token, { currentPassword: TEST_PASSWORD, code: await codeOf(reviewer.id) }).expect(400);
    expect(refused.body.errorCode).toBe('mfa.required');
  });

  it('gives people with privileged permissions 14 days, then opens nothing but the setup', async () => {
    const reviewer = await registerUser(app, 'mfa-grace@example.com', ['REVIEWER']);
    const auth = bearer(reviewer.token);
    const me = async () => (await http().get('/api/auth/me').set(auth).expect(200)).body.data.user;
    const before = await me();
    expect(before.mfa).toMatchObject({ isOn: false, isRequired: true });
    const days = (new Date(before.mfa.dueAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(13.9);
    expect(days).toBeLessThanOrEqual(14);
    expect(before.mustSetUpMfa).toBe(false);
    await http().get('/api/releases').set(auth).expect(200);

    await dataSource.query(`UPDATE "user" SET "mfa_due_at" = now() - interval '1 minute' WHERE "id" = $1`, [reviewer.id]);
    app.get(PermissionResolver).invalidateUser(reviewer.id);
    expect((await me()).mustSetUpMfa).toBe(true);
    for (const path of ['releases', 'users', 'auth/sessions']) {
      const refused = await http().get(`/api/${path}`).set(auth).expect(403);
      expect(refused.body.code).toBe('mfa.setup_required');
    }
    await turnOn(reviewer);
    await http().get('/api/releases').set(auth).expect(200);
  });

  it('leaves everyone else free to choose', async () => {
    const artist = await registerUser(app, 'mfa-artist@example.com');
    const me = await http().get('/api/auth/me').set(bearer(artist.token)).expect(200);
    expect(me.body.data.user.mfa).toEqual({ isOn: false, isRequired: false, dueAt: null });
  });

  it('can be reset by an administrator who holds as much as the person', async () => {
    const admin = await registerUser(app, 'mfa-admin@example.com', ['SUPER_ADMIN']);
    const helper = await registerUser(app, 'mfa-helper@example.com', ['USER_ADMIN']);
    const email = 'mfa-lost@example.com';
    const lost = await registerUser(app, email);
    const reset = (id: string, token: string) => http().delete(`/api/users/${id}/mfa`).set(bearer(token));
    await reset(lost.id, admin.token).expect(409);
    await turnOn(lost);
    await turnOn(admin);
    await reset(lost.id, lost.token).expect(403);
    await reset(admin.id, helper.token).expect(403);
    await reset(admin.id, admin.token).expect(403);
    expect((await reset(lost.id, admin.token).expect(200)).body.data.usesTwoSteps).toBe(false);

    await http().get('/api/auth/me').set(bearer(lost.token)).expect(401);
    expect((await signIn(email).expect(200)).body.data.accessToken).toBeTruthy();
    expect(mailsTo(email).filter((mail) => /removed two-step/.test(mail.subject))).toHaveLength(1);
    const [entry] = await dataSource.query(
      `SELECT "changes" FROM "audit_logs" WHERE "action" = 'users.resetMfa' AND "entity_id" = $1`,
      [lost.id],
    );
    expect(JSON.stringify(entry.changes)).toContain('usesTwoSteps');
  });
});
