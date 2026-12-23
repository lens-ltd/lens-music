import { INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { JOB_QUEUE, JobQueue } from '../src/modules/queue/job-queue';
import { LabelService } from '../src/modules/labels/labels.service';
import logger, { LOG_OPTIONS } from '../src/utils/logger';
import pino from 'pino';
import { seedPermissions } from '../src/seeds/permission.seeds';
import { seedRoles } from '../src/seeds/role.seeds';
import { seedUsers } from '../src/seeds/user.seeds';
import { createTestApp } from './utils/create-test-app';
import { bearer, registerUser } from './utils/users';

describe('Health and request tracing (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    for (const seed of [seedPermissions, seedUsers, seedRoles]) await seed(app.get(DataSource));
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    await app?.close();
  });

  it('says it runs, to anyone, and nothing about itself', async () => {
    const alive = await http().get('/api/health').expect(200);
    expect(alive.body).toEqual({ status: 'ok' });
    expect(alive.headers['cache-control']).toBe('no-store');
    expect((await http().get('/api/health/ready').expect(200)).body).toEqual({ status: 'ok', database: 'ok', queue: 'ok' });
  });

  it('is not ready without its database or its queue, and says which, not why', async () => {
    jest.spyOn(app.get(DataSource), 'query').mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
    const noDatabase = await http().get('/api/health/ready').expect(503);
    expect(noDatabase.body).toEqual({ status: 'unavailable', database: 'unavailable', queue: 'ok' });
    await http().get('/api/health').expect(200);
    jest.restoreAllMocks();

    jest.spyOn(app.get<JobQueue>(JOB_QUEUE), 'isRunning').mockReturnValue(false);
    const noQueue = await http().get('/api/health/ready').expect(503);
    expect(noQueue.body).toEqual({ status: 'unavailable', database: 'ok', queue: 'unavailable' });
  });

  it('does not wait for a database that never answers', async () => {
    jest.spyOn(app.get(DataSource), 'query').mockReturnValue(new Promise(() => undefined) as never);
    await http().get('/api/health/ready').expect(503);
  });

  it('puts the request id on every line logged while answering, and on no other', async () => {
    const lines: Array<Record<string, unknown>> = [];
    const written = pino({ ...LOG_OPTIONS, level: 'info' }, { write: (line: string) => void lines.push(JSON.parse(line)) });
    const { token } = await registerUser(app, 'health-log@example.com');
    jest.spyOn(app.get(LabelService), 'fetchLabels').mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      written.warn('inside');
      return { rows: [], totalCount: 0 } as never;
    });
    const [first, second] = await Promise.all([1, 2].map(() => http().get('/api/labels').set(bearer(token)).expect(200)));
    written.warn('outside');
    const ids = lines.map(({ requestId }) => requestId);
    expect(new Set(ids.slice(0, 2))).toEqual(new Set([first.headers['x-request-id'], second.headers['x-request-id']]));
    expect(ids[2]).toBeUndefined();
  });

  it('sends what the framework and the services log the same way', () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    new Logger('SomeService').warn('Something odd');
    expect(warn).toHaveBeenCalledWith({ module: 'SomeService' }, 'Something odd');
  });

  it('never writes a secret, wherever it is in what is logged', () => {
    const lines: string[] = [];
    const written = pino({ ...LOG_OPTIONS, level: 'info' }, { write: (line: string) => void lines.push(line) });
    for (const name of ['authorization', 'cookie', 'password', 'token', 'secret']) {
      written.warn({ [name]: 'hidden-value', a: { [name]: 'hidden-value', headers: { [name]: 'hidden-value' } } }, 'x');
    }
    written.warn({ req: { headers: { authorization: 'hidden-value', 'set-cookie': 'hidden-value' } } }, 'x');
    expect(lines).toHaveLength(6);
    expect(lines.join('')).not.toContain('hidden-value');
  });
});
