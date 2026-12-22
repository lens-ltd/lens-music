import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { JOB_QUEUE, JobQueue } from './job-queue';

@Controller('jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class QueueController {
  constructor(@Inject(JOB_QUEUE) private readonly queue: JobQueue) {}

  /** Jobs that used every attempt, for operations to look at. */
  @Get('failed')
  @Permissions(PERMISSIONS.MANAGE_ALL_RELEASES)
  async listFailed(@Query('limit') limit?: string) {
    const jobs = await this.queue.listFailed(limit ? Number(limit) : undefined);
    return { message: 'Failed jobs fetched successfully', data: jobs };
  }
}
