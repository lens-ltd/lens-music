import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { IsBoolean, IsEnum } from 'class-validator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UUID } from '../../types/common.types';
import { NotAudited } from '../audit/audited.decorator';
import { NotificationEvent } from './notification-events';
import { NotificationsService } from './notifications.service';

export class NotificationSettingDto {
  @IsEnum(NotificationEvent) event!: NotificationEvent;
  @IsBoolean() email!: boolean;
}

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('settings')
  @Public('any signed-in user chooses their own emails')
  async settings(@CurrentUser() user: AuthUser) {
    return { message: 'Notification settings fetched successfully', data: await this.notifications.settings(user.id as UUID) };
  }

  @Put('settings')
  @Public('any signed-in user chooses their own emails')
  @NotAudited()
  async set(@Body() dto: NotificationSettingDto, @CurrentUser() user: AuthUser) {
    return { message: 'Saved', data: await this.notifications.set(user.id as UUID, dto) };
  }
}
