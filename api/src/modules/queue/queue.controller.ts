import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { JOB_QUEUE, JobQueue } from './job-queue';

class ListFailedJobsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

@Controller('jobs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class QueueController {
  constructor(@Inject(JOB_QUEUE) private readonly queue: JobQueue) {}

  /** Jobs that used every attempt, for operations to look at. */
  @Get('failed')
  @Permissions(PERMISSIONS.MANAGE_ALL_RELEASES)
  async listFailed(@Query() { limit }: ListFailedJobsQueryDto) {
    const jobs = await this.queue.listFailed(limit);
    return { message: 'Failed jobs fetched successfully', data: jobs };
  }
}
