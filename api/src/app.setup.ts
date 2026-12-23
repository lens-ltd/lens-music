import { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { RequestTimeoutInterceptor } from './common/interceptors/request-timeout.interceptor';
import { FrameworkLogger } from './common/framework-logger';
import { REQUEST_ID_HEADER, requestId } from './common/request-id';
import { RequestValidationPipe } from './common/pipes/request-validation.pipe';
import { corsOrigins, trustedProxyHops } from './config/http.config';
import { WORKSPACE_HEADER } from './constants/workspace.constants';
import logger from './utils/logger';

/** Requests slower than this are logged, to tell a slow query from a cold start (FIX-7). */
const SLOW_REQUEST_MS = 1000;

/** Room for the longest synced lyrics; files go through their own upload routes. */
const MAX_JSON_BODY = '1mb';

const requestTiming = (req: Request, res: Response, next: NextFunction): void => {
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    if (durationMs >= SLOW_REQUEST_MS) {
      logger.warn(
        // The pattern, not the address: an address can hold an id or a secret.
        { method: req.method, route: (req.route as { path?: string } | undefined)?.path ?? 'unknown', status: res.statusCode, durationMs: Math.round(durationMs) },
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
  app.useLogger(new FrameworkLogger());
  app.setGlobalPrefix('api');
  const express = app as NestExpressApplication;
  // Before anything reads `request.ip`: the rate limits and the audit log do.
  express.set('trust proxy', trustedProxyHops());
  // First, so that every answer has one, refusals included.
  app.use(requestId);
  // Also turns `x-powered-by` off.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      strictTransportSecurity: { maxAge: 365 * 24 * 60 * 60 },
    }),
  );
  app.enableCors({
    origin: corsOrigins(),
    allowedHeaders: ['authorization', 'content-type', WORKSPACE_HEADER],
    exposedHeaders: ['Retry-After', REQUEST_ID_HEADER],
    // The refresh cookie, which only `/api/auth` is sent.
    credentials: true,
    maxAge: 600,
  });
  app.use(requestTiming);
  express.useBodyParser('json', { limit: MAX_JSON_BODY });
  app.useGlobalPipes(new RequestValidationPipe());
  app.useGlobalInterceptors(new RequestTimeoutInterceptor(app.get(Reflector)));
  app.useGlobalFilters(new HttpExceptionFilter());
  return app;
};
