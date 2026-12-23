import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

const SITE = 'http://localhost:5173';

describe('HTTP hardening (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  describe('headers, origins and bodies', () => {
    beforeAll(async () => {
      app = await createTestApp();
      for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(app.get(DataSource));
    });
    afterAll(async () => {
      await app?.close();
    });

    it('sends the security headers and does not name its framework', async () => {
      const { headers } = await http().get('/api/auth/me').expect(401);
      expect(headers['strict-transport-security']).toMatch(/max-age=\d{8}/);
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['content-security-policy']).toContain("default-src 'none'");
      expect(headers['x-powered-by']).toBeUndefined();
    });

    it('answers only the sites it is set up for', async () => {
      const own = await http()
        .options('/api/auth/login')
        .set({ Origin: SITE, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-workspace-id' });
      expect(own.headers['access-control-allow-origin']).toBe(SITE);
      expect(own.headers['access-control-allow-headers']).toContain('x-workspace-id');

      for (const origin of ['https://evil.example', 'http://localhost:5173.evil.example', 'null']) {
        const other = await http().get('/api/auth/me').set('Origin', origin);
        expect(other.headers['access-control-allow-origin']).toBeUndefined();
      }
    });

    it('refuses a body over 1 MB, and one that is not JSON', async () => {
      const big = await http().post('/api/auth/login').send({ email: 'a@b.test', password: 'x'.repeat(1_100_000) }).expect(413);
      expect(big.body.message).not.toContain('entity');
      await http().post('/api/auth/login').set('content-type', 'application/json').send('{"email":').expect(400);
      // Between the framework's 100 kB default and the new limit: read, then refused as a sign-in.
      const fits = await http().post('/api/auth/login').send({ email: 'a@b.test', password: 'x'.repeat(300_000) });
      expect(fits.status).not.toBe(413);
      expect(fits.status).toBeLessThan(500);
    });

    it('records the real address, not one the caller claims', async () => {
      const user = await registerUser(app, 'http-ip@example.com');
      await http()
        .patch('/api/auth/profile')
        .set({ ...bearer(user.token), 'X-Forwarded-For': '203.0.113.99' })
        .send({ name: 'Someone' })
        .expect(200);
      const [entry] = await app
        .get(DataSource)
        .query(`SELECT "ip" FROM "audit_logs" WHERE "actor_id" = $1 ORDER BY "created_at" DESC LIMIT 1`, [user.id]);
      expect(entry.ip).toMatch(/127\.0\.0\.1$/);
    });
  });

  describe('limits', () => {
    // Every test starts from zero.
    beforeEach(async () => {
      process.env.E2E_RATE_LIMITS = 'on';
      app = await createTestApp();
    });
    afterEach(async () => {
      delete process.env.E2E_RATE_LIMITS;
      delete process.env.TRUST_PROXY_HOPS;
      await app?.close();
    });
    // Another address each time: many tries for one are held back on their own (SEC-18).
    let tries = 0;
    const signIn = (forwardedFor = '198.51.100.1') =>
      http().post('/api/auth/login').set('X-Forwarded-For', forwardedFor).send({ email: `nobody-${(tries += 1)}@example.com`, password: 'wrong' });

    it('stops the eleventh sign-in in a minute, whatever address the caller claims', async () => {
      for (let i = 0; i < 10; i += 1) expect((await signIn(`198.51.100.${i}`)).status).not.toBe(429);
      const refused = await signIn('198.51.100.200').set('Origin', SITE).expect(429);
      expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
      expect(Number(refused.headers['retry-after'])).toBeLessThanOrEqual(60);
      // The page can read when to try again.
      expect(refused.headers['access-control-expose-headers']).toContain('Retry-After');
      // Other endpoints still answer.
      await http().get('/api/auth/me').expect(401);
    });

    it('counts each visitor apart behind the stated number of proxies', async () => {
      await app.close();
      process.env.TRUST_PROXY_HOPS = '1';
      app = await createTestApp();
      for (let i = 0; i < 10; i += 1) await signIn('198.51.100.1');
      await signIn('198.51.100.1').expect(429);
      expect((await signIn('198.51.100.2')).status).not.toBe(429);
      // Only the last entry comes from our proxy; one written by the caller is ignored.
      await signIn('198.51.100.77, 198.51.100.1').expect(429);
    });

    it('sends at most three reset links an hour to one address, however it is written', async () => {
      const ask = (email: string) => http().post('/api/auth/password-reset/request').send({ email });
      await ask('a@example.com').expect(200);
      await ask('A@example.com').expect(200);
      await ask('a@example.com').expect(200);
      await ask('a@Example.com').expect(429);
      // And five an hour from one place, whoever they are for.
      await ask('b@example.com').expect(200);
      await ask('c@example.com').expect(429);
    });

    it('stops guessing at links', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 21; i += 1) {
        statuses.push((await http().post('/api/auth/email/verify').send({ token: `guess-${i}-`.padEnd(64, 'x') })).status);
      }
      expect(statuses.slice(0, 20)).not.toContain(429);
      expect(statuses[20]).toBe(429);
    });
  });
});
