import { Injectable, Logger } from '@nestjs/common';
import {
  describeError,
  EnqueueOptions,
  FailedJob,
  JobHandler,
  JobQueue,
} from './job-queue';

/**
 * Runs each job at once, in the caller's process, with no retries. Used in
 * tests so a test sees the job's effect as soon as `enqueue` resolves.
 */
@Injectable()
export class InlineJobQueue implements JobQueue {
  private readonly logger = new Logger(InlineJobQueue.name);
  private readonly handlers = new Map<string, JobHandler<unknown>>();
  private readonly failed: FailedJob[] = [];
  private sequence = 0;

  register<TPayload>(name: string, handler: JobHandler<TPayload>): void {
    this.handlers.set(name, handler as JobHandler<unknown>);
  }

  /** Never runs on its own here; a test calls the job itself. */
  registerRecurring(name: string, _cron: string, handler: JobHandler<unknown>): void {
    this.handlers.set(name, handler);
  }

  async enqueue<TPayload extends object>(
    name: string,
    payload: TPayload,
    _options?: EnqueueOptions,
  ): Promise<string | null> {
    const id = `inline-${++this.sequence}`;
    const handler = this.handlers.get(name);
    if (!handler) {
      this.logger.warn(`No handler registered for job "${name}"`);
      return id;
    }
    try {
      await handler(payload, { attempt: 1, jobId: id });
    } catch (error) {
      this.failed.unshift({
        id,
        name,
        payload,
        attempts: 1,
        error: describeError(error),
        failedAt: new Date().toISOString(),
      });
    }
    return id;
  }

  isRunning(): boolean {
    return true;
  }

  async listFailed(limit = 50): Promise<FailedJob[]> {
    return this.failed.slice(0, limit);
  }
}
