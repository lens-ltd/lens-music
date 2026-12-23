import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { ReleaseService } from '../src/modules/releases/releases.service';
import { VerificationService } from '../src/modules/contributors/verification.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, mailsTo, registerUser } from './utils/users';

const EMAIL = 'notices@example.com';

describe('Notification settings (e2e)', () => {
  let app: INestApplication;
  let user: { id: string; token: string };
  const http = () => request(app.getHttpServer());
  const set = (body: object) => http().put('/api/notifications/settings').set(bearer(user.token)).send(body);
  /** The two places that send such an email, called the way a decision calls them. */
  const review = () =>
    (app.get(ReleaseService) as unknown as { notifyReleaseReviewOutcome(release: object, outcome: string): Promise<void> })
      .notifyReleaseReviewOutcome({ id: user.id, title: 'Song', createdBy: { id: user.id, email: EMAIL } }, 'APPROVED');
  const subjects = () => mailsTo(EMAIL).map((mail) => mail.subject).filter((subject) => /was approved|was verified/.test(subject));

  beforeAll(async () => {
    app = await createTestApp();
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(app.get(DataSource));
    user = await registerUser(app, EMAIL);
  });
  beforeEach(() => jest.clearAllMocks());
  afterAll(() => app?.close());

  it('starts with every email on, and is the person’s own', async () => {
    await http().get('/api/notifications/settings').expect(401);
    const { body } = await http().get('/api/notifications/settings').set(bearer(user.token)).expect(200);
    expect(body.data).toEqual([{ event: 'RELEASE_REVIEW', email: true }, { event: 'VERIFICATION', email: true }]);
  });

  it('sends no email of a kind that is off, and sends it again once it is on', async () => {
    await review();
    expect(subjects()).toHaveLength(1);
    await set({ event: 'RELEASE_REVIEW', email: false }).expect(200);
    const { body } = await set({ event: 'RELEASE_REVIEW', email: false }).expect(200);
    expect(body.data[0]).toEqual({ event: 'RELEASE_REVIEW', email: false });
    await review();
    expect(subjects()).toHaveLength(1);
    await set({ event: 'RELEASE_REVIEW', email: true }).expect(200);
    await review();
    expect(subjects()).toHaveLength(2);
  });

  it('asks before the email about an artist, too', async () => {
    const [{ id }] = await app.get(DataSource).query(
      `INSERT INTO "contributors" ("name", "workspace_id") SELECT 'Artist', "workspace_id" FROM "workspace_members" WHERE "user_id" = $1 LIMIT 1 RETURNING "id"`,
      [user.id],
    );
    const notify = () =>
      (app.get(VerificationService) as unknown as { notify(id: string, request: object): Promise<void> })
        .notify(id, { status: 'APPROVED', reasonNote: null, requestedBy: { id: user.id, email: EMAIL } });
    await set({ event: 'VERIFICATION', email: false }).expect(200);
    await notify();
    expect(subjects()).toHaveLength(0);
    await set({ event: 'VERIFICATION', email: true }).expect(200);
    await notify();
    expect(subjects()).toHaveLength(1);
  });

  it('has no switch for security emails', async () => {
    await set({ event: 'PASSWORD_CHANGED', email: false }).expect(400);
  });
});
