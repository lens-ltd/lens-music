import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AnyPermission, Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  VERIFICATION_CLAIM_MINUTES,
  VERIFICATION_REASONS,
} from '../../constants/contributor.constants';
import { PERMISSIONS } from '../../constants/permission.constants';
import { Audited } from '../audit/audited.decorator';
import {
  DecideVerificationDto,
  RequestVerificationDto,
  VerificationQueueQueryDto,
} from './dto/verification.dto';
import { VerificationService } from './verification.service';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class VerificationController {
  constructor(private readonly verification: VerificationService) {}

  /** Asks for a contributor to be verified, with evidence. */
  @Post('contributors/:id/request-verification')
  @Permissions(PERMISSIONS.UPDATE_CONTRIBUTOR)
  @Audited('contributor')
  async request(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestVerificationDto,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.verification.request(id, dto, user);
    return { message: 'Verification requested successfully', data };
  }

  /** Every ask made for a contributor and how each ended. */
  @Get('contributors/:id/verification-requests')
  @AnyPermission(PERMISSIONS.READ_CONTRIBUTOR, PERMISSIONS.VERIFY_CONTRIBUTOR)
  async history(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const data = await this.verification.history(id, user);
    return { message: 'Verification history fetched successfully', data };
  }

  @Get('verification-requests')
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  async queue(@Query() query: VerificationQueueQueryDto) {
    const data = await this.verification.queue({
      page: query.page ?? 0,
      size: query.size ?? 10,
      status: query.status,
    });
    return { message: 'Verification queue fetched successfully', data };
  }

  /** The reasons a decision can carry, and how long a claim holds. */
  @Get('verification-requests/reasons')
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  reasons() {
    return {
      message: 'Verification reasons fetched successfully',
      data: { reasons: VERIFICATION_REASONS, claimMinutes: VERIFICATION_CLAIM_MINUTES },
    };
  }

  @Get('verification-requests/:id')
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  async detail(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.verification.detail(id);
    return { message: 'Verification request fetched successfully', data };
  }

  @Post('verification-requests/:id/claim')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  @Audited('verification')
  async claim(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const data = await this.verification.claim(id, user);
    return { message: 'Request claimed', data };
  }

  @Post('verification-requests/:id/release')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  @Audited('verification')
  async release(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const data = await this.verification.release(id, user);
    return { message: 'Request released', data };
  }

  @Post('verification-requests/:id/decision')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  @Audited('verification')
  async decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideVerificationDto,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.verification.decide(id, dto, user);
    return { message: 'Decision recorded', data };
  }
}
