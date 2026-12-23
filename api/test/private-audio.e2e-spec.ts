import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AudioProbeService } from '../src/modules/tracks/audio-probe.service';
import { CloudinaryAudioUploaderService } from '../src/modules/uploads/cloudinary-audio-uploader.service';
import { makeAudioPrivate } from '../src/modules/tracks/make-audio-private';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

const MINUTE = 60_000;
const AUDIO = Buffer.from('RIFF....WAVEfmt 0123456789');

describe('Private audio (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artist: { id: string; token: string };
  let stranger: { id: string; token: string };
  let reviewer: { id: string; token: string };
  let releaseId: string;
  let trackId: string;
  let audioFileId: string;
  let publicId: string;
  let storage: jest.SpyInstance;

  const http = () => request(app.getHttpServer());
  const linkPath = () => `/api/tracks/${trackId}/audio/${audioFileId}/url`;
  const openLink = async (token = artist.token): Promise<{ path: string; expiresAt: string }> =>
    (await http().get(linkPath()).set(bearer(token)).expect(200)).body.data;
  const listens = () =>
    dataSource.query(`SELECT "actor_id", "entity_id", "params" FROM "audit_logs" WHERE "action" = 'tracks.listen' ORDER BY "created_at"`);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    artist = await registerUser(app, 'prv-artist@example.com');
    stranger = await registerUser(app, 'prv-stranger@example.com');
    reviewer = await registerUser(app, 'prv-reviewer@example.com', ['REVIEWER']);
    jest.spyOn(CloudinaryAudioUploaderService.prototype, 'removeAudio').mockResolvedValue(undefined);
    jest.spyOn(AudioProbeService.prototype, 'probe').mockResolvedValue(undefined);
    // Storage: answers a range the way it does, and only for the links it is given.
    storage = jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
      const range = new Headers(init?.headers).get('range');
      if (!range) return new Response(new Uint8Array(AUDIO), { status: 200, headers: { 'content-length': String(AUDIO.length), 'content-type': 'audio/x-wav' } });
      const [from, to] = range.replace('bytes=', '').split('-').map(Number);
      return new Response(new Uint8Array(AUDIO.subarray(from, to + 1)), {
        status: 206,
        headers: { 'content-range': `bytes ${from}-${to}/${AUDIO.length}`, 'content-length': String(to - from + 1), 'content-type': 'audio/x-wav' },
      });
    });

    releaseId = (await http().post('/api/releases').set(bearer(artist.token)).send({}).expect(201)).body.data.id;
    const signed = (await http().get(`/api/releases/${releaseId}/audio/sign`).set(bearer(artist.token)).expect(200)).body.data;
    publicId = signed.params.public_id;
    const created = await http()
      .post(`/api/releases/${releaseId}/tracks/bulk`)
      .set(bearer(artist.token))
      .send({
        files: [{
          secureUrl: `https://res.cloudinary.com/test/video/authenticated/s--AbCd1234--/v17/${publicId}.wav`,
          publicId,
          bytes: AUDIO.length,
          originalFilename: 'a.wav',
        }],
      })
      .expect(201);
    trackId = created.body.data[0].id;
    audioFileId = created.body.data[0].audioFiles[0].id;
  });

  afterEach(() => jest.useRealTimers());
  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  it('moves files from before into private storage, and can be repeated', async () => {
    const old = async (name: string) =>
      (
        await dataSource.query(
          `INSERT INTO "audio_files" ("track_id", "file_type", "storage_path") VALUES ($1, 'WAV', $2) RETURNING "id"`,
          [trackId, `https://res.cloudinary.com/${name}`],
        )
      )[0].id as string;
    const [one, broken, foreign] = [await old('test/video/upload/v3/old/one.wav'), await old('test/video/upload/v3/old/broken.wav'), await old('other/video/upload/v3/a.wav')];
    const makePrivate = jest.fn(async (id: string) => {
      if (id === 'old/broken') throw new Error('Storage is busy');
      return { type: 'authenticated' as const, version: '9', publicId: id, format: 'wav' };
    });
    const pathOf = async (id: string) =>
      (await dataSource.query(`SELECT "storage_path" AS "path" FROM "audio_files" WHERE "id" = $1`, [id]))[0].path;
    try {
      await makeAudioPrivate(dataSource, { makePrivate }, { apply: false, cloudName: 'test' });
      expect(makePrivate).not.toHaveBeenCalled();

      const report = await makeAudioPrivate(dataSource, { makePrivate }, { apply: true, cloudName: 'test' });
      expect(report.failed).toEqual([{ audioFileId: broken, reason: 'Storage is busy' }]);
      expect(report.elsewhere).toContain(foreign);
      expect(await pathOf(one)).toBe('https://res.cloudinary.com/test/video/authenticated/v9/old/one.wav');
      expect(await pathOf(broken)).toContain('/upload/');

      makePrivate.mockClear();
      await makeAudioPrivate(dataSource, { makePrivate }, { apply: true, cloudName: 'test' });
      expect(makePrivate.mock.calls.flat()).not.toContain('old/one');
      expect(makePrivate.mock.calls.flat()).toContain('old/broken');
    } finally {
      await dataSource.query(`DELETE FROM "audio_files" WHERE "id" = ANY($1)`, [[one, broken, foreign]]);
    }
  });

  it('signs uploads into private storage', async () => {
    const { params } = (await http().get(`/api/tracks/${trackId}/audio/sign`).set(bearer(artist.token)).expect(200)).body.data;
    expect(params.type).toBe('authenticated');
  });

  it('never sends the place a file is stored', async () => {
    for (const path of [`/api/tracks/${trackId}`, `/api/releases/${releaseId}`, `/api/tracks?releaseId=${releaseId}`]) {
      const text = JSON.stringify((await http().get(path).set(bearer(artist.token)).expect(200)).body);
      expect(text).not.toMatch(/storagePath|cloudinaryPublicId|video\/(upload|authenticated)/);
    }
    // What is kept does not open the file by itself either.
    const [row] = await dataSource.query(`SELECT "storage_path" FROM "audio_files" WHERE "id" = $1`, [audioFileId]);
    expect(row.storage_path).toBe(`https://res.cloudinary.com/test/video/authenticated/v17/${publicId}.wav`);
  });

  it('plays through a link, whole or in part', async () => {
    const { path, expiresAt } = await openLink();
    const minutes = (new Date(expiresAt).getTime() - Date.now()) / MINUTE;
    expect(minutes).toBeGreaterThan(9);
    expect(minutes).toBeLessThanOrEqual(10);

    // No session: an audio player cannot send one.
    const whole = await http().get(`/api${path}`).buffer(true).expect(200);
    expect(whole.body).toEqual(AUDIO);
    expect(whole.headers).toMatchObject({
      'content-type': 'audio/wav',
      'accept-ranges': 'bytes',
      'cache-control': 'private, no-store',
      'cross-origin-resource-policy': 'cross-origin',
    });
    const part = await http().get(`/api${path}`).set('Range', 'bytes=4-7').buffer(true).expect(206);
    expect(part.body).toEqual(AUDIO.subarray(4, 8));
    expect(part.headers['content-range']).toBe(`bytes 4-7/${AUDIO.length}`);
    // Storage only opens for a signed address, which stays on the server.
    expect(String(storage.mock.calls.at(-1)?.[0])).toMatch(/\/video\/authenticated\/s--[\w-]+--\/v17\//);
  });

  it('refuses a link after 10 minutes, or one that was changed', async () => {
    const { path } = await openLink();
    const token = new URL(`http://x${path}`).searchParams.get('token') as string;
    const changed = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    await http().get('/api/audio').expect(403);
    await http().get(`/api/audio?token=${changed.slice(0, 5)}`).expect(403);
    await http().get(`/api/audio?token=${artist.token}`).expect(403);
    await http().get(`/api/audio?token=${token.replace(/^./, (c) => (c === 'a' ? 'b' : 'a'))}`).expect(403);
    // The link is not a session.
    await http().get('/api/auth/me').set(bearer(token)).expect(401);

    jest.useFakeTimers({ now: Date.now() + 10 * MINUTE + 1000, doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'queueMicrotask', 'performance', 'hrtime'] });
    storage.mockClear();
    await http().get(`/api${path}`).expect(403);
    expect(storage).not.toHaveBeenCalled();
  });

  it('gives no link to a stranger, nor for a file of another track', async () => {
    await http().get(linkPath()).expect(401);
    await http().get(linkPath()).set(bearer(stranger.token)).expect(403);
    const other = (await http().post('/api/tracks').set(bearer(artist.token)).send({ releaseId, title: 'Other' }).expect(201)).body.data.id;
    await http().get(`/api/tracks/${other}/audio/${audioFileId}/url`).set(bearer(artist.token)).expect(404);
  });

  it('writes down each link staff open, and none of the owner', async () => {
    const before = (await listens()).length;
    await openLink();
    expect(await listens()).toHaveLength(before);
    await openLink(reviewer.token);
    const rows = await listens();
    expect(rows).toHaveLength(before + 1);
    expect(rows.at(-1)).toMatchObject({ actor_id: reviewer.id, entity_id: trackId, params: { audioFileId } });
  });
});
