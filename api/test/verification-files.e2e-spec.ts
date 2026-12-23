import { INestApplication } from '@nestjs/common';
import { readdirSync } from 'fs';
import { tmpdir } from 'os';
import { Readable } from 'stream';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { OldVerificationFilesService } from '../src/modules/contributors/old-verification-files.service';
import { PrivateFilesService } from '../src/modules/uploads/private-files.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj\n');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('rest')]);

describe('Verification files (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artist: { id: string; token: string };
  let stranger: { id: string; token: string };
  let verifier: { id: string; token: string };
  /** Stands in for private storage. */
  const storage = new Map<string, Buffer>();

  const http = () => request(app.getHttpServer());
  const newContributor = async (displayName: string): Promise<string> =>
    (await http().post('/api/contributors').set(bearer(artist.token)).send({ displayName, name: displayName }).expect(201)).body.data.id;
  const ask = (contributorId: string, files: Array<[Buffer, string]>, fields: Record<string, string> = {}) => {
    const sent = http().post(`/api/contributors/${contributorId}/request-verification`).set(bearer(artist.token));
    for (const [name, value] of Object.entries(fields)) sent.field(name, value);
    for (const [content, filename] of files) sent.attach('files', content, { filename, contentType: 'application/pdf' });
    return sent;
  };
  const open = (requestId: string, fileId: string, token: string) =>
    http().get(`/api/verification-requests/${requestId}/files/${fileId}`).set(bearer(token));
  const temporaryFiles = () => readdirSync(tmpdir()).filter((name) => /^[0-9a-f]{32}$/.test(name)).length;

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    artist = await registerUser(app, 'vf-artist@example.com');
    stranger = await registerUser(app, 'vf-stranger@example.com');
    verifier = await registerUser(app, 'vf-verifier@example.com', ['VERIFIER']);
    const files = app.get(PrivateFilesService);
    jest.spyOn(files, 'save').mockImplementation(async (key, path) => {
      storage.set(key, (await import('fs')).readFileSync(path));
    });
    jest.spyOn(files, 'open').mockImplementation(async (key) => {
      const content = storage.get(key);
      return content ? { stream: Readable.from([content]), sizeBytes: content.length } : null;
    });
    jest.spyOn(files, 'remove').mockImplementation(async (key) => {
      storage.delete(key);
    });
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  it('refuses what is not a PDF, JPEG or PNG inside, and keeps nothing of it', async () => {
    const contributorId = await newContributor('File Types');
    const before = temporaryFiles();
    await ask(contributorId, [[PDF, 'fine.pdf'], [Buffer.from('<html><script>alert(1)</script>'), 'passport.pdf']]).expect(400);
    await ask(contributorId, [[PDF, '1.pdf'], [PDF, '2.pdf'], [PDF, '3.pdf'], [PDF, '4.pdf']]).expect(400);
    await ask(contributorId, [[Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]), 'big.pdf']]).expect(413);
    expect(storage.size).toBe(0);
    expect(temporaryFiles()).toBe(before);
    const [{ count }] = await dataSource.query(
      `SELECT COUNT(*)::int AS "count" FROM "contributor_verification_requests" WHERE "contributor_id" = $1`,
      [contributorId],
    );
    expect(count).toBe(0);
  });

  it('keeps nothing when the request itself is refused', async () => {
    const contributorId = await newContributor('Asked Twice');
    await ask(contributorId, [], { note: 'First' }).expect(201);
    await ask(contributorId, [[PDF, 'late.pdf']]).expect(409);
    expect(storage.size).toBe(0);
  });

  describe('a request with files', () => {
    let contributorId: string;
    let requestId: string;
    let fileId: string;

    it('takes them as evidence, along with links', async () => {
      contributorId = await newContributor('With Papers');
      const asked = await ask(contributorId, [[PDF, 'Carte d’identité.pdf'], [PNG, '../../profile.html']], {
        'links[]': 'https://open.spotify.com/artist/abc',
      }).expect(201);
      requestId = asked.body.data.id;
      expect(asked.body.data.links).toEqual(['https://open.spotify.com/artist/abc']);
      // Named after what they are, not after what was claimed.
      expect(asked.body.data.files).toEqual([
        { id: expect.any(String), name: 'Carte d’identité.pdf', type: 'application/pdf', sizeBytes: PDF.length },
        { id: expect.any(String), name: 'profile.png', type: 'image/png', sizeBytes: PNG.length },
      ]);
      fileId = asked.body.data.files[0].id;
      expect([...storage.keys()].every((key) => key.startsWith('verification/'))).toBe(true);
      expect(JSON.stringify(asked.body)).not.toContain('verification/');
    });

    it('opens for the requester and for verifiers, as a download, and nobody else', async () => {
      for (const { token } of [artist, verifier]) {
        const opened = await open(requestId, fileId, token).expect(200);
        expect(opened.headers['content-disposition']).toMatch(/^attachment;/);
        expect(opened.headers['content-type']).toBe('application/pdf');
        expect(opened.headers['x-content-type-options']).toBe('nosniff');
        expect(opened.headers['cache-control']).toBe('private, no-store');
        expect(opened.body.toString()).toBe(PDF.toString());
      }
      await open(requestId, fileId, stranger.token).expect(403);
      await http().get(`/api/verification-requests/${requestId}/files/${fileId}`).expect(401);
      // A file is only found under its own request.
      await open(fileId, fileId, verifier.token).expect(404);
    });

    it('stays closed to a manager from another workspace, who does not see its name either', async () => {
      await dataSource.query(`INSERT INTO "contributor_managers" ("contributor_id", "user_id") VALUES ($1, $2)`, [contributorId, stranger.id]);
      await open(requestId, fileId, stranger.token).expect(403);
      const history = await http().get(`/api/contributors/${contributorId}/verification-requests`).set(bearer(stranger.token)).expect(200);
      expect(history.body.data[0].files).toEqual([]);
      const own = await http().get(`/api/contributors/${contributorId}/verification-requests`).set(bearer(artist.token)).expect(200);
      expect(own.body.data[0].files).toHaveLength(2);
      const detail = await http().get(`/api/verification-requests/${requestId}`).set(bearer(verifier.token)).expect(200);
      expect(detail.body.data.files).toHaveLength(2);
    });

    it('writes down every time one is opened', async () => {
      const entries = await dataSource.query(
        `SELECT "actor_id", "params" FROM "audit_logs" WHERE "action" = 'verification.openFile' AND "entity_id" = $1 ORDER BY "created_at"`,
        [requestId],
      );
      expect(entries).toEqual([
        { actor_id: artist.id, params: { fileId } },
        { actor_id: verifier.id, params: { fileId } },
      ]);
    });

    it('is deleted 90 days after the decision, not before', async () => {
      const old = app.get(OldVerificationFilesService);
      await old.removeOld();
      expect(storage.size).toBe(2);
      await http()
        .post(`/api/verification-requests/${requestId}/decision`)
        .set(bearer(verifier.token))
        .send({ decision: 'APPROVED', reasonCode: 'PROFILES_MATCH' })
        .expect(200);
      const decidedAgo = (days: number) =>
        dataSource.query(`UPDATE "contributor_verification_requests" SET "reviewed_at" = now() - make_interval(days => $2) WHERE "id" = $1`, [requestId, days]);
      await decidedAgo(89);
      await old.removeOld();
      expect(storage.size).toBe(2);
      await decidedAgo(91);
      await old.removeOld();
      expect(storage.size).toBe(0);
      await open(requestId, fileId, verifier.token).expect(404);
    });
  });
});
