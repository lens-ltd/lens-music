import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { withContext } from '../../common/request-context';
import { resolveDbSsl } from '../../helpers/database.helper';
import {
  describeError,
  EnqueueOptions,
  FailedJob,
  JobHandler,
  JobQueue,
  MAX_JOB_ATTEMPTS,
  retryDelayAfter,
} from './job-queue';

/** What is stored as the pg-boss job data. */
interface Envelope {
  payload: unknown;
  attempt: number;
}

/** The slice of pg-boss this file uses. The package ships ESM only. */
interface Boss {
  start(): Promise<unknown>;
  stop(options?: { graceful?: boolean; timeout?: number }): Promise<void>;
  on(event: 'error', listener: (error: Error) => void): unknown;
  createQueue(name: string, options?: Record<string, unknown>): Promise<void>;
  send(
    name: string,
    data: object,
    options?: Record<string, unknown>,
  ): Promise<string | null>;
  schedule(name: string, cron: string, data: object): Promise<void>;
  work(
    name: string,
    handler: (jobs: Array<{ id: string; data: Envelope }>) => Promise<void>,
  ): Promise<string>;
}

const SCHEMA = 'pgboss';
const RETRY_START_MS = 60_000;

/**
 * pg-boss on the application's own Postgres: no extra infrastructure, and a
 * job survives a restart. Retries are scheduled here instead of by pg-boss so
 * the waits follow the fixed schedule in `job-queue.ts`; a job that used every
 * attempt ends in pg-boss's `failed` state, which is what `listFailed` reads.
 */
@Injectable()
export class PgBossJobQueue
  implements JobQueue, OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(PgBossJobQueue.name);
  private readonly handlers = new Map<string, JobHandler<unknown>>();
  private readonly recurring = new Map<string, string>();
  private boss?: Boss;
  private starting?: Promise<Boss>;
  private working = false;
  private stopping = false;
  private retry?: NodeJS.Timeout;

  constructor(private readonly dataSource: DataSource) {}

  register<TPayload>(name: string, handler: JobHandler<TPayload>): void {
    this.handlers.set(name, handler as JobHandler<unknown>);
  }

  registerRecurring(name: string, cron: string, handler: JobHandler<unknown>): void {
    this.handlers.set(name, handler);
    this.recurring.set(name, cron);
  }

  isRunning(): boolean {
    return this.working;
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.work();
  }

  /** Starts working jobs. When that fails, tries again every minute. */
  private async work(): Promise<void> {
    try {
      const boss = await this.getBoss();
      for (const name of this.handlers.keys()) {
        await boss.work(name, (jobs) => this.run(name, jobs));
      }
      for (const [name, cron] of this.recurring) {
        await boss.schedule(name, cron, { payload: {}, attempt: 1 });
      }
      this.working = true;
      this.logger.log(
        `Job queue started with ${this.handlers.size} handler(s)`,
      );
    } catch (error) {
      // The API still serves requests; jobs wait in the table until it can work them.
      this.logger.error(`Job queue failed to start: ${describeError(error)}`);
      if (!this.stopping) this.retry = setTimeout(() => void this.work(), RETRY_START_MS).unref();
    }
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopping = true;
    this.working = false;
    clearTimeout(this.retry);
    await this.boss?.stop({ graceful: true, timeout: 10_000 }).catch(() => undefined);
  }

  async enqueue<TPayload extends object>(
    name: string,
    payload: TPayload,
    options?: EnqueueOptions,
  ): Promise<string | null> {
    return this.send(name, { payload, attempt: 1 }, options);
  }

  async listFailed(limit = 50): Promise<FailedJob[]> {
    const rows: Array<{
      id: string;
      name: string;
      data: Envelope | null;
      output: unknown;
      completed_on: Date | null;
    }> = await this.dataSource
      .query(
        `SELECT id, name, data, output, completed_on
           FROM ${SCHEMA}.job
          WHERE state = 'failed'
          ORDER BY completed_on DESC NULLS LAST
          LIMIT $1`,
        [Math.min(Math.max(limit, 1), 200)],
      )
      .catch(() => []);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      payload: row.data?.payload ?? null,
      attempts: row.data?.attempt ?? MAX_JOB_ATTEMPTS,
      error:
        row.output && typeof row.output === 'object'
          ? String(
              (row.output as { message?: unknown }).message ??
                JSON.stringify(row.output),
            )
          : row.output == null
            ? null
            : String(row.output),
      failedAt: row.completed_on ? row.completed_on.toISOString() : null,
    }));
  }

  private async send(
    name: string,
    envelope: Envelope,
    options?: EnqueueOptions,
  ): Promise<string | null> {
    const boss = await this.getBoss();
    return boss.send(name, envelope, {
      retryLimit: 0,
      // Sending an album takes longer than the 15 minutes pg-boss allows by default.
      expireInSeconds: 3 * 3600,
      ...(options?.delaySeconds ? { startAfter: options.delaySeconds } : {}),
      ...(options?.dedupeKey ? { singletonKey: options.dedupeKey } : {}),
    });
  }

  private async run(
    name: string,
    jobs: Array<{ id: string; data: Envelope }>,
  ): Promise<void> {
    const handler = this.handlers.get(name);
    for (const job of jobs) {
      const attempt = job.data?.attempt ?? 1;
      try {
        if (!handler) throw new Error(`No handler registered for "${name}"`);
        const context = { attempt, jobId: job.id };
        await withContext({ jobId: job.id }, () => handler(job.data?.payload, context));
      } catch (error) {
        const delay = retryDelayAfter(attempt);
        if (delay === null) {
          this.logger.error(
            `Job ${name} ${job.id} failed on its last attempt: ${describeError(error)}`,
          );
          throw error;
        }
        this.logger.warn(
          `Job ${name} ${job.id} failed on attempt ${attempt}; retrying in ${delay}s: ${describeError(error)}`,
        );
        await this.send(
          name,
          { payload: job.data?.payload, attempt: attempt + 1 },
          { delaySeconds: delay },
        );
      }
    }
  }

  private getBoss(): Promise<Boss> {
    if (this.boss) return Promise.resolve(this.boss);
    this.starting ??= this.start().catch((error) => {
      this.starting = undefined;
      throw error;
    });
    return this.starting;
  }

  private async start(): Promise<Boss> {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PgBoss } = require('pg-boss') as {
      PgBoss: new (options: Record<string, unknown>) => Boss;
    };
    // Creating a schema takes rights on the whole database, which the API's own
    // login does not have: `scripts/db-roles.sql` makes this one beforehand.
    const [{ exists }] = await this.dataSource.query(`SELECT to_regnamespace($1) IS NOT NULL AS "exists"`, [SCHEMA]);
    const boss = new PgBoss({
      createSchema: !exists,
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT ?? 5432),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl: resolveDbSsl(),
      schema: SCHEMA,
      application_name: 'lens-music-jobs',
      max: 4,
    });
    boss.on('error', (error) =>
      this.logger.error(`Job queue error: ${describeError(error)}`),
    );
    await boss.start();
    for (const name of this.handlers.keys()) {
      await boss.createQueue(name);
    }
    this.boss = boss;
    return boss;
  }
}
