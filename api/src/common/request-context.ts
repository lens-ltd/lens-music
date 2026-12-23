import { AsyncLocalStorage } from 'async_hooks';

/** What the code is busy with, so each log line can say it. */
export interface WorkContext {
  requestId?: string;
  jobId?: string;
}

const storage = new AsyncLocalStorage<WorkContext>();

/** Runs `work`, and everything it starts, under these ids. */
export const withContext = <T>(context: WorkContext, work: () => T): T => storage.run(context, work);

export const currentContext = (): WorkContext => storage.getStore() ?? {};
