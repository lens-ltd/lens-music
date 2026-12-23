import { Body, Controller, Get, HttpCode, HttpStatus, Put, UseGuards } from '@nestjs/common';
import { IsBoolean, IsEnum, IsISO8601, MaxLength } from 'class-validator';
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

export class MarkReadDto {
  /** When the newest one that was shown came in. */
  @IsISO8601({ strict: true }) @MaxLength(40) until!: string;
}

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Public('any signed-in user reads what is under their own bell')
  async list(@CurrentUser() user: AuthUser) {
    return { message: 'Notifications fetched successfully', data: await this.notifications.list(user.id as UUID) };
  }

  @Put('read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Public('any signed-in user marks their own notifications as read')
  @NotAudited()
  async markRead(@Body() dto: MarkReadDto, @CurrentUser() user: AuthUser) {
    await this.notifications.markRead(user.id as UUID, new Date(dto.until));
  }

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
