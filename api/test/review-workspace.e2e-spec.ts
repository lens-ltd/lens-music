import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { REVIEW_CHECKLIST } from '../src/constants/release-review.constants';
import { ReleaseReadinessService } from '../src/modules/releases/release-readiness.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/** Reviewing a release: claim, checklist, reasons and history (VER-7, LIFE-7, ADMIN-3). */
describe('Review workspace (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let artist: { id: string; token: string };
  let first: { id: string; token: string };
  let second: { id: string; token: string };
  let releaseId: string;

  const http = () => request(app.getHttpServer());
  const post = (path: string, token: string, body: object = {}) =>
    http().post(`/api/releases/${releaseId}/${path}`).set(bearer(token)).send(body);
  const toReview = () =>
    dataSource.query(
      `UPDATE "releases" SET "status" = 'REVIEW', "submitted_by_id" = $2, "submitted_at" = now() WHERE "id" = $1`,
      [releaseId, artist.id],
    );
  const songStatus = async () =>
    (await dataSource.query(`SELECT status FROM tracks WHERE release_id = $1`, [releaseId]))[0].status;
  const history = async (token: string) =>
    (await http().get(`/api/releases/${releaseId}/history`).set(bearer(token)).expect(200)).body.data;

  beforeAll(async () => {
    app = await createTestApp();
    dataSource = app.get(DataSource);
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(dataSource);
    artist = await registerUser(app, 'rev-artist@example.com');
    first = await registerUser(app, 'rev-first@example.com', ['REVIEWER']);
    second = await registerUser(app, 'rev-second@example.com', ['REVIEWER']);
    releaseId = (await http().post('/api/releases').set(bearer(artist.token)).send({}).expect(201)).body.data.id;
    await http().post('/api/tracks').set(bearer(artist.token)).send({ title: 'Song', releaseId }).expect(201);
    // Completeness has its own tests; here every release is complete.
    const readiness = app.get(ReleaseReadinessService);
    jest.spyOn(readiness, 'evaluate').mockResolvedValue({ issues: [], ready: true, progress: { done: 1, total: 1 } } as never);
    jest.spyOn(readiness, 'assertComplete').mockResolvedValue([] as never);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });

  it('lets one reviewer hold a release, and only while it is in review', async () => {
    await post('review/claim', first.token).expect(409);
    await toReview();
    await post('review/claim', artist.token).expect(403);
    const claimed = await post('review/claim', first.token).expect(200);
    expect(claimed.body.data).toMatchObject({ claimedBy: { id: first.id }, checklist: [...REVIEW_CHECKLIST] });
    await post('review/claim', second.token).expect(409);
    await post('review/release', second.token).expect(403);

    const queue = await http().get('/api/releases/review/queue').set(bearer(second.token)).expect(200);
    const row = queue.body.data.rows.find((entry: { id: string }) => entry.id === releaseId);
    expect(row).toMatchObject({ reviewClaimedBy: { id: first.id }, artistsVerified: null });

    await post('approve', second.token, { checklist: [...REVIEW_CHECKLIST] }).expect(409);
    await post('reject', second.token, { reasonCode: 'OTHER', reviewNotes: 'No' }).expect(409);
  });

  it('frees a claim nobody came back to', async () => {
    await dataSource.query(
      `UPDATE "releases" SET "review_claimed_at" = now() - interval '2 hours' WHERE "id" = $1`,
      [releaseId],
    );
    await post('review/claim', second.token).expect(200);
    await post('review/release', second.token).expect(200);
    await post('review/claim', first.token).expect(200);
  });

  it('sends a release back only with a reason from the list and a note', async () => {
    await post('reject', first.token, { reviewNotes: 'Fix the cover' }).expect(400);
    await post('reject', first.token, { reasonCode: 'BECAUSE', reviewNotes: 'Fix' }).expect(400);
    await post('reject', first.token, { reasonCode: 'ARTWORK_PROBLEM', reviewNotes: '' }).expect(400);
    const rejected = await post('reject', first.token, {
      reasonCode: 'ARTWORK_PROBLEM',
      reviewNotes: 'The text is cut off.',
    }).expect(200);
    expect(rejected.body.data).toMatchObject({ status: 'DRAFT', reviewReasonCode: 'ARTWORK_PROBLEM' });
    expect(await songStatus()).toBe('DRAFT');
    const review = await http().get(`/api/releases/${releaseId}/review`).set(bearer(first.token)).expect(200);
    expect(review.body.data.claimedBy).toBeNull();
  });

  it('approves only with the whole checklist', async () => {
    await toReview();
    await post('approve', first.token).expect(400);
    await post('approve', first.token, { checklist: ['AUDIO'] }).expect(400);
    await post('approve', first.token, { checklist: [...REVIEW_CHECKLIST] }).expect(200);
    expect(await songStatus()).toBe('READY');
  });

  it('tells the owner and staff what happened, and nobody else', async () => {
    const steps = await history(artist.token);
    expect(steps).toEqual([
      expect.objectContaining({
        from: 'REVIEW',
        to: 'APPROVED',
        actor: expect.objectContaining({ id: first.id }),
        checklist: [...REVIEW_CHECKLIST],
      }),
      expect.objectContaining({
        from: 'REVIEW',
        to: 'DRAFT',
        reasonCode: 'ARTWORK_PROBLEM',
        note: 'The text is cut off.',
      }),
    ]);
    const stranger = await registerUser(app, 'rev-stranger@example.com');
    await http().get(`/api/releases/${releaseId}/history`).set(bearer(stranger.token)).expect(403);
    await http().get(`/api/releases/${releaseId}/review`).set(bearer(artist.token)).expect(403);
  });
});
