import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsOptional } from 'class-validator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from './security-events.service';

export class SecurityEventsQueryDto extends PaginationQueryDto {
  size = 25;
  @IsOptional() @IsEnum(SecurityEventKind) kind?: SecurityEventKind;
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
}

@Controller('security-events')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SecurityEventsController {
  constructor(private readonly events: SecurityEventsService) {}

  @Get()
  @Permissions(PERMISSIONS.READ_AUDIT_LOG)
  async list(@Query() query: SecurityEventsQueryDto) {
    return { message: 'Security events fetched successfully', data: await this.events.list(query) };
  }
}
