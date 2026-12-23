import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { PermissionResolver } from '../src/modules/access/permission-resolver.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, lastLinkTo, registerUser, TEST_PASSWORD } from './utils/users';

const SITE = 'http://localhost:5173';

interface Browser {
  token: string;
  /** The refresh cookie as the browser would send it. */
  cookie: string;
}

const cookieFrom = (response: request.Response): string | undefined =>
  (response.headers['set-cookie'] as unknown as string[] | undefined)?.at(-1);
const pair = (cookie?: string): string => cookie?.split(';')[0] ?? '';

describe('Sessions (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const http = () => request(app.getHttpServer());

  const signIn = async (email: string, password = TEST_PASSWORD, agent = 'Test browser'): Promise<Browser> => {
    const answer = await http().post('/api/auth/login').set('User-Agent', agent).send({ email, password }).expect(200);
    return { token: answer.body.data.accessToken, cookie: pair(cookieFrom(answer)) };
  };
  const refresh = (cookie: string, origin: string | null = SITE) => {
    const call = http().post('/api/auth/refresh').set('Cookie', cookie);
    return origin ? call.set('Origin', origin) : call;
  };
  const me = (token: string) => http().get('/api/auth/me').set(bearer(token));
  /** Puts the last refresh far enough back that the pause for two tabs is over. */
  const passGrace = () => dataSource.query(`UPDATE "sessions" SET "rotated_at" = "rotated_at" - interval '1 minute'`);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('gives a short access token and keeps the refresh token out of reach of the page', async () => {
    await registerUser(app, 'session-shape@example.com');
    const answer = await http()
      .post('/api/auth/login')
      .send({ email: 'session-shape@example.com', password: TEST_PASSWORD })
      .expect(200);
    const cookie = cookieFrom(answer)!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
    expect(JSON.stringify(answer.body)).not.toContain(pair(cookie).split('=')[1]);
    const payload = app.get(JwtService).decode(answer.body.data.accessToken) as Record<string, number>;
    expect(Object.keys(payload).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'sid', 'sub']);
    expect(payload.exp - payload.iat).toBe(15 * 60);
    const stored = await dataSource.query(`SELECT * FROM "sessions"`);
    expect(JSON.stringify(stored)).not.toContain(decodeURIComponent(pair(cookie)).split('.').at(-1));
  });

  it('refuses a token made for something else or signed another way', async () => {
    const user = await registerUser(app, 'session-forged@example.com');
    const jwt = app.get(JwtService);
    const { sub, sid } = jwt.decode(user.token) as { sub: string; sid: string };
    await me(jwt.sign({ sub, sid })).expect(200);
    await me(jwt.sign({ sub, sid }, { audience: 'another' })).expect(401);
    await me(jwt.sign({ sub, sid }, { issuer: 'another' })).expect(401);
    await me(jwt.sign({ sub, sid }, { algorithm: 'HS512' })).expect(401);
    await me(jwt.sign({ sub })).expect(401);
    await me(jwt.sign({ id: sub })).expect(401);
  });

  it('refreshes, and gives a new cookie each time', async () => {
    await registerUser(app, 'session-refresh@example.com');
    const browser = await signIn('session-refresh@example.com');
    const first = await refresh(browser.cookie).expect(200);
    expect(first.body.data.user.email).toBe('session-refresh@example.com');
    await me(first.body.data.accessToken).expect(200);
    const next = pair(cookieFrom(first));
    expect(next).not.toBe(browser.cookie);
    await passGrace();
    await refresh(next).expect(200);
  });

  it('refreshes only for our own site', async () => {
    await registerUser(app, 'session-origin@example.com');
    const browser = await signIn('session-origin@example.com');
    await refresh(browser.cookie, 'https://elsewhere.example').expect(403);
    await refresh(browser.cookie, null).expect(403);
    await http().post('/api/auth/logout').set('Cookie', browser.cookie).set('Origin', 'https://elsewhere.example').expect(403);
    await refresh(browser.cookie).expect(200);
  });

  it('lets two tabs refresh together', async () => {
    await registerUser(app, 'session-tabs@example.com');
    const browser = await signIn('session-tabs@example.com');
    const answers = await Promise.all([1, 2, 3].map(() => refresh(browser.cookie)));
    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200]);
    // Whichever answer the browser keeps, it holds a cookie that works.
    expect(new Set(answers.map((answer) => pair(cookieFrom(answer)))).size).toBe(1);
    await passGrace();
    await refresh(pair(cookieFrom(answers[0]))).expect(200);
  });

  it('ends the session when an old refresh token comes back, and records it', async () => {
    const user = await registerUser(app, 'session-replay@example.com');
    const browser = await signIn('session-replay@example.com');
    const taken = await refresh(browser.cookie).expect(200);
    await passGrace();
    await refresh(browser.cookie).expect(401);
    await me(taken.body.data.accessToken).expect(401);
    await refresh(pair(cookieFrom(taken))).expect(401);
    // Only that session: the one opened at sign-up goes on.
    await me(user.token).expect(200);
    const events = await dataSource.query(
      `SELECT "actor_id" FROM "audit_logs" WHERE "action" = 'auth.refreshTokenReused' AND "actor_id" = $1`,
      [user.id],
    );
    expect(events).toHaveLength(1);
  });

  it('makes the cookie useless once signed out', async () => {
    await registerUser(app, 'session-out@example.com');
    const browser = await signIn('session-out@example.com');
    const out = await http().post('/api/auth/logout').set('Cookie', browser.cookie).set('Origin', SITE).expect(200);
    expect(cookieFrom(out)).toMatch(/Expires=Thu, 01 Jan 1970/);
    await refresh(browser.cookie).expect(401);
    await me(browser.token).expect(401);
    // Signing out twice, or with nothing to end, is no error.
    await http().post('/api/auth/logout').set('Origin', SITE).expect(200);
  });

  it('ends after 30 days without use', async () => {
    const user = await registerUser(app, 'session-idle@example.com');
    const browser = await signIn('session-idle@example.com');
    await dataSource.query(`UPDATE "sessions" SET "expires_at" = now() - interval '1 second' WHERE "user_id" = $1`, [user.id]);
    app.get(PermissionResolver).invalidateUser(user.id);
    await refresh(browser.cookie).expect(401);
    await me(browser.token).expect(401);
  });

  it('lists the sessions of the person asking, and ends one or all others', async () => {
    const email = 'session-list@example.com';
    await registerUser(app, email);
    const [here, phone, laptop] = [await signIn(email, undefined, 'Here'), await signIn(email, undefined, 'Phone'), await signIn(email, undefined, 'Laptop')];
    const listed = await http().get('/api/auth/sessions').set(bearer(here.token)).expect(200);
    const rows: Array<{ id: string; userAgent: string; isCurrent: boolean }> = listed.body.data;
    expect(rows.map((row) => row.userAgent)).toEqual(expect.arrayContaining(['Here', 'Phone', 'Laptop']));
    expect(rows.filter((row) => row.isCurrent).map((row) => row.userAgent)).toEqual(['Here']);
    expect(rows[0].isCurrent).toBe(true);
    expect(JSON.stringify(rows)).not.toMatch(/hash/i);

    const phoneId = rows.find((row) => row.userAgent === 'Phone')!.id;
    const other = await registerUser(app, 'session-list-other@example.com');
    await http().delete(`/api/auth/sessions/${phoneId}`).set(bearer(other.token)).expect(404);
    await me(phone.token).expect(200);
    await http().delete(`/api/auth/sessions/${phoneId}`).set(bearer(here.token)).expect(200);
    await me(phone.token).expect(401);
    await me(laptop.token).expect(200);

    await http().delete('/api/auth/sessions').set(bearer(here.token)).expect(200);
    await me(laptop.token).expect(401);
    await me(here.token).expect(200);
  });

  it('ends every session on a password reset', async () => {
    const email = 'session-reset@example.com';
    const user = await registerUser(app, email);
    const browser = await signIn(email);
    await http().post('/api/auth/password-reset/request').send({ email }).expect(200);
    await http()
      .post('/api/auth/password-reset/confirm')
      .send({ token: lastLinkTo(email), password: 'copper lantern field' })
      .expect(200);
    await me(browser.token).expect(401);
    await me(user.token).expect(401);
    await refresh(browser.cookie).expect(401);
  });

  it('ends every session on a password change, and opens a new one for who made it', async () => {
    const email = 'session-change@example.com';
    await registerUser(app, email);
    const [here, other] = [await signIn(email), await signIn(email)];
    const changed = await http()
      .post('/api/auth/password')
      .set(bearer(here.token))
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'copper lantern field' })
      .expect(200);
    await me(other.token).expect(401);
    await me(here.token).expect(401);
    await refresh(here.cookie).expect(401);
    await me(changed.body.data.accessToken).expect(200);
    await refresh(pair(cookieFrom(changed))).expect(200);
  });

  it('ends the other sessions when the email changes', async () => {
    const email = 'session-email@example.com';
    await registerUser(app, email);
    const [here, other] = [await signIn(email), await signIn(email)];
    await http()
      .patch('/api/auth/profile')
      .set(bearer(here.token))
      .send({ email: 'session-email-new@example.com', currentPassword: TEST_PASSWORD })
      .expect(200);
    await me(here.token).expect(200);
    await me(other.token).expect(401);
  });

  it('ends every session on deactivation, and reactivation does not bring them back', async () => {
    const admin = await registerUser(app, 'session-admin@example.com', ['SUPER_ADMIN']);
    const user = await registerUser(app, 'session-off@example.com');
    const browser = await signIn('session-off@example.com');
    const setStatus = (status: string) =>
      http().patch(`/api/users/${user.id}/status`).set(bearer(admin.token)).send({ status }).expect(200);
    await setStatus('INACTIVE');
    await refresh(browser.cookie).expect(401);
    await setStatus('ACTIVE');
    await me(browser.token).expect(401);
    await refresh(browser.cookie).expect(401);
  });
});
