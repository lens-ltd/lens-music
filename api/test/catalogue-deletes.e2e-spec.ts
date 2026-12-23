import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { CloudinaryAudioUploaderService } from '../src/modules/uploads/cloudinary-audio-uploader.service';
import { DeletedAudioService } from '../src/modules/tracks/deleted-audio.service';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/** Deleting a contributor, a label or a track never changes a release that is out of the artist's hands. */
describe('Catalogue deletes (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let owner: { id: string; token: string };
  let other: { id: string; token: string };
  let removeAudio: jest.SpyInstance;

  const http = () => request(app.getHttpServer());
  const one = async (sql: string, ...values: unknown[]) => (await dataSource.query(sql, values))[0];

  const contributor = async (who = owner, name = 'Artist') =>
    (
      await http()
        .post('/api/contributors')
        .set(bearer(who.token))
        .send({ name, displayName: name, email: 'a@artist.test', phoneNumber: '+250788123456', country: 'RW', type: 'INDIVIDUAL' })
        .expect(201)
    ).body.data.id as string;
  const label = async (name = 'Label') =>
    (await http().post('/api/labels').set(bearer(owner.token)).send({ name, email: 'l@l.test', country: 'RW' }).expect(201))
      .body.data.id as string;
  const release = async (who = owner, body: object = {}) =>
    (await http().post('/api/releases').set(bearer(who.token)).send(body).expect(201)).body.data.id as string;
  const track = async (releaseId: string, title: string) =>
    (await http().post('/api/tracks').set(bearer(owner.token)).send({ releaseId, title }).expect(201)).body.data.id as string;
  const setStatus = (id: string, status: string) =>
    dataSource.query(`UPDATE "releases" SET "status" = $2 WHERE "id" = $1`, [id, status]);
  const remove = (path: string, who = owner) => http().delete(`/api/${path}`).set(bearer(who.token));
  const listed = async (path: string) =>
    (await http().get(`/api/${path}`).query({ size: 100 }).set(bearer(owner.token)).expect(200)).body.data.rows.map(
      (row: { id: string }) => row.id,
    );

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    owner = await registerUser(app, 'del-owner@example.com');
    other = await registerUser(app, 'del-other@example.com');
    removeAudio = jest.spyOn(CloudinaryAudioUploaderService.prototype, 'removeAudio').mockResolvedValue(undefined);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  it("refuses a contributor credited on another workspace's live release", async () => {
    const artist = await contributor();
    await dataSource.query(`UPDATE "contributors" SET "verification_status" = 'VERIFIED' WHERE "id" = $1`, [artist]);
    const theirs = await release(other, { title: 'Their secret title', mainArtistId: artist });
    await setStatus(theirs, 'LIVE');

    const refused = await remove(`contributors/${artist}`).expect(409);
    expect(refused.body.message).toContain('1 release');
    expect(JSON.stringify(refused.body)).not.toContain('Their secret title');
    expect(await one(`SELECT 1 FROM "release_contributors" WHERE "release_id" = $1`, theirs)).toBeDefined();

    // Still another workspace's release when it is only a draft.
    await setStatus(theirs, 'DRAFT');
    await remove(`contributors/${artist}`).expect(409);
  });

  it('refuses a contributor or label on a release that has been submitted', async () => {
    const [artist, writer, controller, imprint] = [
      await contributor(), await contributor(), await contributor(), await label(),
    ];
    const mine = await release(owner, { mainArtistId: artist });
    const song = await track(mine, 'Song');
    await dataSource.query(
      `INSERT INTO "track_contributors" ("track_id", "contributor_id", "role") VALUES ($1, $2, 'COMPOSER')`, [song, writer]);
    await dataSource.query(
      `INSERT INTO "track_rights_controllers" ("track_id", "contributor_id", "controller_name", "right_type")
       VALUES ($1, $2, 'C', (enum_range(NULL::"track_rights_controllers_right_type_enum"))[1])`, [song, controller]);
    await http().post(`/api/releases/${mine}/labels`).set(bearer(owner.token)).send({ labelId: imprint }).expect(201);
    await setStatus(mine, 'APPROVED');

    for (const id of [artist, writer, controller]) await remove(`contributors/${id}`).expect(409);
    await remove(`labels/${imprint}`).expect(409);
    expect(await one(`SELECT COUNT(*)::int AS "n" FROM "release_labels" WHERE "release_id" = $1`, mine)).toEqual({ n: 1 });
  });

  it('deletes one used only on its own drafts, and takes it off them', async () => {
    const [artist, imprint] = [await contributor(), await label()];
    const draft = await release(owner, { mainArtistId: artist });
    await track(draft, 'Song');
    await http().post(`/api/releases/${draft}/labels`).set(bearer(owner.token)).send({ labelId: imprint }).expect(201);
    await setStatus(draft, 'VALIDATED');

    await remove(`contributors/${artist}`).expect(204);
    await remove(`labels/${imprint}`).expect(204);

    expect(await listed('contributors')).not.toContain(artist);
    expect(await listed('labels')).not.toContain(imprint);
    await http().get(`/api/contributors/${artist}`).set(bearer(owner.token)).expect(404);
    const after = await http().get(`/api/releases/${draft}`).set(bearer(owner.token)).expect(200);
    expect(after.body.data.status).toBe('DRAFT');
    expect(JSON.stringify(after.body)).not.toContain(artist);
    expect(JSON.stringify(after.body)).not.toContain(imprint);
    // The records are kept, marked as deleted.
    expect((await one(`SELECT "deleted_at" FROM "contributors" WHERE "id" = $1`, artist)).deleted_at).not.toBeNull();
    // And cannot be named on a release again.
    await http().post('/api/releases').set(bearer(owner.token)).send({ mainArtistId: artist }).expect(404);
    // The same answer as for one that never existed.
    await remove(`contributors/${randomUUID()}`).expect(403);
    await remove(`contributors/${artist}`).expect(403);
  });

  it('does not let the database drop a credit with its contributor', async () => {
    const artist = await contributor();
    await release(owner, { mainArtistId: artist });
    await expect(dataSource.query(`DELETE FROM "contributors" WHERE "id" = $1`, [artist])).rejects.toThrow(/foreign key/);
  });

  it('keeps the audio of a deleted track for 30 days', async () => {
    const draft = await release();
    const [first, second, third] = [await track(draft, 'One'), await track(draft, 'Two'), await track(draft, 'Three')];
    // Rows written later sit later in the table; renumbering must not depend on that.
    await http().patch(`/api/tracks/${second}`).set(bearer(owner.token)).send({ title: 'Two again', isrc: 'RWA012600001' }).expect(200);
    await dataSource.query(
      `INSERT INTO "audio_files" ("track_id", "file_type", "storage_path", "cloudinary_public_id")
       VALUES ($1, 'ORIGINAL', 'https://res.cloudinary.com/test/a.wav', 'releases/x/audio/a')`, [first]);

    await remove(`tracks/${first}`).expect(200);
    expect(removeAudio).not.toHaveBeenCalled();
    const numbers = await dataSource.query(
      `SELECT "id", "track_number" AS "n" FROM "tracks" WHERE "release_id" = $1 AND "deleted_at" IS NULL ORDER BY 2`, [draft]);
    expect(numbers).toEqual([{ id: second, n: 1 }, { id: third, n: 2 }]);
    await http().get(`/api/tracks/${first}`).set(bearer(owner.token)).expect(404);

    // A deleted track gives up its ISRC, so the same recording can be added again.
    await remove(`tracks/${second}`).expect(200);
    const again = await track(draft, 'Two once more');
    await http().patch(`/api/tracks/${again}`).set(bearer(owner.token)).send({ isrc: 'RWA012600001' }).expect(200);

    const cleaner = app.get(DeletedAudioService);
    const age = (value: string) =>
      dataSource.query(`UPDATE "tracks" SET "deleted_at" = ${value}, "track_number" = 99 WHERE "id" = $1`, [first]);
    await age(`now() - interval '29 days'`);
    await cleaner.remove(first as never);
    expect(removeAudio).not.toHaveBeenCalled();
    await age('NULL'); // restored
    await cleaner.remove(first as never);
    expect(removeAudio).not.toHaveBeenCalled();
    await age(`now() - interval '30 days'`);
    await cleaner.remove(first as never);
    expect(removeAudio).toHaveBeenCalledWith('releases/x/audio/a');
    expect(await one(`SELECT 1 FROM "audio_files" WHERE "track_id" = $1`, first)).toBeUndefined();
  });
});
