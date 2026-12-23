import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

describe('Lyrics input (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const http = () => request(app.getHttpServer());

  interface Side { token: string; id: string; trackId: string; lyricsId: string }
  let mine: Side;
  let theirs: Side;

  const setUp = async (email: string): Promise<Side> => {
    const user = await registerUser(app, email);
    const auth = bearer(user.token);
    const release = await http().post('/api/releases').set(auth).send({}).expect(201);
    const track = await http().post('/api/tracks').set(auth).send({ title: email, releaseId: release.body.data.id }).expect(201);
    const lyrics = await http()
      .post('/api/lyrics')
      .set(auth)
      .send({ trackId: track.body.data.id, language: 'en', content: [{ text: email }] })
      .expect(201);
    return { ...user, trackId: track.body.data.id, lyricsId: lyrics.body.data.id };
  };
  const row = async (id: string) =>
    (await dataSource.query(`SELECT "id", "track_id", "content", "created_by_id" FROM "lyrics" WHERE "id" = $1`, [id]))[0];

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    mine = await setUp('lyrics-mine@example.com');
    theirs = await setUp('lyrics-theirs@example.com');
  });
  afterAll(async () => {
    await app?.close();
  });

  it('changes only the row in the address, whatever the body names', async () => {
    const before = await row(theirs.lyricsId);
    await http()
      .patch(`/api/lyrics/${mine.lyricsId}`)
      .set(bearer(mine.token))
      .send({ id: theirs.lyricsId, trackId: theirs.trackId, createdById: theirs.id, content: [{ text: 'changed' }] })
      .expect(200);
    expect(await row(theirs.lyricsId)).toEqual(before);
    expect(await row(mine.lyricsId)).toMatchObject({
      track_id: mine.trackId,
      created_by_id: mine.id,
      content: [{ text: 'changed' }],
    });
  });

  it('creates a new row even when the body carries an id', async () => {
    const before = await row(theirs.lyricsId);
    const created = await http()
      .post('/api/lyrics')
      .set(bearer(mine.token))
      .send({ id: theirs.lyricsId, trackId: mine.trackId, language: 'fr', content: [{ text: 'new' }] })
      .expect(201);
    expect(created.body.data.id).not.toBe(theirs.lyricsId);
    expect(await row(theirs.lyricsId)).toEqual(before);
  });

  it('refuses to write to a track of another workspace', async () => {
    const body = { trackId: theirs.trackId, language: 'fr', content: [{ text: 'x' }] };
    await http().post('/api/lyrics').set(bearer(mine.token)).send(body).expect(403);
    await http().patch(`/api/lyrics/${theirs.lyricsId}`).set(bearer(mine.token)).send({ content: [{ text: 'x' }] }).expect(403);
  });

  it.each([
    ['a track that is not an id', { trackId: 'nope' }],
    ['text instead of lines', { content: 'la la la' }],
    ['a line without text', { content: [{ time: 1 }] }],
    ['a negative time', { content: [{ time: -1, text: 'x' }] }],
    ['a line that is too long', { content: [{ text: 'x'.repeat(501) }] }],
    ['too many lines', { content: Array.from({ length: 501 }, () => ({ text: 'x' })) }],
  ])('refuses %s', async (_name, change) => {
    await http()
      .post('/api/lyrics')
      .set(bearer(mine.token))
      .send({ trackId: mine.trackId, language: 'en', content: [{ text: 'x' }], ...change })
      .expect(400);
  });
});
