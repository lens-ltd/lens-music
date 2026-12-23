import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { EmailService } from '../src/modules/email/email.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser, TEST_PASSWORD } from './utils/users';

describe('Workspaces (RBAC-9, ACCT-1, ACCT-5)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  type Person = { id: string; token: string; personal: string };
  let owner: Person;
  let other: Person;
  let staff: Person;
  let labelWorkspace: string;

  const http = () => request(app.getHttpServer());
  const as = (person: Person, workspaceId?: string) => ({
    ...bearer(person.token),
    ...(workspaceId ? { 'X-Workspace-Id': workspaceId } : {}),
  });
  const person = async (email: string, roles?: string[], confirmEmail = true): Promise<Person> => {
    const user = await registerUser(app, email, roles, { confirmEmail });
    const me = await http().get('/api/auth/me').set(bearer(user.token)).expect(200);
    const personal = me.body.data.workspaces.find((w: { isPersonal: boolean }) => w.isPersonal);
    return { ...user, personal: personal.id };
  };
  const newContributor = async (who: Person, name: string, workspaceId?: string): Promise<string> => {
    const res = await http()
      .post('/api/contributors')
      .set(as(who, workspaceId))
      .send({ name, displayName: name, email: 'secret@artist.test', phoneNumber: '+250788123456', country: 'RW', type: 'INDIVIDUAL' })
      .expect(201);
    return res.body.data.id;
  };
  const verify = (id: string) =>
    dataSource.query(`UPDATE "contributors" SET "verification_status" = 'VERIFIED' WHERE "id" = $1`, [id]);
  const newRelease = async (who: Person, workspaceId?: string, body: object = {}): Promise<string> => {
    const res = await http().post('/api/releases').set(as(who, workspaceId)).send(body).expect(201);
    return res.body.data.id;
  };
  const ids = (res: { body: { data: { rows: Array<{ id: string }> } } }) =>
    res.body.data.rows.map((row) => row.id);

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    owner = await person('ws-owner@example.com');
    other = await person('ws-other@example.com');
    staff = await person('ws-staff@example.com', ['OPERATIONS']);
    const created = await http()
      .post('/api/workspaces')
      .set(as(owner))
      .send({ name: 'Kigali Records', type: 'LABEL' })
      .expect(201);
    labelWorkspace = created.body.data.id;
  });
  afterAll(async () => {
    await app?.close();
  });

  it('gives every account one workspace of its own', async () => {
    const rows = await dataSource.query(
      `SELECT COUNT(*)::int AS n FROM "workspaces" WHERE "personal_user_id" = $1`,
      [other.id],
    );
    expect(rows[0].n).toBe(1);
  });

  describe('isolation', () => {
    let release: string;
    let label: string;
    let contributor: string;

    beforeAll(async () => {
      release = await newRelease(owner);
      contributor = await newContributor(owner, 'Private Person');
      const res = await http().post('/api/labels').set(as(owner)).send({ name: 'Owner Label', email: 'l@l.test', country: 'RW' }).expect(201);
      label = res.body.data.id;
    });

    it('hides releases, tracks, labels and contributors of another workspace', async () => {
      await http().get(`/api/releases/${release}`).set(as(other)).expect(403);
      await http().patch(`/api/releases/${release}`).set(as(other)).send({ title: 'x' }).expect(403);
      await http().delete(`/api/releases/${release}`).set(as(other)).expect(403);
      await http().get(`/api/tracks?releaseId=${release}`).set(as(other)).expect(403);
      await http().get(`/api/labels/${label}`).set(as(other)).expect(404);
      await http().patch(`/api/labels/${label}`).set(as(other)).send({ name: 'x' }).expect(403);
      await http().get(`/api/contributors/${contributor}`).set(as(other)).expect(404);
      await http().patch(`/api/contributors/${contributor}`).set(as(other)).send({ displayName: 'x' }).expect(403);
      for (const list of ['releases', 'labels', 'contributors', 'contributors?includeShared=true']) {
        const seen = ids(await http().get(`/api/${list}`).set(as(other)).expect(200));
        expect(seen).not.toEqual(expect.arrayContaining([release]));
        expect(seen.filter((id) => [release, label, contributor].includes(id))).toEqual([]);
      }
    });

    it('refuses a header naming a workspace the user is not in, and still loads the session', async () => {
      await http().get('/api/releases').set(as(other, owner.personal)).expect(403);
      await http().get('/api/contributors').set(as(other, owner.personal)).expect(403);
      await http().get('/api/dashboard/summary').set(as(other, owner.personal)).expect(403);
      await http().post('/api/releases').set(as(other, owner.personal)).send({}).expect(403);
      await http().get('/api/releases').set(as(other, 'not-a-uuid')).expect(403);
      await http().get('/api/auth/me').set(as(other, owner.personal)).expect(200);
      await http().get(`/api/workspaces/${owner.personal}`).set(as(other)).expect(404);
      await http().get(`/api/workspaces/${owner.personal}/members`).set(as(other)).expect(404);
    });

    it('refuses naming an unverified contributor or a label from another workspace', async () => {
      const mine = await newRelease(other);
      await http().patch(`/api/releases/${mine}`).set(as(other)).send({ mainArtistIds: [contributor] }).expect(404);
      await http().patch(`/api/releases/${mine}`).set(as(other)).send({ primaryLabelId: label }).expect(404);
      await http().post('/api/release-contributors').set(as(other)).send({ releaseId: mine, contributorId: contributor, role: 'FEATURED_ARTIST' }).expect(404);
      await http().post(`/api/releases/${mine}/labels`).set(as(other)).send({ labelId: label }).expect(404);
      await http().post('/api/releases').set(as(other)).send({ mainArtistId: contributor }).expect(404);
    });

    it('lets staff read and list across workspaces', async () => {
      await http().get(`/api/releases/${release}`).set(as(staff)).expect(200);
      expect(ids(await http().get('/api/releases?size=100').set(as(staff)).expect(200))).toContain(release);
      const seen = await http().get(`/api/contributors/${contributor}`).set(as(staff)).expect(200);
      expect(seen.body.data.email).toBe('secret@artist.test');
    });
  });

  describe('verified contributors of other workspaces', () => {
    let shared: string;

    beforeAll(async () => {
      shared = await newContributor(owner, 'Shared Star');
      await verify(shared);
    });

    it('are found by name when crediting, with name and type only', async () => {
      const listed = await http().get('/api/contributors?includeShared=true&searchKey=Shared').set(as(other)).expect(200);
      const row = listed.body.data.rows.find((item: { id: string }) => item.id === shared);
      expect(Object.keys(row).sort()).toEqual(['displayName', 'id', 'isForeign', 'name', 'type', 'verificationStatus']);
      const one = await http().get(`/api/contributors/${shared}`).set(as(other)).expect(200);
      expect(one.body.data.email).toBeUndefined();
      expect(one.body.data.managers).toBeUndefined();
    });

    it('cannot be found by phone or email, and are not in the plain list', async () => {
      for (const key of ['secret@artist.test', '788123456']) {
        const res = await http().get(`/api/contributors?includeShared=true&searchKey=${encodeURIComponent(key)}`).set(as(other)).expect(200);
        expect(ids(res)).not.toContain(shared);
      }
      expect(ids(await http().get('/api/contributors').set(as(other)).expect(200))).not.toContain(shared);
    });

    it('can be credited, and their contact details stay out of the release', async () => {
      const mine = await newRelease(other);
      await http().post('/api/release-contributors').set(as(other)).send({ releaseId: mine, contributorId: shared, role: 'FEATURED_ARTIST' }).expect(201);
      const credits = await http().get(`/api/release-contributors?releaseId=${mine}`).set(as(other)).expect(200);
      expect(JSON.stringify(credits.body)).toContain('Shared Star');
      expect(JSON.stringify(credits.body)).not.toMatch(/secret@example|250788123456/);
      const forOwner = await http().get(`/api/contributors/${shared}`).set(as(owner)).expect(200);
      expect(forOwner.body.data.email).toBe('secret@artist.test');
    });
  });

  describe('teams', () => {
    let viewer: Person;
    let release: string;

    beforeAll(async () => {
      viewer = await person('ws-viewer@example.com');
      release = await newRelease(owner, labelWorkspace);
    });

    it('adds a confirmed account at once', async () => {
      await http().post(`/api/workspaces/${labelWorkspace}/members`).set(as(other)).send({ email: 'ws-viewer@example.com', role: 'OWNER' }).expect(404);
      const added = await http().post(`/api/workspaces/${labelWorkspace}/members`).set(as(owner)).send({ email: 'WS-viewer@example.com', role: 'VIEWER' }).expect(201);
      expect(added.body.data.outcome).toBe('ADDED');
      await http().post(`/api/workspaces/${labelWorkspace}/members`).set(as(owner)).send({ email: 'ws-viewer@example.com', role: 'VIEWER' }).expect(409);
    });

    it('lets a viewer read and not write', async () => {
      await http().get(`/api/releases/${release}`).set(as(viewer)).expect(200);
      expect(ids(await http().get('/api/releases').set(as(viewer, labelWorkspace)).expect(200))).toContain(release);
      expect(ids(await http().get('/api/releases').set(as(viewer)).expect(200))).not.toContain(release);
      await http().patch(`/api/releases/${release}`).set(as(viewer)).send({ title: 'x' }).expect(403);
      await http().post('/api/releases').set(as(viewer, labelWorkspace)).send({}).expect(403);
      await http().post('/api/labels').set(as(viewer, labelWorkspace)).send({ name: 'x', email: 'x@x.test', country: 'RW' }).expect(403);
      await http().post('/api/contributors').set(as(viewer, labelWorkspace)).send({ name: 'x', displayName: 'x', email: 'x@x.test', phoneNumber: '+250788123456', country: 'RW', type: 'INDIVIDUAL' }).expect(403);
      await http().post(`/api/workspaces/${labelWorkspace}/members`).set(as(viewer)).send({ email: 'a@b.test', role: 'VIEWER' }).expect(403);
      await http().patch(`/api/workspaces/${labelWorkspace}`).set(as(viewer)).send({ name: 'Mine now' }).expect(403);
    });

    it('applies a new role on the next request, and takes everything away on removal', async () => {
      const path = `/api/workspaces/${labelWorkspace}/members/${viewer.id}`;
      await http().patch(path).set(as(owner)).send({ role: 'EDITOR' }).expect(200);
      await http().patch(`/api/releases/${release}`).set(as(viewer)).send({ title: 'By the editor' }).expect(200);
      const madeByEditor = await newContributor(viewer, 'Made By Editor', labelWorkspace);
      await http().delete(path).set(as(owner)).expect(200);
      await http().get(`/api/releases/${release}`).set(as(viewer)).expect(403);
      // Having created a record gives nothing once they have left.
      await http().patch(`/api/contributors/${madeByEditor}`).set(as(viewer)).send({ displayName: 'x' }).expect(403);
    });

    it('always keeps an owner, and a person in their own workspace', async () => {
      await http().delete(`/api/workspaces/${labelWorkspace}/members/${owner.id}`).set(as(owner)).expect(409);
      await http().patch(`/api/workspaces/${labelWorkspace}/members/${owner.id}`).set(as(owner)).send({ role: 'VIEWER' }).expect(409);
      await http().post(`/api/workspaces/${owner.personal}/members`).set(as(owner)).send({ email: 'ws-viewer@example.com', role: 'OWNER' }).expect(201);
      await http().delete(`/api/workspaces/${owner.personal}/members/${owner.id}`).set(as(viewer)).expect(409);
      await http().delete(`/api/workspaces/${owner.personal}/members/${viewer.id}`).set(as(owner)).expect(200);
    });

    it('holds a place for an address with no account, taken up through the Lens invitation', async () => {
      const send = jest.spyOn(app.get(EmailService), 'sendInvitationEmail').mockResolvedValue(undefined as never);
      const invited = await http().post(`/api/workspaces/${labelWorkspace}/members`).set(as(owner)).send({ email: 'ws-new@example.com', role: 'EDITOR' }).expect(201);
      expect(invited.body.data.outcome).toBe('INVITED');
      const waiting = await http().get(`/api/workspaces/${labelWorkspace}/members`).set(as(owner)).expect(200);
      expect(waiting.body.data.invitations).toEqual([expect.objectContaining({ email: 'ws-new@example.com', role: 'EDITOR' })]);
      const token = send.mock.calls[0][0].invitationUrl.split('/').pop();
      const done = await http().post(`/api/auth/invitations/${token}/complete`).send({ name: 'New Editor', password: TEST_PASSWORD }).expect(200);
      expect(done.body.data.user.workspaces).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: labelWorkspace, role: 'EDITOR' })]),
      );
      const after = await http().get(`/api/workspaces/${labelWorkspace}/members`).set(as(owner)).expect(200);
      expect(after.body.data.invitations).toEqual([]);
      send.mockRestore();
    });

    it('does not let an account join on an address it has not proved', async () => {
      const verifyMail = jest.spyOn(app.get(EmailService), 'sendEmailVerificationEmail').mockResolvedValue(undefined as never);
      const squatter = await person('ws-squatter@example.com', undefined, false);
      const firstLink = verifyMail.mock.calls.at(-1)![0].verifyUrl.split('/').pop();
      const res = await http().post(`/api/workspaces/${labelWorkspace}/members`).set(as(owner)).send({ email: 'ws-squatter@example.com', role: 'EDITOR' }).expect(201);
      expect(res.body.data.outcome).toBe('WAITING_FOR_EMAIL');
      await http().get(`/api/workspaces/${labelWorkspace}`).set(as(squatter)).expect(404);

      // Moving to another address drops the link sent to the first one.
      await http().patch('/api/auth/profile').set(as(squatter)).send({ email: 'ws-victim@example.com', currentPassword: TEST_PASSWORD }).expect(200);
      await http().post('/api/auth/email/verify').send({ token: firstLink }).expect(404);

      await http().patch('/api/auth/profile').set(as(squatter)).send({ email: 'ws-squatter@example.com', currentPassword: TEST_PASSWORD }).expect(200);
      await new Promise((resolve) => setTimeout(resolve, 200));
      const freshLink = verifyMail.mock.calls.at(-1)![0].verifyUrl.split('/').pop();
      await http().post('/api/auth/email/verify').send({ token: freshLink }).expect(200);
      await http().get(`/api/workspaces/${labelWorkspace}`).set(as(squatter)).expect(200);
      verifyMail.mockRestore();
    });

    it('records who joined in the audit log', async () => {
      const rows = await dataSource.query(
        `SELECT "actor_id" FROM "audit_logs" WHERE "entity_type" = 'workspace' AND "entity_id" = $1`,
        [labelWorkspace],
      );
      expect(rows.length).toBeGreaterThan(3);
    });
  });

  describe('label roster and acting as', () => {
    let first: string;
    let second: string;

    beforeAll(async () => {
      first = await newContributor(owner, 'Roster One', labelWorkspace);
      second = await newContributor(owner, 'Roster Two', labelWorkspace);
    });

    it('starts a release for the named artist, and filters by them', async () => {
      const one = await newRelease(owner, labelWorkspace, { mainArtistId: first });
      const two = await newRelease(owner, labelWorkspace, { mainArtistId: second });
      const again = await newRelease(owner, labelWorkspace, { mainArtistId: first });
      const detail = await http().get(`/api/releases/${again}`).set(as(owner)).expect(200);
      expect(detail.body.data.mainArtists.map((artist: { name: string }) => artist.name)).toEqual(['Roster One']);

      const listed = ids(await http().get(`/api/releases?artistId=${first}`).set(as(owner, labelWorkspace)).expect(200));
      expect(listed.sort()).toEqual([one, again].sort());
      expect(listed).not.toContain(two);
      const summary = await http().get(`/api/dashboard/summary?artistId=${first}`).set(as(owner, labelWorkspace)).expect(200);
      expect(summary.body.data.totals.releases).toBe(2);

      const roster = await http().get(`/api/workspaces/${labelWorkspace}/roster`).set(as(owner)).expect(200);
      expect(roster.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: first, releaseCount: 2 }),
          expect.objectContaining({ id: second, releaseCount: 1 }),
        ]),
      );
      await http().get(`/api/workspaces/${labelWorkspace}/roster`).set(as(other)).expect(404);
    });

    it('puts the default label on a new release, and only one of its own', async () => {
      const foreign = await http().post('/api/labels').set(as(other)).send({ name: 'Other', email: 'o@o.test', country: 'RW' }).expect(201);
      await http().patch(`/api/workspaces/${labelWorkspace}`).set(as(owner)).send({ defaultLabelId: foreign.body.data.id }).expect(404);
      const mine = await http().post('/api/labels').set(as(owner, labelWorkspace)).send({ name: 'House', email: 'h@h.test', country: 'RW' }).expect(201);
      await http().patch(`/api/workspaces/${labelWorkspace}`).set(as(owner)).send({ defaultLabelId: mine.body.data.id }).expect(200);
      const release = await newRelease(owner, labelWorkspace);
      const labels = await http().get(`/api/releases/${release}/labels`).set(as(owner)).expect(200);
      expect(labels.body.data.map((row: { label: { name: string } }) => row.label.name)).toEqual(['House']);
    });
  });

  it('moves a release between workspaces for staff only', async () => {
    const release = await newRelease(owner);
    await http().post(`/api/releases/${release}/workspace`).set(as(owner)).send({ workspaceId: labelWorkspace }).expect(403);
    await http().post(`/api/releases/${release}/workspace`).set(as(staff)).send({ workspaceId: other.personal }).expect(200);
    await http().get(`/api/releases/${release}`).set(as(owner)).expect(403);
    await http().get(`/api/releases/${release}`).set(as(other)).expect(200);
  });
});
