import { INestApplication } from '@nestjs/common';
import { createHash } from 'crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { ReleaseStatus } from '../src/constants/release.constants';
import { REVIEW_CHECKLIST } from '../src/constants/release-review.constants';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/**
 * The audit log (RBAC-10), contributor verification requests (VER-1 to VER-4)
 * and email confirmation (VER-6), against a real database.
 */
describe('Audit log and verification (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artist: { id: string; token: string };
  let verifier: { id: string; token: string };
  let secondVerifier: { id: string; token: string };
  let reviewer: { id: string; token: string };
  let root: { id: string; token: string };
  let contributorId: string;

  const http = () => request(app.getHttpServer());
  const contributorStatus = async (id: string): Promise<string> =>
    (
      await dataSource.query(`SELECT "verification_status" AS "status" FROM "contributors" WHERE "id" = $1`, [id])
    )[0].status;
  const newContributor = async (displayName: string): Promise<string> =>
    (
      await http()
        .post('/api/contributors')
        .set(bearer(artist.token))
        .send({ displayName, name: displayName })
        .expect(201)
    ).body.data.id;
  const ask = (id: string, token: string, body: object) =>
    http().post(`/api/contributors/${id}/request-verification`).set(bearer(token)).send(body);
  const decide = (requestId: string, token: string, body: object) =>
    http().post(`/api/verification-requests/${requestId}/decision`).set(bearer(token)).send(body);
  const audit = async (query: string) =>
    (await http().get(`/api/audit-logs?${query}`).set(bearer(root.token)).expect(200)).body.data.rows;

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    artist = await registerUser(app, 'ver-artist@example.com');
    verifier = await registerUser(app, 'ver-verifier@example.com', ['VERIFIER']);
    secondVerifier = await registerUser(app, 'ver-verifier-2@example.com', ['VERIFIER']);
    reviewer = await registerUser(app, 'ver-reviewer@example.com', ['REVIEWER']);
    root = await registerUser(app, 'ver-root@example.com', ['SUPER_ADMIN']);
    contributorId = await newContributor('Verity Stone');
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('verification requests', () => {
    let requestId: string;

    it('needs evidence, and only from someone who manages the contributor', async () => {
      await ask(contributorId, artist.token, {}).expect(400);
      await ask(contributorId, artist.token, { links: ['not a link'] }).expect(400);
      const other = await registerUser(app, 'ver-other-artist@example.com');
      await ask(contributorId, other.token, { note: 'Mine' }).expect(403);
      expect(await contributorStatus(contributorId)).toBe('NOT_VERIFIED');
    });

    it('records the ask with its evidence and marks the contributor as waiting', async () => {
      const asked = await ask(contributorId, artist.token, {
        links: ['https://open.spotify.com/artist/abc', 'https://open.spotify.com/artist/abc'],
        note: 'Official profile.',
      }).expect(201);
      requestId = asked.body.data.id;
      expect(asked.body.data).toMatchObject({
        status: 'PENDING',
        links: ['https://open.spotify.com/artist/abc'],
        note: 'Official profile.',
        requestedBy: { id: artist.id },
      });
      expect(await contributorStatus(contributorId)).toBe('PENDING_VERIFICATION');
      // One open ask at a time.
      await ask(contributorId, artist.token, { note: 'Again' }).expect(409);
    });

    it('keeps the queue and the evidence for verifiers', async () => {
      await http().get('/api/verification-requests').set(bearer(artist.token)).expect(403);
      await http().get(`/api/verification-requests/${requestId}`).set(bearer(artist.token)).expect(403);
      const queue = await http().get('/api/verification-requests').set(bearer(verifier.token)).expect(200);
      expect(queue.body.data.rows).toEqual([
        expect.objectContaining({ id: requestId, contributor: expect.objectContaining({ id: contributorId }) }),
      ]);

      const twin = await newContributor('verity stone ');
      const detail = await http()
        .get(`/api/verification-requests/${requestId}`)
        .set(bearer(verifier.token))
        .expect(200);
      expect(detail.body.data.links).toEqual(['https://open.spotify.com/artist/abc']);
      expect(detail.body.data.sameName.map((row: { id: string }) => row.id)).toEqual([twin]);
      expect(detail.body.data.requesterHistory).toEqual([]);
    });

    it('lets one reviewer hold a request at a time', async () => {
      await http().post(`/api/verification-requests/${requestId}/claim`).set(bearer(verifier.token)).expect(200);
      await http()
        .post(`/api/verification-requests/${requestId}/claim`)
        .set(bearer(secondVerifier.token))
        .expect(409);
      await decide(requestId, secondVerifier.token, { decision: 'APPROVED', reasonCode: 'PROFILES_MATCH' }).expect(409);
      await http()
        .post(`/api/verification-requests/${requestId}/release`)
        .set(bearer(secondVerifier.token))
        .expect(403);
      await http().post(`/api/verification-requests/${requestId}/release`).set(bearer(verifier.token)).expect(200);
      await http()
        .post(`/api/verification-requests/${requestId}/claim`)
        .set(bearer(secondVerifier.token))
        .expect(200);
      await http()
        .post(`/api/verification-requests/${requestId}/release`)
        .set(bearer(secondVerifier.token))
        .expect(200);
    });

    it('takes a decision only with a reason from the list', async () => {
      await decide(requestId, verifier.token, { decision: 'REJECTED', reasonCode: 'BECAUSE' }).expect(400);
      await decide(requestId, verifier.token, { decision: 'REJECTED', reasonCode: 'PROFILES_MATCH' }).expect(400);
      await decide(requestId, verifier.token, { decision: 'REJECTED', reasonCode: 'OTHER' }).expect(400);
      await decide(requestId, verifier.token, { decision: 'NEEDS_INFO', reasonCode: 'MORE_LINKS_NEEDED' }).expect(400);
      await decide(requestId, artist.token, { decision: 'APPROVED', reasonCode: 'PROFILES_MATCH' }).expect(403);
      expect(await contributorStatus(contributorId)).toBe('PENDING_VERIFICATION');
    });

    it('sends a request back, and a new ask with more evidence reopens it', async () => {
      const sentBack = await decide(requestId, verifier.token, {
        decision: 'NEEDS_INFO',
        reasonCode: 'MORE_LINKS_NEEDED',
        note: 'Add the Apple Music profile.',
      }).expect(200);
      expect(sentBack.body.data).toMatchObject({
        status: 'NEEDS_INFO',
        reasonCode: 'MORE_LINKS_NEEDED',
        reviewedBy: { id: verifier.id },
      });
      expect(await contributorStatus(contributorId)).toBe('NEEDS_INFO');
      await decide(requestId, verifier.token, { decision: 'APPROVED', reasonCode: 'PROFILES_MATCH' }).expect(409);

      const again = await ask(contributorId, artist.token, {
        links: ['https://music.apple.com/artist/abc'],
      }).expect(201);
      expect(again.body.data.id).not.toBe(requestId);
      expect(await contributorStatus(contributorId)).toBe('PENDING_VERIFICATION');

      const rejected = await decide(again.body.data.id, verifier.token, {
        decision: 'REJECTED',
        reasonCode: 'PROFILES_DO_NOT_MATCH',
      }).expect(200);
      expect(rejected.body.data.status).toBe('REJECTED');
      expect(await contributorStatus(contributorId)).toBe('REJECTED');

      const third = await ask(contributorId, artist.token, { note: 'Fixed the profile names.' }).expect(201);
      await decide(third.body.data.id, verifier.token, {
        decision: 'APPROVED',
        reasonCode: 'PROFILES_MATCH',
      }).expect(200);
      expect(await contributorStatus(contributorId)).toBe('VERIFIED');
      await ask(contributorId, artist.token, { note: 'Once more' }).expect(400);

      const history = await http()
        .get(`/api/contributors/${contributorId}/verification-requests`)
        .set(bearer(artist.token))
        .expect(200);
      expect(history.body.data.map((row: { status: string }) => row.status)).toEqual([
        'APPROVED',
        'REJECTED',
        'NEEDS_INFO',
      ]);
      const detail = await http()
        .get(`/api/verification-requests/${third.body.data.id}`)
        .set(bearer(verifier.token))
        .expect(200);
      expect(detail.body.data.requesterHistory).toHaveLength(2);
      expect(detail.body.data.contributorHistory).toHaveLength(2);
    });

    it('does not let someone decide their own ask', async () => {
      const both = await registerUser(app, 'ver-both@example.com', ['ARTIST', 'VERIFIER']);
      const created = await http()
        .post('/api/contributors')
        .set(bearer(both.token))
        .send({ displayName: 'Self Made' })
        .expect(201);
      const asked = await ask(created.body.data.id, both.token, { note: 'It is me' }).expect(201);
      await decide(asked.body.data.id, both.token, { decision: 'APPROVED', reasonCode: 'KNOWN_TO_LENS' }).expect(403);
    });

    it('has no way to set the status by hand', async () => {
      await http().post(`/api/contributors/${contributorId}/verify`).set(bearer(verifier.token)).expect(404);
      await http().post(`/api/contributors/${contributorId}/reject`).set(bearer(verifier.token)).expect(404);
      const fresh = await newContributor('Hand Set');
      await http()
        .patch(`/api/contributors/${fresh}`)
        .set(bearer(artist.token))
        .send({ verificationStatus: 'VERIFIED' });
      expect(await contributorStatus(fresh)).toBe('NOT_VERIFIED');
    });
  });

  describe('approval and unverified artists', () => {
    it('refuses to approve a release whose primary artist is not verified', async () => {
      const created = await http().post('/api/releases').set(bearer(artist.token)).send({}).expect(201);
      const releaseId: string = created.body.data.id;
      const unverified = await newContributor('Not Yet');
      await dataSource.query(`DELETE FROM "release_contributors" WHERE "release_id" = $1`, [releaseId]);
      await dataSource.query(
        `INSERT INTO "release_contributors" ("release_id", "contributor_id", "role", "sequence_number")
         VALUES ($1, $2, 'PRIMARY_ARTIST', 1)`,
        [releaseId, unverified],
      );
      await dataSource.query(`UPDATE "releases" SET "status" = $2 WHERE "id" = $1`, [
        releaseId,
        ReleaseStatus.REVIEW,
      ]);

      const refused = await http()
        .post(`/api/releases/${releaseId}/approve`)
        .set(bearer(reviewer.token))
        .send({ checklist: [...REVIEW_CHECKLIST] })
        .expect(409);
      expect(refused.body).toMatchObject({
        code: 'artist.unverified',
        contributors: [expect.objectContaining({ id: unverified, name: 'Not Yet' })],
      });
      const blockers = await http()
        .get(`/api/releases/${releaseId}/delivery/blockers`)
        .set(bearer(reviewer.token))
        .expect(200);
      expect(blockers.body.data).toEqual(
        expect.arrayContaining([expect.objectContaining({ code: 'artist.unverified' })]),
      );

      // Once the artist is verified, that reason is gone (the release is
      // still incomplete, which is a different refusal).
      const asked = await ask(unverified, artist.token, { note: 'Known artist' }).expect(201);
      await decide(asked.body.data.id, verifier.token, {
        decision: 'APPROVED',
        reasonCode: 'KNOWN_TO_LENS',
      }).expect(200);
      const next = await http()
        .post(`/api/releases/${releaseId}/approve`)
        .set(bearer(reviewer.token))
        .send({ checklist: [...REVIEW_CHECKLIST] });
      expect(next.body.code).not.toBe('artist.unverified');
      const after = await http()
        .get(`/api/releases/${releaseId}/delivery/blockers`)
        .set(bearer(reviewer.token))
        .expect(200);
      expect(after.body.data.map((issue: { code: string }) => issue.code)).not.toContain('artist.unverified');
    });
  });

  describe('email confirmation', () => {
    it('lets an open sign-up draft but not submit until the address is confirmed', async () => {
      const fresh = await registerUser(app, 'ver-fresh@example.com', undefined, { confirmEmail: false });
      const session = await http().get('/api/auth/me').set(bearer(fresh.token)).expect(200);
      expect(session.body.data.user.emailVerified).toBe(false);

      const created = await http().post('/api/releases').set(bearer(fresh.token)).send({}).expect(201);
      const releaseId: string = created.body.data.id;
      const refused = await http()
        .post(`/api/releases/${releaseId}/submit`)
        .set(bearer(fresh.token))
        .send({ rightsConfirmed: true })
        .expect(403);
      expect(refused.body.code).toBe('email.unverified');

      // The link is emailed; only its hash is stored, so plant a known one.
      const token = 'a'.repeat(64);
      await http().post('/api/auth/email/verify').send({ token }).expect(404);
      await dataSource.query(
        `UPDATE "email_verification_tokens" SET "token_hash" = $2, "updated_at" = now() - interval '5 minutes' WHERE "user_id" = $1`,
        [fresh.id, createHash('sha256').update(token).digest('hex')],
      );
      await http().post('/api/auth/email/verify').send({ token }).expect(200);
      await http().post('/api/auth/email/verify').send({ token }).expect(404);
      const confirmed = await http().get('/api/auth/me').set(bearer(fresh.token)).expect(200);
      expect(confirmed.body.data.user.emailVerified).toBe(true);
      await http().post('/api/auth/email/resend').set(bearer(fresh.token)).expect(400);

      // Now the refusal is about the release itself, not the address.
      const next = await http()
        .post(`/api/releases/${releaseId}/submit`)
        .set(bearer(fresh.token))
        .send({ rightsConfirmed: true });
      expect(next.body.code).not.toBe('email.unverified');
    });

    it('refuses an expired link and limits how often a new one is sent', async () => {
      const slow = await registerUser(app, 'ver-slow@example.com', undefined, { confirmEmail: false });
      // The sign-up link was sent a moment ago.
      await http().post('/api/auth/email/resend').set(bearer(slow.token)).expect(400);
      const token = 'b'.repeat(64);
      await dataSource.query(
        `UPDATE "email_verification_tokens" SET "token_hash" = $2, "expires_at" = now() - interval '1 hour',
           "updated_at" = now() - interval '5 minutes' WHERE "user_id" = $1`,
        [slow.id, createHash('sha256').update(token).digest('hex')],
      );
      await http().post('/api/auth/email/verify').send({ token }).expect(400);
      await http().post('/api/auth/email/resend').set(bearer(slow.token)).expect(200);
      await http().post('/api/auth/email/verify').send({ token }).expect(404);
    });

    it('counts an invitation sign-up as confirmed', async () => {
      const invited = await http()
        .post('/api/auth/invitations')
        .set(bearer(root.token))
        .send({ email: 'ver-invited@example.com' })
        .expect(201);
      const [{ token }] = await dataSource.query(
        `SELECT "token" FROM "user_invitations" WHERE "id" = $1`,
        [invited.body.data.id],
      );
      const completed = await http()
        .post(`/api/auth/invitations/${token}/complete`)
        .send({ name: 'Invited', password: 'Str0ng!Passw0rd' })
        .expect(200);
      expect(completed.body.data.user.emailVerified).toBe(true);
    });
  });

  describe('audit log', () => {
    it('is for those who may read it', async () => {
      await http().get('/api/audit-logs').expect(401);
      await http().get('/api/audit-logs').set(bearer(artist.token)).expect(403);
      await http().get('/api/audit-logs').set(bearer(verifier.token)).expect(403);
    });

    it('records who did what, with what changed', async () => {
      const decisions = await audit(`entityType=verification&action=decide`);
      expect(decisions.length).toBeGreaterThanOrEqual(4);
      expect(decisions[0]).toMatchObject({
        actorId: verifier.id,
        actorEmail: 'ver-verifier@example.com',
        method: 'POST',
        entityType: 'verification',
      });
      const approved = decisions.find(
        (row: { changes?: { after?: { status?: string } } }) => row.changes?.after?.status === 'APPROVED',
      );
      expect(approved.changes).toMatchObject({
        before: { status: 'PENDING' },
        after: { status: 'APPROVED', reasonCode: expect.any(String) },
      });
    });

    it('records role changes with the roles before and after', async () => {
      const roles: Array<{ id: string; name: string }> = await dataSource.query(
        `SELECT "id", "name" FROM "roles" WHERE "name" IN ('VERIFIER', 'REVIEWER')`,
      );
      await http()
        .put(`/api/users/${secondVerifier.id}/roles`)
        .set(bearer(root.token))
        .send({ roleIds: roles.map((role) => role.id) })
        .expect(200);
      const [entry] = await audit(`entityType=user&entityId=${secondVerifier.id}`);
      expect(entry).toMatchObject({ actorId: root.id, action: expect.stringContaining('setUserRoles') });
      expect(entry.changes.before.roles).toEqual(['VERIFIER']);
      expect(entry.changes.after.roles).toEqual(['REVIEWER', 'VERIFIER']);
    });

    it('records nothing for reads, refusals or secrets', async () => {
      const before = (await audit('size=1')).length;
      expect(before).toBe(1);
      const total = async () =>
        Number((await dataSource.query(`SELECT COUNT(*)::int AS "n" FROM "audit_logs"`))[0].n);
      const count = await total();
      await http().get('/api/contributors').set(bearer(artist.token)).expect(200);
      await http().post('/api/roles').set(bearer(artist.token)).send({ name: 'NOPE' }).expect(403);
      expect(await total()).toBe(count);

      await http()
        .post('/api/auth/login')
        .send({ email: 'ver-artist@example.com', password: 'Str0ng!Passw0rd' })
        .expect(200);
      const [login] = await dataSource.query(
        `SELECT * FROM "audit_logs" WHERE "action" LIKE '%login' ORDER BY "created_at" DESC LIMIT 1`,
      );
      expect(login.actor_id).toBe(artist.id);
      expect(JSON.stringify(login)).not.toContain('Str0ng');
      expect(JSON.stringify(login)).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    });

    it('filters by actor and by date', async () => {
      const mine = await audit(`actorId=${verifier.id}`);
      expect(mine.length).toBeGreaterThan(0);
      expect(mine.every((row: { actorId: string }) => row.actorId === verifier.id)).toBe(true);
      expect(await audit('to=2000-01-01')).toEqual([]);
    });
  });
});
