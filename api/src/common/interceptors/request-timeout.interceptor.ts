import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  ServiceUnavailableException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';

export const REQUEST_TIMEOUT_MS = 30_000;
const LONG_RUNNING_KEY = 'longRunning';

/** For an endpoint that waits on a file being sent or stored. */
export const LongRunning = () => SetMetadata(LONG_RUNNING_KEY, true);

/**
 * Answers after 30 seconds even when the work has not finished. A download is
 * not cut off: its handler returns as soon as the file starts.
 */
@Injectable()
export class RequestTimeoutInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly limitMs = REQUEST_TIMEOUT_MS,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (this.reflector.get<boolean>(LONG_RUNNING_KEY, context.getHandler())) return next.handle();
    return next.handle().pipe(
      timeout(this.limitMs),
      catchError((error) =>
        throwError(() =>
          error instanceof TimeoutError
            ? new ServiceUnavailableException('This is taking too long. Please try again.')
            : error,
        ),
      ),
    );
  }
}
