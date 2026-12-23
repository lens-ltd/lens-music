import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { REVIEW_CHECKLIST } from '../src/constants/release-review.constants';
import { ReleaseReadinessService } from '../src/modules/releases/release-readiness.service';
import { DeletedAudioService } from '../src/modules/tracks/deleted-audio.service';
import { CloudinaryAudioUploaderService } from '../src/modules/uploads/cloudinary-audio-uploader.service';
import { seedDeliveryRoutes } from '../src/seeds/delivery.seeds';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedStores } from '../src/seeds/store.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/** Changing a release that stores have (LIFE-5): a draft beside it, a review, then an update. */
describe('Changes to a live release (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let people: Record<'artist' | 'reviewer' | 'stranger', { id: string; token: string }>;
  let live: string;
  let song: string;
  let stores: string[];

  const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, who: keyof typeof people = 'artist', body?: object) =>
    request(app.getHttpServer())[method](`/api${path}`).set(bearer(people[who].token)).send(body);
  const one = async (sql: string, values: unknown[] = []) => (await dataSource.query(sql, values))[0];
  const start = async () => (await call('post', `/releases/${live}/revision`).expect(200)).body.data.id as string;
  const songOf = async (release: string) => (await one(`SELECT id FROM tracks WHERE release_id = $1`, [release])).id as string;
  const toReview = (id: string) =>
    dataSource.query(`UPDATE releases SET status = 'REVIEW', submitted_by_id = $2, submitted_at = now() WHERE id = $1`, [id, people.artist.id]);
  const approve = (id: string) => call('post', `/releases/${id}/approve`, 'reviewer', { checklist: [...REVIEW_CHECKLIST] });

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles, seedStores, seedDeliveryRoutes]) await seed(dataSource);
    people = {
      artist: await registerUser(app, 'change-artist@example.com'),
      reviewer: await registerUser(app, 'change-reviewer@example.com', ['REVIEWER']),
      stranger: await registerUser(app, 'change-stranger@example.com'),
    };
    const readiness = app.get(ReleaseReadinessService);
    jest.spyOn(readiness, 'evaluate').mockResolvedValue({ issues: [], ready: true, progress: { done: 1, total: 1 } } as never);
    jest.spyOn(readiness, 'assertComplete').mockResolvedValue([] as never);

    live = (await call('post', '/releases', 'artist', {}).expect(201)).body.data.id;
    song = (await call('post', '/tracks', 'artist', { title: 'Umuseke', releaseId: live }).expect(201)).body.data.id;
    stores = (await dataSource.query(`SELECT id FROM stores WHERE is_active ORDER BY sort_order LIMIT 3`)).map(({ id }: { id: string }) => id);
    await dataSource.query(`DELETE FROM release_stores WHERE release_id = $1`, [live]);
    await dataSource.query(
      `INSERT INTO release_stores (release_id, store_id, delivery_status, ddex_message_sent_at, live_at)
       SELECT $1, unnest($2::uuid[]), 'LIVE', now(), now()`,
      [live, stores.slice(0, 2)],
    );
    await dataSource.query(`UPDATE tracks SET isrc = 'RWCHG2600001' WHERE id = $1`, [song]);
    await dataSource.query(
      `INSERT INTO audio_files (track_id, file_type, storage_path, cloudinary_public_id, is_primary)
       VALUES ($1, 'WAV', 'https://example.com/a.wav', 'change/a', true)`,
      [song],
    );
    await dataSource.query(
      `UPDATE releases SET title = 'Umuseke', upc = '123456789012', auto_add_new_stores = false,
         digital_release_date = '2026-01-10', release_asap = false WHERE id = $1`,
      [live],
    );
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  it('opens only for a release that stores have, and only for its workspace', async () => {
    await call('post', `/releases/${live}/revision`).expect(409);
    await dataSource.query(`UPDATE releases SET status = 'LIVE' WHERE id = $1`, [live]);
    await call('post', `/releases/${live}/revision`, 'stranger').expect(403);
    await dataSource.query(`UPDATE releases SET takedown_requested_at = now() WHERE id = $1`, [live]);
    await call('post', `/releases/${live}/revision`).expect(409);
    await dataSource.query(`UPDATE releases SET takedown_requested_at = NULL WHERE id = $1`, [live]);
  });

  it('copies the release into one draft, however often it is asked', async () => {
    const [first, second] = await Promise.all([start(), start()]);
    expect(second).toBe(first);
    expect(await start()).toBe(first);
    expect(await one(`SELECT title, upc, status, revision_of_id FROM releases WHERE id = $1`, [first])).toEqual({
      title: 'Umuseke', upc: '123456789012', status: 'DRAFT', revision_of_id: live,
    });
    expect(await one(`SELECT isrc, revision_of_id FROM tracks WHERE release_id = $1`, [first])).toEqual({
      isrc: 'RWCHG2600001', revision_of_id: song,
    });
    expect((await one(`SELECT count(*)::int AS n FROM release_stores WHERE release_id = $1 AND delivery_status = 'PENDING'`, [first])).n).toBe(2);
    // The release itself is untouched, and says that a change is open.
    const { body } = await call('get', `/releases/${live}`).expect(200);
    expect(body.data).toMatchObject({ status: 'LIVE', openRevision: { id: first, status: 'DRAFT' } });
    await call('post', `/releases/${first}/revision`).expect(404);
  });

  it('keeps the draft out of the catalogue and the counts', async () => {
    const draft = await start();
    const releases = await call('get', '/releases').expect(200);
    expect(releases.body.data.rows.map(({ id }: { id: string }) => id)).toEqual([live]);
    const songs = await call('get', '/tracks/catalogue').expect(200);
    expect(songs.body.data.rows.map(({ id }: { id: string }) => id)).toEqual([song]);
    const summary = JSON.stringify((await call('get', '/dashboard/summary').expect(200)).body.data);
    expect(summary).not.toContain(draft);
  });

  it('keeps the songs, their order, audio, codes and stores', async () => {
    const draft = await start();
    const copy = await songOf(draft);
    await call('post', '/tracks', 'artist', { title: 'New', releaseId: draft }).expect(409);
    await call('delete', `/tracks/${copy}`).expect(409);
    await call('post', `/releases/${draft}/tracks/bulk`, 'artist', {
      files: [{ secureUrl: 'https://example.com/b.wav', publicId: 'b', bytes: 1, originalFilename: 'b.wav' }],
    }).expect(409);
    await call('get', `/tracks/${copy}/audio/sign`).expect(409);
    await call('patch', `/tracks/${copy}`, 'artist', { isrc: 'RWCHG2600002' }).expect(409);
    await call('patch', `/tracks/${copy}`, 'artist', { trackNumber: 4 }).expect(409);
    await call('patch', `/releases/${draft}`, 'artist', { upc: '036000291452' }).expect(409);
    await call('patch', `/releases/${draft}`, 'artist', { storeIds: [stores[0]] }).expect(409);
    await call('post', `/releases/${draft}/stores`, 'artist', { storeIds: [stores[0]] }).expect(409);
    const [{ id }] = await dataSource.query(`SELECT id FROM release_stores WHERE release_id = $1`, [draft]);
    await call('delete', `/releases/${draft}/stores/${id}`).expect(409);
    await call('post', `/releases/${draft}/deliver`, 'reviewer').expect((response) => {
      if (response.status < 400) throw new Error('A draft of changes was delivered');
    });
  });

  it('shows what changed, and to nobody outside', async () => {
    const draft = await start();
    await call('patch', `/releases/${draft}`, 'artist', { title: 'Umuseke mushya', storeIds: stores }).expect(200);
    await call('patch', `/tracks/${await songOf(draft)}`, 'artist', { title: 'Umuseke (Live)' }).expect(200);
    const { body } = await call('get', `/releases/${draft}/revision`, 'reviewer').expect(200);
    expect(body.data.release).toEqual({ id: live, title: 'Umuseke', status: 'LIVE' });
    expect(body.data.changes).toEqual([
      { field: 'title', track: null, before: 'Umuseke', after: 'Umuseke mushya' },
      { field: 'stores', track: null, before: expect.any(Array), after: expect.any(Array) },
      { field: 'title', track: 'Umuseke', before: 'Umuseke', after: 'Umuseke (Live)' },
    ]);
    await call('get', `/releases/${draft}/revision`, 'stranger').expect(403);
    await call('get', `/releases/${live}/revision`).expect(404);
  });

  it('waits when a takedown came first', async () => {
    const draft = await start();
    await toReview(draft);
    await dataSource.query(`UPDATE releases SET takedown_requested_at = now() WHERE id = $1`, [live]);
    await approve(draft).expect(409);
    expect((await one(`SELECT status FROM releases WHERE id = $1`, [draft])).status).toBe('REVIEW');
    expect((await one(`SELECT title FROM releases WHERE id = $1`, [live])).title).toBe('Umuseke');
    await dataSource.query(`UPDATE releases SET takedown_requested_at = NULL WHERE id = $1`, [live]);
  });

  it('writes an approved change over the release and sends an update', async () => {
    const draft = await start();
    await approve(draft).expect(200);
    expect(await one(`SELECT title, upc, status FROM releases WHERE id = $1`, [live])).toEqual({
      title: 'Umuseke mushya', upc: '123456789012', status: 'LIVE',
    });
    // The same song, so splits and sales still belong to it.
    expect(await one(`SELECT id, title, isrc FROM tracks WHERE release_id = $1`, [live])).toEqual({
      id: song, title: 'Umuseke (Live)', isrc: 'RWCHG2600001',
    });
    expect((await one(`SELECT count(*)::int AS n FROM release_stores WHERE release_id = $1`, [live])).n).toBe(3);
    // Its songs stand where the release stands (LIFE-8).
    expect((await one(`SELECT status FROM tracks WHERE id = $1`, [song])).status).toBe('LIVE');
    const deliveries = await dataSource.query(`SELECT release_id, type FROM deliveries WHERE release_id = ANY($1::uuid[])`, [[live, draft]]);
    expect(deliveries.length).toBeGreaterThan(0);
    expect(deliveries.every(({ release_id }: { release_id: string }) => release_id === live)).toBe(true);
    const history = await call('get', `/releases/${live}/history`).expect(200);
    expect(history.body.data[0]).toMatchObject({ reasonCode: 'CHANGE_APPROVED', from: 'LIVE', to: 'LIVE' });
    expect((await call('get', `/releases/${live}`).expect(200)).body.data.openRevision).toBeNull();
    expect(await start()).not.toBe(draft);
  });

  it('leaves the audio of the release alone when a change is given up', async () => {
    const draft = await start();
    const copy = await songOf(draft);
    await call('delete', `/releases/${draft}`).expect(204);
    await dataSource.query(`UPDATE tracks SET deleted_at = now() - interval '31 days' WHERE id = $1`, [copy]);
    const remove = jest.spyOn(app.get(CloudinaryAudioUploaderService), 'removeAudio').mockResolvedValue(undefined as never);
    await app.get(DeletedAudioService).remove(copy as never);
    expect(remove).not.toHaveBeenCalled();
    expect((await one(`SELECT count(*)::int AS n FROM audio_files WHERE track_id = $1`, [copy])).n).toBe(0);
    expect((await one(`SELECT count(*)::int AS n FROM audio_files WHERE track_id = $1`, [song])).n).toBe(1);
  });
});
