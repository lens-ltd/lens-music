import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

describe('Track catalogue (e2e)', () => {
  let app: INestApplication;
  let token: string;
  const list = async (query = '', as = token) =>
    (await request(app.getHttpServer()).get(`/api/tracks/catalogue${query}`).set(bearer(as)).expect(200)).body.data;
  const titles = async (query = '') => (await list(query)).rows.map((row: { title: string }) => row.title);

  beforeAll(async () => {
    app = await createTestApp();
    const db = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(db);
    const add = async (userId: string, prefix: string) => {
      const [{ id: release }] = await db.query(
        `INSERT INTO "releases" ("workspace_id", "title") SELECT "workspace_id", $2 FROM "workspace_members" WHERE "user_id" = $1 RETURNING "id"`,
        [userId, `${prefix} album`],
      );
      const track = async (n: number, title: string, content?: object[], isrc?: string) => {
        const [{ id }] = await db.query(
          `INSERT INTO "tracks" ("release_id", "title", "track_number", "duration_ms", "isrc") VALUES ($1, $2, $3, 1000, $4) RETURNING "id"`,
          [release, title, n, isrc ?? null],
        );
        if (content) await db.query(`INSERT INTO "lyrics" ("track_id", "content") VALUES ($1, $2)`, [id, JSON.stringify(content)]);
      };
      await track(1, `${prefix} bare`, undefined, prefix === 'Mine' ? 'RWAAA2600001' : undefined);
      await track(2, `${prefix} 100%`, [{ text: 'La' }, { text: 'Li', time: 2 }]);
      await track(3, `${prefix} timed`, [{ text: 'La', time: 1 }, { text: '' }, { text: 'Li', time: 0 }]);
    };
    const me = await registerUser(app, 'catalogue@example.com');
    const other = await registerUser(app, 'catalogue-other@example.com');
    token = me.token;
    await add(me.id, 'Mine');
    await add(other.id, 'Theirs');
  });
  afterAll(() => app?.close());

  it('lists only the workspace’s tracks, with the state of their lyrics', async () => {
    const { rows, totalCount } = await list();
    expect(totalCount).toBe(3);
    expect(rows.map((row: { title: string; lyrics: { state: string } }) => [row.title, row.lyrics.state])).toEqual([
      ['Mine bare', 'NONE'], ['Mine 100%', 'PLAIN'], ['Mine timed', 'SYNCED'],
    ]);
    expect(rows[0]).toMatchObject({ release: { title: 'Mine album' }, hasAudio: false, lyrics: { id: null } });
  });

  it('filters and searches, and takes % as a letter', async () => {
    expect(await titles('?lyrics=PLAIN')).toEqual(['Mine 100%']);
    expect(await titles('?lyrics=NONE')).toEqual(['Mine bare']);
    expect(await titles('?searchKey=RW-AAA-26-00001')).toEqual(['Mine bare']);
    expect(await titles(`?searchKey=${encodeURIComponent('%')}`)).toEqual(['Mine 100%']);
    expect(await titles('?searchKey=theirs')).toEqual([]);
    expect(await titles('?searchKey=album')).toHaveLength(3);
  });
});
