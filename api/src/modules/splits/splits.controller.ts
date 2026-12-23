import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions, Public } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { UUID } from '../../types/common.types';
import { RateLimit } from '../rate-limit/rate-limits';
import { AnswerSplitDto, ProposeSplitDto } from './dto/splits.dto';
import { SplitsService } from './splits.service';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SplitsController {
  constructor(private readonly splits: SplitsService) {}

  @Get('tracks/:trackId/splits')
  @Permissions(PERMISSIONS.READ_EARNINGS)
  async list(@Param('trackId', ParseUUIDPipe) trackId: string, @CurrentUser() user: AuthUser) {
    return { message: 'Splits fetched successfully', data: await this.splits.list(trackId as UUID, user) };
  }

  @Post('tracks/:trackId/splits')
  @RateLimit('splitRequest')
  @Permissions(PERMISSIONS.READ_EARNINGS, PERMISSIONS.UPDATE_TRACK)
  async propose(
    @Param('trackId', ParseUUIDPipe) trackId: string,
    @Body() dto: ProposeSplitDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { message: 'Split sent', data: await this.splits.propose(trackId as UUID, dto, user) };
  }

  @Delete('tracks/:trackId/splits/waiting')
  @Permissions(PERMISSIONS.READ_EARNINGS, PERMISSIONS.UPDATE_TRACK)
  async withdraw(@Param('trackId', ParseUUIDPipe) trackId: string, @CurrentUser() user: AuthUser) {
    return { message: 'Split withdrawn', data: await this.splits.withdraw(trackId as UUID, user) };
  }

  @Get('splits')
  @Public('any signed-in user; only what was sent to their own address')
  async mine(@CurrentUser() user: AuthUser) {
    return { message: 'Splits fetched successfully', data: await this.splits.mine(user) };
  }

  @Post('splits/:shareId/answer')
  @HttpCode(HttpStatus.OK)
  @Public('any signed-in user; only what was sent to their own address')
  async answer(
    @Param('shareId', ParseUUIDPipe) shareId: string,
    @Body() dto: AnswerSplitDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { message: 'Answer saved', data: await this.splits.answer(shareId as UUID, dto.accept, user) };
  }
}
