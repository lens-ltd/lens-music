import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, lastLinkTo, mailsTo, registerUser, TEST_PASSWORD } from './utils/users';

const NEXT = 'copper lantern field';

/** Something that matters to the account tells its owner, once, by email (ACCT-3). */
describe('Account security emails (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const http = () => request(app.getHttpServer());
  const subjects = (email: string) => mailsTo(email).map((mail) => mail.subject);
  const about = (email: string, subject: RegExp) => mailsTo(email).filter((mail) => subject.test(mail.subject));

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('tells the owner once that the password changed', async () => {
    const email = 'notice-change@example.com';
    const user = await registerUser(app, email);
    const change = (currentPassword: string) =>
      http()
        .post('/api/auth/password')
        .set(bearer(user.token))
        .set('User-Agent', '<b>Browser</b>')
        .send({ currentPassword, newPassword: NEXT });
    await change('not the right one').expect(400);
    expect(about(email, /password was changed/)).toHaveLength(0);
    await change(TEST_PASSWORD).expect(200);
    const sent = about(email, /password was changed/);
    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain('music@lens.rw');
    expect(sent[0].html).not.toContain('<b>Browser');
    expect(sent[0].html).not.toContain(NEXT);
  });

  it('tells the owner once that the password was reset', async () => {
    const email = 'notice-reset@example.com';
    await registerUser(app, email);
    await http().post('/api/auth/password-reset/request').send({ email }).expect(200);
    await http().post('/api/auth/password-reset/confirm').send({ token: lastLinkTo(email), password: NEXT }).expect(200);
    expect(about(email, /password was changed/)).toHaveLength(1);
  });

  it('tells the old address that the email changed, and not the new one', async () => {
    const [before, after] = ['notice-old@example.com', 'notice-new@example.com'];
    const user = await registerUser(app, before);
    const save = (body: object) => http().patch('/api/auth/profile').set(bearer(user.token)).send(body).expect(200);
    await save({ name: 'Another name' });
    expect(about(before, /email .*was changed/)).toHaveLength(0);
    await save({ email: after, currentPassword: TEST_PASSWORD });
    expect(about(before, /email .*was changed/)).toHaveLength(1);
    expect(about(before, /email .*was changed/)[0].html).not.toContain(after);
    expect(subjects(after)).toEqual(['Confirm your email for Lens Music']);
  });

  it('says nothing to an old address nobody confirmed: it may be a stranger’s', async () => {
    const email = 'notice-unproved@example.com';
    const user = await registerUser(app, email, undefined, { confirmEmail: false });
    await http()
      .patch('/api/auth/profile')
      .set(bearer(user.token))
      .send({ email: 'notice-proved@example.com', currentPassword: TEST_PASSWORD })
      .expect(200);
    expect(about(email, /email .*was changed/)).toHaveLength(0);
  });

  it('tells the owner once when an old refresh token comes back', async () => {
    const email = 'notice-replay@example.com';
    await registerUser(app, email);
    const login = await http().post('/api/auth/login').send({ email, password: TEST_PASSWORD }).expect(200);
    const cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const refresh = () => http().post('/api/auth/refresh').set('Cookie', cookie).set('Origin', 'http://localhost:5173');
    await refresh().expect(200);
    expect(about(email, /signed you out/)).toHaveLength(0);
    await dataSource.query(`UPDATE "sessions" SET "rotated_at" = "rotated_at" - interval '1 minute'`);
    await refresh().expect(401);
    await refresh().expect(401);
    expect(about(email, /signed you out/)).toHaveLength(1);
  });
});
