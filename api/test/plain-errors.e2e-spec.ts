import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { EmailService } from '../src/modules/email/email.service';
import { LabelService } from '../src/modules/labels/labels.service';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import logger from '../src/utils/logger';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

/** What no answer may hold, in any environment. */
const INTERNAL = /select |insert |update "|relation|constraint|syntax|violates|duplicate key|"user"|labels_|\bat .*\.(ts|js)|node_modules|stack/i;

describe('Errors give nothing away (e2e)', () => {
  let app: INestApplication;
  let token: string;
  const http = () => request(app.getHttpServer());
  /** The labels list, made to fail the way `failure` does. */
  const failWith = async (failure: () => Promise<unknown>) => {
    jest.spyOn(app.get(LabelService), 'fetchLabels').mockImplementationOnce(failure as never);
    return http().get('/api/labels').set(bearer(token));
  };

  beforeAll(async () => {
    app = await createTestApp();
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(app.get(DataSource));
    ({ token } = await registerUser(app, 'plain-errors@example.com'));
  });
  afterAll(async () => {
    await app?.close();
  });
  const db = (sql: string, values: unknown[] = []) => () => app.get(DataSource).query(sql, values);

  it('answers an unknown error with a reference that is also in the log', async () => {
    const log = jest.spyOn(logger, 'error');
    const failed = await failWith(db('SELECT * FROM "no_such_table" WHERE "email" = $1', ['private@example.com']));
    expect(failed.status).toBe(500);
    expect(failed.body).toEqual({
      message: 'Something went wrong',
      errorCode: 'UNEXPECTED',
      requestId: expect.stringMatching(/^[a-f0-9]{12}$/),
    });
    expect(failed.headers['x-request-id']).toBe(failed.body.requestId);

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain(failed.body.requestId);
    expect(logged).toContain('no_such_table');
    expect(logged).not.toContain('private@example.com');
    log.mockRestore();
  });

  it('gives every answer its own reference, not one the caller chose', async () => {
    const first = await http().get('/api/auth/me').set('X-Request-Id', 'chosen');
    const second = await http().get('/api/auth/me');
    expect(first.headers['x-request-id']).toMatch(/^[a-f0-9]{12}$/);
    expect(first.headers['x-request-id']).not.toBe(second.headers['x-request-id']);
  });

  it.each([
    ['a value already in use', 409, `INSERT INTO "roles" SELECT * FROM "roles" LIMIT 1`],
    ['a record that is not there', 409, `INSERT INTO "workspace_members" ("workspace_id", "user_id") VALUES (gen_random_uuid(), gen_random_uuid())`],
    ['a value that is missing', 400, `INSERT INTO "user" ("name") VALUES ('x')`],
    ['a value of the wrong kind', 400, `SELECT 'x'::uuid`],
  ])('answers %s with %i and no detail', async (_case, status, sql) => {
    const refused = await failWith(db(sql));
    expect(refused.status).toBe(status);
    expect(JSON.stringify(refused.body)).not.toMatch(INTERNAL);
    expect(refused.body.message).toBeTruthy();
  });

  it('refuses an address it cannot read', async () => {
    const refused = await http().get('/api/labels/%E0%A4%A').set(bearer(token)).expect(400);
    expect(JSON.stringify(refused.body)).not.toContain('decode');
  });

  it('does not pass on what the email service said', async () => {
    const { token: admin } = await registerUser(app, 'plain-errors-staff@example.com', ['SUPER_ADMIN']);
    jest
      .spyOn(EmailService.prototype, 'sendInvitationEmail')
      .mockRejectedValue(new Error('Resend request failed: 403 key re_123 for someone@example.com'));
    const one = await http().post('/api/auth/invitations').set(bearer(admin)).send({ email: 'mail-fails@example.com' });
    expect(one.status).toBe(502);
    expect(JSON.stringify(one.body)).not.toContain('Resend');
    const many = await http().post('/api/auth/invitations/bulk').set(bearer(admin)).send({ emails: ['mail-fails-2@example.com'] });
    expect(many.body.data.failed).toHaveLength(1);
    expect(JSON.stringify(many.body)).not.toContain('Resend');
  });
});
