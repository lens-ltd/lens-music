import { INestApplication } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { readdirSync } from 'fs';
import request from 'supertest';
import { tmpdir } from 'os';
import { DataSource } from 'typeorm';
import { AudioProbeService } from '../src/modules/tracks/audio-probe.service';
import { CloudinaryAudioUploaderService } from '../src/modules/uploads/cloudinary-audio-uploader.service';
import { PendingUploadsService } from '../src/modules/uploads/pending-uploads.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

const MB = 1024 * 1024;
const wavHead = Buffer.from('RIFF\x24\0\0\0WAVEfmt ', 'latin1');

describe('Upload limits (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artist: { id: string; token: string };
  let releaseId: string;
  let trackId: string;
  let stored: jest.SpyInstance;
  let removeAudio: jest.SpyInstance;

  const http = () => request(app.getHttpServer());
  const send = (path: string, content: Buffer, filename: string, contentType: string) =>
    http().post(path).set(bearer(artist.token)).attach('file', content, { filename, contentType });
  // Multer names its temporary files with 32 hex characters.
  const temporaryFiles = () => readdirSync(tmpdir()).filter((name) => /^[0-9a-f]{32}$/.test(name));
  const pending = async () =>
    (await dataSource.query(`SELECT "public_id" AS "id" FROM "pending_uploads"`)).map((row: { id: string }) => row.id);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    artist = await registerUser(app, 'upl-artist@example.com');
    releaseId = (await http().post('/api/releases').set(bearer(artist.token)).send({}).expect(201)).body.data.id;
    trackId = (
      await http().post('/api/tracks').set(bearer(artist.token)).send({ releaseId, title: 'Song' }).expect(201)
    ).body.data.id;
    stored = jest.spyOn(cloudinary.uploader, 'upload').mockResolvedValue({
      secure_url: 'https://res.cloudinary.com/test/video/upload/v1/tracks/x/audio/y.wav',
      public_id: 'tracks/x/audio/y',
      bytes: 24,
      resource_type: 'video',
    } as never);
    removeAudio = jest.spyOn(CloudinaryAudioUploaderService.prototype, 'removeAudio').mockResolvedValue(undefined);
    jest.spyOn(AudioProbeService.prototype, 'probe').mockResolvedValue(undefined);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  it('cuts off audio over 100 MB and leaves no temporary file', async () => {
    const before = temporaryFiles();
    const big = Buffer.concat([wavHead, Buffer.alloc(120 * MB)]);
    // The server may close the connection before the last byte is sent.
    const status = await send(`/api/tracks/${trackId}/audio`, big, 'a.wav', 'audio/wav').then(
      (res) => res.status,
      (error: NodeJS.ErrnoException) => error.code,
    );
    expect([413, 'EPIPE', 'ECONNRESET']).toContain(status);
    expect(stored).not.toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(temporaryFiles()).toEqual(before);
  });

  it('judges audio by its content, not its name', async () => {
    const before = temporaryFiles();
    await send(`/api/tracks/${trackId}/audio`, Buffer.from('<!doctype html><script>1</script>'), 'a.wav', 'audio/wav').expect(400);
    expect(stored).not.toHaveBeenCalled();
    await send(`/api/tracks/${trackId}/audio`, Buffer.concat([wavHead, Buffer.alloc(64)]), 'a.wav', 'text/html').expect(201);
    expect(stored).toHaveBeenCalledTimes(1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(temporaryFiles()).toEqual(before);
  });

  it.each([
    ['an SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['a renamed WebP', Buffer.from('RIFF\x24\0\0\0WEBPVP8 ', 'latin1')],
  ])('refuses %s as a cover', async (_name, content) => {
    await send(`/api/releases/${releaseId}/cover-art`, content, 'cover.png', 'image/png').expect(400);
  });

  it('refuses a cover over 20 MB', async () => {
    const status = await send(`/api/releases/${releaseId}/cover-art`, Buffer.alloc(21 * MB), 'cover.png', 'image/png').then(
      (res) => res.status,
      (error: NodeJS.ErrnoException) => error.code,
    );
    expect([413, 'EPIPE', 'ECONNRESET']).toContain(status);
  });

  it('signs an upload to one new place, for WAV and FLAC only', async () => {
    const sign = async (path: string) =>
      (await http().get(path).set(bearer(artist.token)).expect(200)).body.data as {
        signature: string;
        params: Record<string, string>;
      };
    const first = await sign(`/api/releases/${releaseId}/audio/sign`);
    const second = await sign(`/api/releases/${releaseId}/audio/sign`);
    const forTrack = await sign(`/api/tracks/${trackId}/audio/sign`);

    expect(first.params).toMatchObject({ allowed_formats: 'wav,flac', overwrite: 'false' });
    expect(first.params.public_id).toMatch(new RegExp(`^releases/${releaseId}/audio/[0-9a-f-]{36}$`));
    expect(second.params.public_id).not.toBe(first.params.public_id);
    expect(forTrack.params.public_id).toContain(`tracks/${trackId}/audio/`);
    // The signature covers every field the browser is told to send.
    expect(first.signature).toBe(cloudinary.utils.api_sign_request(first.params, 'test'));
    expect(await pending()).toEqual(expect.arrayContaining([first.params.public_id, second.params.public_id]));
  });

  it('removes an upload nobody registered within a day, and only that', async () => {
    const sign = async () =>
      (await http().get(`/api/releases/${releaseId}/audio/sign`).set(bearer(artist.token)).expect(200)).body.data.params
        .public_id as string;
    const [used, unused, recent] = [await sign(), await sign(), await sign()];
    const register = (bytes: number) =>
      http()
        .post(`/api/releases/${releaseId}/tracks/bulk`)
        .set(bearer(artist.token))
        .send({ files: [{ secureUrl: `https://res.cloudinary.com/test/video/upload/v1/${used}.wav`, publicId: used, bytes, originalFilename: 'a.wav' }] });
    await register(3 * 1024 * MB).expect(400);
    await register(1000).expect(201);
    expect(await pending()).not.toContain(used);

    await dataSource.query(`UPDATE "pending_uploads" SET "created_at" = now() - interval '25 hours' WHERE "public_id" = $1`, [unused]);
    // Registered, but its row survived a crash: the file is in use and must stay.
    await dataSource.query(`INSERT INTO "pending_uploads" VALUES ($1, now() - interval '25 hours')`, [used]);
    removeAudio.mockClear();
    await app.get(PendingUploadsService).removeUnused();
    expect(removeAudio.mock.calls).toEqual([[unused]]);
    expect(await pending()).toContain(recent);
    expect(await pending()).not.toContain(used);
  });
});
