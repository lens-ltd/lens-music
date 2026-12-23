import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UUID } from '../../types/common.types';
import { RateLimit } from '../rate-limit/rate-limits';
import { AccountDeletionService } from './account-deletion.service';
import { AccountExportService } from './account-export.service';
import { ExportAccountDto, RequestDeletionDto } from './dto/account.dto';

/** The signed-in user's own account (ACCT-6). */
@Controller('account')
@UseGuards(JwtAuthGuard)
export class AccountController {
  constructor(
    private readonly deletion: AccountDeletionService,
    private readonly exports: AccountExportService,
  ) {}

  @Post('export')
  @RateLimit('ownCredentials')
  @HttpCode(HttpStatus.OK)
  @Public('any signed-in user takes a copy of their own data')
  async export(@Body() dto: ExportAccountDto, @CurrentUser() user: AuthUser) {
    return { message: 'Your data is ready.', data: await this.exports.export(user.id as UUID, dto) };
  }

  @Get('deletion')
  @Public('any signed-in user deletes their own account')
  async deletionStatus(@CurrentUser() user: AuthUser) {
    return { message: 'Account retrieved.', data: await this.deletion.status(user.id as UUID) };
  }

  @Post('deletion')
  @RateLimit('ownCredentials')
  @HttpCode(HttpStatus.OK)
  @Public('any signed-in user deletes their own account')
  async requestDeletion(@Body() dto: RequestDeletionDto, @CurrentUser() user: AuthUser, @Req() request: Request) {
    const data = await this.deletion.request(user.id as UUID, dto, request.headers['user-agent']);
    return { message: 'Your account will be deleted. You can still cancel.', data };
  }

  @Delete('deletion')
  @Public('any signed-in user keeps their own account')
  async cancelDeletion(@CurrentUser() user: AuthUser, @Req() request: Request) {
    const data = await this.deletion.cancel(user.id as UUID, request.headers['user-agent']);
    return { message: 'Your account will not be deleted.', data };
  }
}
