import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { firstValueFrom, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { LongRunning, RequestTimeoutInterceptor } from './request-timeout.interceptor';

class Routes {
  quick() {}
  @LongRunning()
  upload() {}
}

const run = (handler: () => void) =>
  firstValueFrom(
    new RequestTimeoutInterceptor(new Reflector(), 10).intercept(
      { getHandler: () => handler } as unknown as ExecutionContext,
      { handle: () => of('done').pipe(delay(40)) },
    ),
  );

describe('RequestTimeoutInterceptor', () => {
  it('answers 503 when a request takes too long', async () => {
    await expect(run(Routes.prototype.quick)).rejects.toMatchObject({ status: 503 });
  });
  it('waits for an upload', async () => {
    await expect(run(Routes.prototype.upload)).resolves.toBe('done');
  });
});
