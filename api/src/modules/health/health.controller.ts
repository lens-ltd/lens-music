import { Controller, Get, Header, HttpStatus, Inject, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { Public } from '../../common/decorators/permissions.decorator';
import { JOB_QUEUE, JobQueue } from '../queue/job-queue';

/** A check that takes longer is a failed one. */
const DATABASE_TIMEOUT_MS = 2000;

/** For the host and for monitoring (OPS-6). They say what is wrong, never why: anyone can ask. */
@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
  ) {}

  /** The process answers. The host's own check: it restarts what fails it. */
  @Get()
  @Public('the host checks that the API runs')
  @Header('Cache-Control', 'no-store')
  alive() {
    return { status: 'ok' };
  }

  /** Everything the API needs answers too. */
  @Get('ready')
  @Public('monitoring checks that the API can work')
  @Header('Cache-Control', 'no-store')
  async ready(@Res({ passthrough: true }) response: Response) {
    const database = await this.databaseAnswers();
    const queue = this.queue.isRunning();
    if (!database || !queue) response.status(HttpStatus.SERVICE_UNAVAILABLE);
    const state = (ok: boolean) => (ok ? 'ok' : 'unavailable');
    return { status: state(database && queue), database: state(database), queue: state(queue) };
  }

  private async databaseAnswers(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const tooLate = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), DATABASE_TIMEOUT_MS);
    });
    const answer = this.dataSource.query('SELECT 1').then(() => true, () => false);
    try {
      return await Promise.race([answer, tooLate]);
    } finally {
      clearTimeout(timer);
    }
  }
}
