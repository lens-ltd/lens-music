import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { BeforeMfaSetup, Public } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RateLimit } from '../rate-limit/rate-limits';
import { MfaCodeDto, StartMfaDto, StopMfaDto } from './dto/mfa.dto';
import { MfaService } from './mfa.service';

/** The signed-in user's own two-step sign-in (SEC-12). */
@Controller('auth/mfa')
@UseGuards(JwtAuthGuard)
export class MfaController {
  constructor(private readonly mfa: MfaService) {}

  @Get()
  @Public('any signed-in user manages their own two-step sign-in')
  @BeforeMfaSetup()
  async status(@CurrentUser() user: AuthUser) {
    return { message: 'Two-step sign-in retrieved.', data: await this.mfa.status(user.id) };
  }

  @Post('setup')
  @RateLimit('ownCredentials')
  @HttpCode(HttpStatus.OK)
  @Public('any signed-in user manages their own two-step sign-in')
  @BeforeMfaSetup()
  async start(@Body() dto: StartMfaDto, @CurrentUser() user: AuthUser) {
    return { message: 'Scan the code with your app.', data: await this.mfa.start(user.id, dto.currentPassword) };
  }

  @Post('confirm')
  @RateLimit('ownCredentials')
  @HttpCode(HttpStatus.OK)
  @Public('any signed-in user manages their own two-step sign-in')
  @BeforeMfaSetup()
  async confirm(@Body() dto: MfaCodeDto, @CurrentUser() user: AuthUser, @Req() request: Request) {
    const recoveryCodes = await this.mfa.confirm(user.id, dto.code, request.headers['user-agent']);
    return { message: 'Two-step sign-in is on.', data: { recoveryCodes } };
  }

  @Post('disable')
  @RateLimit('ownCredentials')
  @HttpCode(HttpStatus.OK)
  @Public('any signed-in user manages their own two-step sign-in')
  async stop(@Body() dto: StopMfaDto, @CurrentUser() user: AuthUser, @Req() request: Request) {
    await this.mfa.stop(user.id, dto.currentPassword, dto.code, request.headers['user-agent']);
    return { message: 'Two-step sign-in is off.' };
  }

  @Post('recovery-codes')
  @RateLimit('ownCredentials')
  @HttpCode(HttpStatus.OK)
  @Public('any signed-in user manages their own two-step sign-in')
  async renewRecoveryCodes(@Body() dto: MfaCodeDto, @CurrentUser() user: AuthUser) {
    return {
      message: 'Your old recovery codes no longer work.',
      data: { recoveryCodes: await this.mfa.renewRecoveryCodes(user.id, dto.code) },
    };
  }
}
