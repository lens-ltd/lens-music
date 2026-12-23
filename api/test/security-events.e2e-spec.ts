import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { SecurityEventKind } from '../src/entities/security-event.entity';
import { SecurityAlertsService } from '../src/modules/security/security-alerts.service';
import { SecurityEventsService } from '../src/modules/security/security-events.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, mailsTo, registerUser } from './utils/users';

const READER = 'events-reader@example.com';

describe('Security events (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let reader: { id: string; token: string };
  let artist: { id: string; token: string };

  const http = () => request(app.getHttpServer());
  const signIn = (email: string) => http().post('/api/auth/login').send({ email, password: 'not the password' });
  const rows = (kind: SecurityEventKind) =>
    dataSource.query(`SELECT * FROM "security_events" WHERE "kind" = $1 ORDER BY "created_at"`, [kind]);
  const check = () => app.get(SecurityAlertsService).check();
  const alerts = () => mailsTo(READER).map((mail) => mail.subject).filter((subject) => !/verify|confirm|welcome/i.test(subject));

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    reader = await registerUser(app, READER, ['SUPER_ADMIN']);
    artist = await registerUser(app, 'events-artist@example.com');
    // The pauses between tries are real time, and not what this looks at.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { SignInAttemptsService } = require('../src/modules/auth/sign-in-attempts.service');
    jest.spyOn(SignInAttemptsService.prototype as { pause(ms: number): Promise<void> }, 'pause').mockResolvedValue(undefined);
  });
  beforeEach(async () => {
    await dataSource.query(`DELETE FROM "security_events"`);
    await dataSource.query(`DELETE FROM "security_alerts"`);
    jest.clearAllMocks();
  });
  afterAll(async () => {
    try {
      await dataSource?.query(`DELETE FROM "auth_attempts"`);
      await dataSource?.query(`DELETE FROM "security_events"`);
      await dataSource?.query(`DELETE FROM "security_alerts"`);
    } finally {
      await app?.close();
    }
  });

  it('writes down failed sign-ins without the address, and a lock once', async () => {
    for (let i = 0; i < 13; i += 1) await signIn('Events-Nobody@example.com');
    const failed = await rows(SecurityEventKind.FAILED_SIGN_IN);
    expect(failed).toHaveLength(10);
    expect(failed[0].email_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(failed[0].ip).toBeTruthy();
    expect(JSON.stringify(failed)).not.toContain('nobody');
    expect(await rows(SecurityEventKind.LOCKOUT)).toHaveLength(1);
  });

  it('writes down a refused permission once, however often it is tried', async () => {
    for (let i = 0; i < 3; i += 1) await http().get('/api/roles').set(bearer(artist.token)).expect(403);
    const refused = await rows(SecurityEventKind.PERMISSION_REFUSED);
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ actor_id: artist.id, details: { method: 'GET', route: '/api/roles' } });
  });

  it('writes down a role change, and tells the readers of the audit log when it gives staff access', async () => {
    const roleId = async (name: string) => (await dataSource.query(`SELECT "id" FROM "roles" WHERE "name" = $1`, [name]))[0].id;
    const set = async (names: string[]) =>
      http().put(`/api/users/${artist.id}/roles`).set(bearer(reader.token))
        .send({ roleIds: await Promise.all(names.map(roleId)) }).expect(200);
    await set(['ARTIST', 'VERIFIER']);
    await set(['ARTIST']);
    const changes = await rows(SecurityEventKind.ROLE_CHANGED);
    expect(changes.map(({ details }: { details: { privileged: boolean } }) => details.privileged)).toEqual([true, false]);
    expect(changes[0]).toMatchObject({ actor_id: reader.id, subject_id: artist.id });

    await check();
    expect(alerts()).toEqual(['Someone was given more access to Lens Music']);
    expect(mailsTo('events-artist@example.com')).toHaveLength(0);
  });

  it('sends each alert once an hour, and does not report the same events twice', async () => {
    const lock = (n: number) => app.get(SecurityEventsService).record({ kind: SecurityEventKind.LOCKOUT, emailHash: String(n).padStart(64, '0') });
    for (let n = 0; n < 9; n += 1) await lock(n);
    await check();
    expect(alerts()).toEqual([]);
    await lock(9);
    await check();
    await check();
    expect(alerts()).toEqual(['Many Lens Music accounts were locked']);

    for (let n = 10; n < 20; n += 1) await lock(n);
    await check();
    expect(alerts()).toHaveLength(1);
    await dataSource.query(`UPDATE "security_alerts" SET "sent_at" = "sent_at" - interval '61 minutes'`);
    await check();
    expect(alerts()).toHaveLength(2);
  });

  it('reports one address trying ten accounts, and one account opening fifty files', async () => {
    const events = app.get(SecurityEventsService);
    for (let n = 0; n < 10; n += 1) {
      await events.record({ kind: SecurityEventKind.FAILED_SIGN_IN, emailHash: String(n).padStart(64, '0'), ip: '203.0.113.9' });
    }
    // The same file again is not another file.
    for (let n = 0; n < 60; n += 1) {
      await events.record({ kind: SecurityEventKind.MASTER_OPENED, actorId: artist.id as never, details: { audioFileId: `f${n % 30}` } });
    }
    await check();
    expect(alerts()).toEqual(['One address tried many Lens Music accounts']);
    await events.record({ kind: SecurityEventKind.MASTER_OPENED, actorId: artist.id as never, details: { deliveryId: 'd', files: 20 } });
    await check();
    expect(alerts()).toEqual(['One address tried many Lens Music accounts', 'One account opened many audio files']);
  });

  it('lists the events to readers of the audit log only, and forgets them after a year', async () => {
    await http().get('/api/security-events').expect(401);
    await http().get('/api/security-events').set(bearer(artist.token)).expect(403);
    await dataSource.query(
      `INSERT INTO "security_events" ("kind", "created_at") VALUES ('LOCKOUT', now() - interval '13 months'), ('LOCKOUT', now() - interval '11 months')`,
    );
    const list = await http().get('/api/security-events?kind=PERMISSION_REFUSED').set(bearer(reader.token)).expect(200);
    expect(list.body.data.rows).toHaveLength(1);
    expect(list.body.data.rows[0].actor).toEqual({ id: artist.id, name: 'events-artist@example.com' });
    await http().get('/api/security-events?kind=NOPE').set(bearer(reader.token)).expect(400);

    await app.get(SecurityAlertsService).removeOld();
    expect(await rows(SecurityEventKind.LOCKOUT)).toHaveLength(1);
  });
});
