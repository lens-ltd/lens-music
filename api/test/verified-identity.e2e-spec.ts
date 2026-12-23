import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { ReleaseService } from '../src/modules/releases/releases.service';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/** A verification is about one identity: change who the contributor is, and it has to be checked again. */
describe('Verified identity (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artist: { id: string; token: string };
  let verifier: { id: string; token: string };
  let root: { id: string; token: string };

  const http = () => request(app.getHttpServer());
  const edit = (id: string, body: object, token = artist.token) =>
    http().patch(`/api/contributors/${id}`).set(bearer(token)).send(body);
  const status = async (id: string) =>
    (await dataSource.query(`SELECT "verification_status" AS "s" FROM "contributors" WHERE "id" = $1`, [id]))[0].s;

  const approve = async (requestId: string) =>
    http()
      .post(`/api/verification-requests/${requestId}/decision`)
      .set(bearer(verifier.token))
      .send({ decision: 'APPROVED', reasonCode: 'KNOWN_TO_LENS' })
      .expect((res) => expect([200, 201]).toContain(res.status));

  const verified = async (): Promise<string> => {
    const created = await http()
      .post('/api/contributors')
      .set(bearer(artist.token))
      .send({ name: 'Ada Stone', displayName: 'Ada', type: 'INDIVIDUAL', country: 'RW' })
      .expect(201);
    const id = created.body.data.id;
    const asked = await http()
      .post(`/api/contributors/${id}/request-verification`)
      .set(bearer(artist.token))
      .send({ note: 'Official.' })
      .expect(201);
    await approve(asked.body.data.id);
    expect(await status(id)).toBe('VERIFIED');
    return id;
  };

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    artist = await registerUser(app, 'idn-artist@example.com');
    verifier = await registerUser(app, 'idn-verifier@example.com', ['VERIFIER']);
    root = await registerUser(app, 'idn-root@example.com', ['SUPER_ADMIN']);
  });

  afterAll(async () => {
    await app?.close();
  });

  it.each([
    ['name', 'Famous Star'],
    ['displayName', 'Famous Star'],
    ['type', 'GROUP'],
    ['isni', '0000000121032683'],
    ['ipi', '00014107338'],
    ['ipn', '12345678'],
  ])('asks for a new check when %s changes', async (field, value) => {
    const id = await verified();
    const saved = await edit(id, { [field]: value }).expect(200);
    expect(saved.body.data.verificationStatus).toBe('NOT_VERIFIED');
    expect(await status(id)).toBe('NOT_VERIFIED');

    const [closed] = await dataSource.query(
      `SELECT "status", "reason_code", "reviewed_by_id" FROM "contributor_verification_requests" WHERE "contributor_id" = $1`,
      [id],
    );
    expect(closed).toEqual({ status: 'CLOSED', reason_code: 'IDENTITY_CHANGED', reviewed_by_id: artist.id });

    const [entry] = (
      await http().get(`/api/audit-logs?entityId=${id}&size=1`).set(bearer(root.token)).expect(200)
    ).body.data.rows;
    expect(entry.changes.before).toMatchObject({ verificationStatus: 'VERIFIED' });
    expect(entry.changes.after).toMatchObject({ verificationStatus: 'NOT_VERIFIED', [field]: value });
  });

  it('keeps the verification when nothing that was checked changes', async () => {
    const id = await verified();
    await edit(id, { name: ' Ada Stone ', displayName: 'Ada', type: 'INDIVIDUAL', isni: '', ipi: '', country: 'KE', email: 'ada@example.com' }).expect(200);
    expect(await status(id)).toBe('VERIFIED');
  });

  it('lets a verifier correct the identity', async () => {
    const id = await verified();
    const editor = await registerUser(app, 'idn-editor@example.com', ['SUPER_ADMIN']);
    await edit(id, { displayName: 'Ada S.' }, editor.token).expect(200);
    expect(await status(id)).toBe('VERIFIED');
  });

  it('holds back approval until the new identity is checked, and can be asked for at once', async () => {
    const id = await verified();
    const created = await http().post('/api/releases').set(bearer(artist.token)).send({ mainArtistId: id }).expect(201);
    const releases = app.get(ReleaseService);
    expect(await releases.unverifiedPrimaryArtists(created.body.data.id)).toEqual([]);
    await edit(id, { displayName: 'Famous Star' }).expect(200);
    expect(await releases.unverifiedPrimaryArtists(created.body.data.id)).toMatchObject([{ id, name: 'Famous Star' }]);
    const again = await http()
      .post(`/api/contributors/${id}/request-verification`)
      .set(bearer(artist.token))
      .send({ note: 'New stage name.' })
      .expect(201);
    await approve(again.body.data.id);
    expect(await releases.unverifiedPrimaryArtists(created.body.data.id)).toEqual([]);
  });
});
