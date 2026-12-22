import { Global, Module } from '@nestjs/common';
import { InlineJobQueue } from './inline-job-queue';
import { JOB_QUEUE } from './job-queue';
import { PgBossJobQueue } from './pg-boss-job-queue';
import { QueueController } from './queue.controller';

/**
 * Tests run jobs inline; every other environment uses pg-boss on the
 * application database.
 */
const jobQueueProvider = {
  provide: JOB_QUEUE,
  useClass: process.env.NODE_ENV === 'test' ? InlineJobQueue : PgBossJobQueue,
};

@Global()
@Module({
  controllers: [QueueController],
  providers: [jobQueueProvider],
  exports: [JOB_QUEUE],
})
export class QueueModule {}
