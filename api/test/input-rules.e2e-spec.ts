import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { WebLinks1798029000000 } from '../src/migrations/1798029000000-WebLinks';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import logger from '../src/utils/logger';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

describe('Input rules (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artist: { id: string; token: string };
  let admin: { id: string; token: string };
  let contributorId: string;

  const http = () => request(app.getHttpServer());
  const patchContributor = (body: object) =>
    http().patch(`/api/contributors/${contributorId}`).set(bearer(artist.token)).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    artist = await registerUser(app, 'input-artist@example.com');
    admin = await registerUser(app, 'input-admin@example.com', ['SUPER_ADMIN']);
    const created = await http()
      .post('/api/contributors')
      .set(bearer(artist.token))
      .send({ displayName: 'Linked', type: 'INDIVIDUAL' })
      .expect(201);
    contributorId = created.body.data.id;
  });
  afterAll(async () => {
    await app?.close();
  });

  it.each([
    'releases/x', 'tracks/x', 'lyrics/x', 'labels/x', 'contributors/x', 'stores/x', 'releases/x/deals', 'releases/x/labels',
    'releases/x/related-releases', 'releases/x/territory-details', 'tracks/x/rights-controllers', 'users/x', 'roles/x',
    `tracks/${randomUUID()}/audio/x/url`, 'tracks?releaseId=x', 'lyrics?trackId=x', 'release-contributors?releaseId=x',
    'track-contributors?trackId=x', 'release-navigation-flows?releaseId=x', 'contributor-memberships?parentContributorId=x',
    'genres?parentId=x', 'releases?artistId=x',
  ])('answers 400 to a malformed id: %s', async (path) => {
    const { status, text } = await http().get(`/api/${path}`).set(bearer(admin.token));
    expect({ status, isDatabaseText: text.includes('invalid input syntax') }).toEqual({ status: 400, isDatabaseText: false });
  });

  it.each([
    'releases', 'releases/review/queue', 'tracks', 'lyrics', 'labels', 'contributors', 'contributor-memberships', 'users', 'roles',
    'auth/invitations', 'audit-logs', 'deliveries', 'verification-requests',
  ])('gives at most 100 rows of a list: %s', async (path) => {
    const ask = (query: string) => http().get(`/api/${path}?${query}`).set(bearer(admin.token));
    await ask('size=1000000').expect(400);
    await ask('size=0').expect(400);
    await ask('page=-1').expect(400);
    await ask('size=x').expect(400);
    const { body } = await ask('size=100&page=0').expect(200);
    expect(body.data.rows.length).toBeLessThanOrEqual(100);
    await ask('').expect(200);
  });

  it('finds an account by name or email', async () => {
    const { body } = await http().get('/api/users?searchKey=INPUT-ART').set(bearer(admin.token)).expect(200);
    expect(body.data.rows.map((user: { email: string }) => user.email)).toEqual(['input-artist@example.com']);
    const all = await http().get('/api/users?searchKey=%25').set(bearer(admin.token)).expect(200);
    expect(all.body.data.rows).toEqual([]);
  });

  it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'ftp://example.com/a', `https://example.com/${'a'.repeat(2050)}`, 'not a link', 'spotify:javascript:x'])(
    'refuses a profile link that is not a web address: %s',
    async (url) => {
      await patchContributor({ profileLinks: [{ type: 'SPOTIFY', url }] }).expect(400);
    },
  );

  it('takes a web address, or an id at the store', async () => {
    const profileLinks = [
      { type: 'SPOTIFY', url: 'https://open.spotify.com/artist/1?si=a-b_c' },
      { type: 'DEEZER', url: '4738512' },
      { type: 'TIDAL', url: '3WrFJ7ztbogyGnTHbHJFl2' },
      { type: 'INSTAGRAM', url: '@first.last' },
    ];
    const { body } = await patchContributor({ profileLinks }).expect(200);
    expect(body.data.profileLinks).toEqual(profileLinks);
  });

  it('answers 400, not 500, to text longer than its column', async () => {
    await patchContributor({ displayName: 'a'.repeat(256) }).expect(400);
    await patchContributor({ ipi: '1'.repeat(51) }).expect(400);
    await http().post('/api/labels').set(bearer(artist.token)).send({ name: 'a'.repeat(256) }).expect(400);
  });

  it('ignores a field it does not know and says so in the log, without its value', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    try {
      const { body } = await patchContributor({ country: 'RW', workspaceId: 'secret-value', profileLinks: [{ type: 'SPOTIFY', url: 'https://a.example/', extra: 1 }] }).expect(200);
      expect(body.data.profileLinks).toEqual([{ type: 'SPOTIFY', url: 'https://a.example/' }]);
      const entry = warn.mock.calls.find(([, message]) => String(message).includes('Unknown fields'));
      expect(entry?.[0]).toEqual({ body: 'UpdateContributorDto', fields: ['workspaceId', 'profileLinks.0.extra'] });
      expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-value');
    } finally {
      warn.mockRestore();
    }
  });

  it('refuses a field it does not know once that is turned on', async () => {
    process.env.REFUSE_UNKNOWN_FIELDS = 'true';
    try {
      await patchContributor({ country: 'RW', surprise: 1 }).expect(400);
      await patchContributor({ country: 'RW' }).expect(200);
    } finally {
      delete process.env.REFUSE_UNKNOWN_FIELDS;
    }
  });

  it('completes or removes stored links that are not web addresses', async () => {
    const stored = [
      { type: 'SPOTIFY', url: 'https://ok.example/a' },
      { type: 'INSTAGRAM', url: 'instagram.com/linked' },
      { type: 'TIKTOK', url: 'javascript:alert(1)' },
      { type: 'YOUTUBE', url: '@first.last' },
      { type: 'DEEZER', url: ' 4738512' },
      { type: 'SOUNDCLOUD', url: 'first.last' },
    ];
    const [{ id }] = await dataSource.query(
      `INSERT INTO "contributor_verification_requests" ("contributor_id", "links", "status") VALUES ($1, $2, 'REJECTED') RETURNING "id"`,
      [contributorId, JSON.stringify(['https://ok.example/b', 'javascript:alert(1)', 'www.ok.example'])],
    );
    await dataSource.query(`UPDATE "contributors" SET "profile_links" = $1 WHERE "id" = $2`, [JSON.stringify(stored), contributorId]);

    const runner = dataSource.createQueryRunner();
    await new WebLinks1798029000000().up(runner);
    await runner.release();

    const [contributor] = await dataSource.query(`SELECT "profile_links" FROM "contributors" WHERE "id" = $1`, [contributorId]);
    expect(contributor.profile_links).toEqual([
      { type: 'SPOTIFY', url: 'https://ok.example/a' },
      { type: 'INSTAGRAM', url: 'https://instagram.com/linked' },
      { type: 'YOUTUBE', url: '@first.last' },
      { type: 'DEEZER', url: '4738512' },
      { type: 'SOUNDCLOUD', url: 'first.last' },
    ]);
    const [evidence] = await dataSource.query(`SELECT "links" FROM "contributor_verification_requests" WHERE "id" = $1`, [id]);
    expect(evidence.links).toEqual(['https://ok.example/b', 'https://www.ok.example']);
  });
});
