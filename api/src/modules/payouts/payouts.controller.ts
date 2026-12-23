import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { UUID } from '../../types/common.types';
import { Audited } from '../audit/audited.decorator';
import { RateLimit } from '../rate-limit/rate-limits';
import { ApprovePayoutDto, ClosePayoutDto, ListPayoutsQueryDto, PaidPayoutDto, RequestPayoutDto } from './dto/payouts.dto';
import { PayoutsService } from './payouts.service';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get('workspaces/:id/payouts')
  @Permissions(PERMISSIONS.READ_EARNINGS)
  async ofWorkspace(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return { message: 'Payouts fetched successfully', data: await this.payouts.ofWorkspace(id as UUID, user) };
  }

  @Post('workspaces/:id/payouts')
  @RateLimit('ownCredentials')
  @Permissions(PERMISSIONS.READ_EARNINGS)
  async request(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RequestPayoutDto, @CurrentUser() user: AuthUser) {
    return { message: 'Payout requested', data: await this.payouts.request(id as UUID, dto, user) };
  }

  @Post('workspaces/:id/payouts/:payoutId/cancel')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.READ_EARNINGS)
  @Audited('payout', 'payoutId')
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('payoutId', ParseUUIDPipe) payoutId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return { message: 'Payout cancelled', data: await this.payouts.cancel(id as UUID, payoutId as UUID, user) };
  }

  @Get('payouts')
  @Permissions(PERMISSIONS.MANAGE_PAYOUTS)
  async list(@Query() query: ListPayoutsQueryDto, @CurrentUser() user: AuthUser) {
    return { message: 'Payouts fetched successfully', data: await this.payouts.list(query, user) };
  }

  @Post('payouts/:id/approve')
  @HttpCode(HttpStatus.OK)
  @RateLimit('ownCredentials')
  @Permissions(PERMISSIONS.MANAGE_PAYOUTS)
  @Audited('payout')
  async approve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ApprovePayoutDto, @CurrentUser() user: AuthUser) {
    await this.payouts.approve(id as UUID, dto, user);
    return { message: 'Payout approved' };
  }

  @Post('payouts/:id/decline')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_PAYOUTS)
  @Audited('payout')
  async decline(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ClosePayoutDto, @CurrentUser() user: AuthUser) {
    await this.payouts.decline(id as UUID, dto.reason, user);
    return { message: 'Payout declined' };
  }

  /** The money was sent outside Lens Music. */
  @Post('payouts/:id/paid')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_PAYOUTS)
  @Audited('payout')
  async paid(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PaidPayoutDto, @CurrentUser() user: AuthUser) {
    await this.payouts.markPaid(id as UUID, dto.reference, user);
    return { message: 'Payout marked as paid' };
  }

  @Post('payouts/:id/fail')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_PAYOUTS)
  @Audited('payout')
  async fail(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ClosePayoutDto, @CurrentUser() user: AuthUser) {
    await this.payouts.markFailed(id as UUID, dto.reason, user);
    return { message: 'The money is back in the balance' };
  }
}
