import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import logger from './utils/logger';

/** Requests slower than this are logged, to tell a slow query from a cold start (FIX-7). */
const SLOW_REQUEST_MS = 1000;

const requestTiming = (req: Request, res: Response, next: NextFunction): void => {
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    if (durationMs >= SLOW_REQUEST_MS) {
      logger.warn(
        { method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, durationMs: Math.round(durationMs) },
        'Slow request',
      );
    }
  });
  next();
};

/**
 * Global app configuration shared by `main.ts` and the e2e test app, so tests
 * exercise the same prefix, validation and error shape as production.
 */
export const configureApp = (app: INestApplication): INestApplication => {
  app.setGlobalPrefix('api');
  app.enableCors();
  app.use(requestTiming);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: false,
    })
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  return app;
};
