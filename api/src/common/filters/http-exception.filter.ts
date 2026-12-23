import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { AppError } from '../../helpers/errors.helper';
import logger from '../../utils/logger';
import { REQUEST_ID_HEADER } from '../request-id';
import { loggableError } from '../safe-log';

const UNREADABLE = 'This request could not be read';

interface Answer {
  status: number;
  message: string;
  errorCode: string;
}

/** Database refusals that come from what was sent, by Postgres error code. */
const DATABASE_REFUSALS: Record<string, Answer> = {
  // unique_violation, exclusion_violation
  '23505': { status: HttpStatus.CONFLICT, message: 'This is already in use', errorCode: 'ALREADY_EXISTS' },
  '23P01': { status: HttpStatus.CONFLICT, message: 'This is already in use', errorCode: 'ALREADY_EXISTS' },
  // foreign_key_violation
  '23503': {
    status: HttpStatus.CONFLICT,
    message: 'This is linked to a record that is missing or still in use',
    errorCode: 'LINKED_RECORD',
  },
};

/**
 * Missing or refused values, and values of the wrong kind or size: the class of
 * the code says so (22 data exception, 23 integrity constraint violation).
 */
const INVALID_VALUE: Answer = {
  status: HttpStatus.BAD_REQUEST,
  message: 'One of the values sent is missing or not valid',
  errorCode: 'INVALID_VALUE',
};

const databaseRefusal = (exception: unknown): Answer | undefined => {
  if (!(exception instanceof QueryFailedError)) return undefined;
  const code = String((exception.driverError as unknown as { code?: unknown })?.code ?? '');
  return DATABASE_REFUSALS[code] ?? (/^2[23]/.test(code) ? INVALID_VALUE : undefined);
};

/**
 * Turns anything thrown into an answer. Only text written for the caller is
 * sent; what an unknown error says goes to the log, under the same request id.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = String(response.getHeader(REQUEST_ID_HEADER) ?? '');

    const logFailure = (level: 'warn' | 'error', message: string) =>
      logger[level](
        {
          module: 'HttpExceptionFilter',
          requestId,
          method: request.method,
          route: (request.route as { path?: string } | undefined)?.path ?? 'unknown',
          err: loggableError(exception),
        },
        message,
      );

    // A file that broke off half-way: the answer has begun, so it can only end.
    if (response.headersSent) {
      logFailure('error', 'Failed after the answer had begun');
      response.destroy();
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      // Refused before any route was found, in the framework's own words.
      if (status === 400 && !request.route) return response.status(status).json({ message: UNREADABLE });
      if (status >= 500) logFailure('error', 'Request failed');
      const payload = exception.getResponse();
      return response.status(status).json(
        typeof payload === 'string' ? { message: payload } : payload,
      );
    }

    if (exception instanceof AppError) {
      return response.status(exception.statusCode).json({
        message: exception.message,
        errorCode: exception.errorCode,
        ...(exception.data ? { data: exception.data } : {}),
      });
    }

    // Thrown before any handler: a body that is too large, cut short or in an
    // unknown encoding, or an address that cannot be read. The status says which.
    const refused = (exception as { status?: unknown; type?: unknown } | null) ?? {};
    if (
      (typeof refused.type === 'string' || exception instanceof URIError) &&
      Number(refused.status) >= 400 &&
      Number(refused.status) < 500
    ) {
      return response.status(Number(refused.status)).json({
        message: refused.status === HttpStatus.PAYLOAD_TOO_LARGE ? 'This request is too large' : UNREADABLE,
      });
    }

    const refusal = databaseRefusal(exception);
    if (refusal) {
      // A check before the write should have said this in better words.
      logFailure('warn', 'The database refused a value');
      return response.status(refusal.status).json({ message: refusal.message, errorCode: refusal.errorCode });
    }

    logFailure('error', 'Unknown error');
    return response
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json({ message: 'Something went wrong', errorCode: 'UNEXPECTED', requestId });
  }
}
