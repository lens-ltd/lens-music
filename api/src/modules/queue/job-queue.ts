/**
 * The queue the rest of the API talks to (OPS-7). Delivery, audio probing and
 * anything else that must survive a restart goes through this interface, so the
 * engine behind it (pg-boss today) can change without touching callers.
 */
export const JOB_QUEUE = Symbol('JOB_QUEUE');

export type JobHandler<TPayload> = (
  payload: TPayload,
  context: { attempt: number; jobId: string },
) => Promise<void>;

export interface EnqueueOptions {
  /** Do not start before this many seconds from now. */
  delaySeconds?: number;
  /**
   * Jobs with the same key do not pile up: while one is waiting, a second
   * enqueue with that key is dropped.
   */
  dedupeKey?: string;
}

export interface FailedJob {
  id: string;
  name: string;
  payload: unknown;
  attempts: number;
  error: string | null;
  failedAt: string | null;
}

export interface JobQueue {
  /** Registers the one handler for a job name. Call it from `onModuleInit`. */
  register<TPayload>(name: string, handler: JobHandler<TPayload>): void;
  /** Runs a job on a cron schedule (UTC), once per run however many processes there are. */
  registerRecurring(name: string, cron: string, handler: JobHandler<unknown>): void;
  enqueue<TPayload extends object>(
    name: string,
    payload: TPayload,
    options?: EnqueueOptions,
  ): Promise<string | null>;
  /** Jobs that used every attempt, newest first. */
  listFailed(limit?: number): Promise<FailedJob[]>;
  /** Whether jobs are being worked right now. */
  isRunning(): boolean;
}

/** Attempts per job, the first run included. */
export const MAX_JOB_ATTEMPTS = 5;

/**
 * Seconds to wait before attempt 2, 3, 4 and 5: one minute, five minutes,
 * thirty minutes, then four hours.
 */
export const RETRY_DELAYS_SECONDS = [60, 300, 1800, 14400] as const;

/** The wait before the next attempt, or null when none is left. */
export function retryDelayAfter(attempt: number): number | null {
  if (attempt >= MAX_JOB_ATTEMPTS) return null;
  return RETRY_DELAYS_SECONDS[
    Math.min(attempt - 1, RETRY_DELAYS_SECONDS.length - 1)
  ];
}

export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === 'string' ? error : JSON.stringify(error);
}
