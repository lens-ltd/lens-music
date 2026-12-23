import { randomBytes } from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * Names the request in its answer and in the log, so a report from a user leads
 * to the log line. Ours alone: one sent by the caller is ignored.
 */
export const requestId = (_req: Request, res: Response, next: NextFunction): void => {
  res.setHeader(REQUEST_ID_HEADER, randomBytes(6).toString('hex'));
  next();
};
