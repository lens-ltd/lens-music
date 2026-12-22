import { InlineJobQueue } from './inline-job-queue';
import {
  MAX_JOB_ATTEMPTS,
  RETRY_DELAYS_SECONDS,
  retryDelayAfter,
} from './job-queue';

describe('job queue', () => {
  it('waits one, five and thirty minutes, then four hours', () => {
    expect([1, 2, 3, 4].map(retryDelayAfter)).toEqual([60, 300, 1800, 14400]);
    expect(RETRY_DELAYS_SECONDS).toHaveLength(MAX_JOB_ATTEMPTS - 1);
  });

  it('stops after the fifth attempt', () => {
    expect(retryDelayAfter(MAX_JOB_ATTEMPTS)).toBeNull();
    expect(retryDelayAfter(MAX_JOB_ATTEMPTS + 1)).toBeNull();
  });

  it('runs an inline job before enqueue resolves', async () => {
    const queue = new InlineJobQueue();
    const seen: unknown[] = [];
    queue.register<{ id: number }>('probe', async (payload, context) => {
      seen.push([payload.id, context.attempt]);
    });
    await queue.enqueue('probe', { id: 7 });
    expect(seen).toEqual([[7, 1]]);
    expect(await queue.listFailed()).toEqual([]);
  });

  it('records an inline job that throws', async () => {
    const queue = new InlineJobQueue();
    queue.register('probe', async () => {
      throw new Error('no audio');
    });
    await queue.enqueue('probe', { id: 1 });
    const failed = await queue.listFailed();
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({ name: 'probe', error: 'no audio', attempts: 1 });
  });
});
