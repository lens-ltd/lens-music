import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer } from './utils/users';

const EMAIL = 'first-admin@example.com';
const INITIAL = 'violet kettle harbour';
const NEXT = 'marble lantern orchard';

describe('The first admin (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const env = { ...process.env };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    process.env.ADMIN_EMAIL = EMAIL;
    await seedPermissions(dataSource);
  });

  afterAll(async () => {
    process.env = env;
    await app?.close();
  });

  it('is not created without a password that meets the policy', async () => {
    delete process.env.ADMIN_INITIAL_PASSWORD;
    await expect(seedUsers(dataSource)).rejects.toThrow('ADMIN_INITIAL_PASSWORD');
    process.env.ADMIN_INITIAL_PASSWORD = 'password1';
    await expect(seedUsers(dataSource)).rejects.toThrow('ADMIN_INITIAL_PASSWORD');
    const [{ count }] = await dataSource.query(`SELECT count(*)::int FROM "user" WHERE "email" = $1`, [EMAIL]);
    expect(count).toBe(0);
  });

  it('holds the admin role under the configured address, and must choose a password first', async () => {
    process.env.ADMIN_INITIAL_PASSWORD = INITIAL;
    await seedUsers(dataSource);
    await seedRoles(dataSource);

    const login = await http().post('/api/auth/login').send({ email: EMAIL, password: INITIAL }).expect(200);
    const auth = bearer(login.body.data.accessToken);
    expect(login.body.data.user.permissions.length).toBeGreaterThan(0);

    const refused = await http().get('/api/releases').set(auth).expect(403);
    expect(refused.body.code).toBe('password.change_required');
    const me = await http().get('/api/auth/me').set(auth).expect(200);
    expect(me.body.data.user.mustChangePassword).toBe(true);

    await http().post('/api/auth/password').set(auth).send({ currentPassword: 'wrong', newPassword: NEXT }).expect(400);
    await http().post('/api/auth/password').set(auth).send({ currentPassword: INITIAL, newPassword: 'password1' }).expect(400);
    await http().post('/api/auth/password').set(auth).send({ currentPassword: INITIAL, newPassword: INITIAL }).expect(400);
    await http().post('/api/auth/password').set(auth).send({ currentPassword: INITIAL, newPassword: NEXT }).expect(200);

    const again = await http().post('/api/auth/login').send({ email: EMAIL, password: NEXT }).expect(200);
    await http().get('/api/releases').set(bearer(again.body.data.accessToken)).expect(200);
  });

  it('is left alone when it already exists', async () => {
    delete process.env.ADMIN_INITIAL_PASSWORD;
    await expect(seedUsers(dataSource)).resolves.toMatchObject({ email: EMAIL });
  });
});
