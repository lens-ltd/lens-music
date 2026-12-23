import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { UUID } from '../../types/common.types';
import { EarningsService } from './earnings.service';

@Controller('workspaces/:id/earnings')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EarningsController {
  constructor(private readonly earnings: EarningsService) {}

  @Get()
  @Permissions(PERMISSIONS.READ_EARNINGS)
  async summary(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return { message: 'Earnings fetched successfully', data: await this.earnings.summary(id as UUID, user) };
  }

  @Get('history')
  @Permissions(PERMISSIONS.READ_EARNINGS)
  async history(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginationQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { message: 'History fetched successfully', data: await this.earnings.history(id as UUID, query, user) };
  }
}
