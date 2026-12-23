import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { ReleaseStatus } from '../src/constants/release.constants';
import { NotificationKind } from '../src/entities/notification.entity';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { tellPerson } from '../src/modules/notifications/tell-person';
import { recordStatusChange } from '../src/modules/releases/release-history';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/** The bell in the top bar (UI-6). */
describe('Notifications (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artist: { id: string; token: string };
  let other: { id: string; token: string };
  let releaseId: string;

  const http = () => request(app.getHttpServer());
  const bell = async (who = artist) => (await http().get('/api/notifications').set(bearer(who.token)).expect(200)).body.data;
  const move = (from: ReleaseStatus, to: ReleaseStatus) =>
    dataSource.transaction((manager) => recordStatusChange(manager, { releaseId: releaseId as never, from, to }));

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    artist = await registerUser(app, 'bell-artist@example.com');
    other = await registerUser(app, 'bell-other@example.com');
    releaseId = (await http().post('/api/releases').set(bearer(artist.token)).send({}).expect(201)).body.data.id;
    await dataSource.query(`UPDATE releases SET title = 'Izuba' WHERE id = $1`, [releaseId]);
  });
  afterAll(() => app?.close());

  it('tells the person who made a release what stores did with it, and nobody else', async () => {
    await http().get('/api/notifications').expect(401);
    expect(await bell()).toEqual({ rows: [], unread: 0 });
    await move(ReleaseStatus.APPROVED, ReleaseStatus.DELIVERING);
    await move(ReleaseStatus.DELIVERING, ReleaseStatus.LIVE);
    // An approved change leaves the status where it was, and is told of on its own.
    await move(ReleaseStatus.LIVE, ReleaseStatus.LIVE);
    const { rows, unread } = await bell();
    expect(unread).toBe(1);
    expect(rows).toEqual([
      expect.objectContaining({ kind: 'RELEASE_LIVE', subject: 'Izuba', path: `/releases/${releaseId}`, readAt: null }),
    ]);
    expect((await bell(other)).rows).toEqual([]);
  });

  it('marks only what was shown as read, and only for that person', async () => {
    const shown = (await bell()).rows[0].createdAt;
    await tellPerson(dataSource.manager, { email: 'BELL-artist@example.com' }, { kind: NotificationKind.SPLIT_REQUESTED, subject: 'Izuba', path: '/splits' });
    await tellPerson(dataSource.manager, { email: 'bell-other@example.com' }, { kind: NotificationKind.PAYOUT_PAID, path: '/earnings' });
    await tellPerson(dataSource.manager, { email: 'nobody-here@example.com' }, { kind: NotificationKind.PAYOUT_PAID, path: '/earnings' });
    const read = (until: unknown) => http().put('/api/notifications/read').set(bearer(artist.token)).send({ until });
    await read('yesterday').expect(400);
    await read(shown).expect(204);
    const { rows, unread } = await bell();
    expect(unread).toBe(1);
    expect(rows.map(({ kind, readAt }: { kind: string; readAt: string | null }) => [kind, Boolean(readAt)])).toEqual([
      ['SPLIT_REQUESTED', false],
      ['RELEASE_LIVE', true],
    ]);
    expect((await bell(other)).unread).toBe(1);
  });

  it('forgets after 90 days', async () => {
    await dataSource.query(`UPDATE notifications SET created_at = now() - interval '91 days' WHERE user_id = $1 AND kind = 'RELEASE_LIVE'`, [artist.id]);
    await app.get(NotificationsService).removeOld();
    expect((await bell()).rows.map(({ kind }: { kind: string }) => kind)).toEqual(['SPLIT_REQUESTED']);
  });
});
