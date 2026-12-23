import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { validateEmail } from '../../helpers/validations.helper';
import { AuthService, SignedIn } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { BeforeMfaSetup, BeforePasswordChange, Permissions, Public } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../constants/permission.constants';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateUserInvitationDto } from './dto/create-user-invitation.dto';
import { CreateBulkUserInvitationDto } from './dto/create-bulk-user-invitation.dto';
import { ListInvitationsQueryDto } from './dto/list-invitations-query.dto';
import { CompleteUserInvitationDto } from './dto/complete-user-invitation.dto';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { ConfirmPasswordResetDto } from './dto/confirm-password-reset.dto';
import { RequestUserInvitationDto } from './dto/request-user-invitation.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { MfaSignInDto } from './dto/mfa.dto';
import { CheckLinkDto } from './dto/check-link.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { SessionEndReason } from '../../entities/session.entity';
import { SessionClient, SessionsService } from '../access/sessions.service';
import { OwnSiteGuard } from '../../common/guards/own-site.guard';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './refresh-cookie';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { RateLimit } from '../rate-limit/rate-limits';
import { Audited, NotAudited } from '../audit/audited.decorator';

const clientOf = (request: Request): SessionClient => ({
  ip: request.ip,
  userAgent: request.headers['user-agent'],
});

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionsService,
  ) {}

  private answer({ refreshToken, ...rest }: SignedIn, response: Response) {
    setRefreshCookie(response, refreshToken);
    return rest;
  }

  @Post('login')
  @RateLimit('signIn')
  @HttpCode(HttpStatus.OK)
  @Public('signing in')
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const signedIn = await this.authService.login({ ...dto, ...clientOf(request) });
    if ('challenge' in signedIn) {
      return { message: 'Enter the code from your app.', data: { mfaRequired: true, challenge: signedIn.challenge } };
    }

    return {
      message: 'You have logged in successfully!',
      data: this.answer(signedIn, response),
    };
  }

  /** The second step, for someone who uses an authenticator app. */
  @Post('login/code')
  @RateLimit('signIn')
  @HttpCode(HttpStatus.OK)
  @Public('signing in')
  async loginWithCode(
    @Body() dto: MfaSignInDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const signedIn = await this.authService.loginWithCode({ ...dto, ...clientOf(request) });
    return { message: 'You have logged in successfully!', data: this.answer(signedIn, response) };
  }

  @Post('refresh')
  @NotAudited()
  @HttpCode(HttpStatus.OK)
  @UseGuards(OwnSiteGuard)
  @Public('the refresh cookie is the proof')
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    try {
      const signedIn = await this.authService.refresh(readRefreshCookie(request), clientOf(request));
      return { message: 'Session renewed.', data: this.answer(signedIn, response) };
    } catch (error) {
      if (error instanceof UnauthorizedException) clearRefreshCookie(response);
      throw error;
    }
  }

  @Post('logout')
  @NotAudited()
  @HttpCode(HttpStatus.OK)
  @UseGuards(OwnSiteGuard)
  @Public('the refresh cookie says which session ends')
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.sessions.signOut(readRefreshCookie(request));
    clearRefreshCookie(response);
    return { message: 'You are signed out.' };
  }

  @Post('register')
  @RateLimit('signUp', 'emailLinkPerAddress')
  @HttpCode(HttpStatus.OK)
  @Public('open sign-up')
  async register(@Body() dto: RegisterDto) {
    const { error } = validateEmail(dto.email);
    if (error) throw new BadRequestException(error.message);

    await this.authService.register(dto);
    return { message: 'We sent you an email. Open the link in it to continue.' };
  }

  @Post('invitations')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.CREATE_INVITATION)
  @Audited('invitation')
  async createInvitation(
    @Body() dto: CreateUserInvitationDto,
    @CurrentUser() user: { id: string },
  ) {
    const { error } = validateEmail(dto.email);
    if (error) throw new BadRequestException(error.message);

    const invitation = await this.authService.createInvitation(
      dto.email,
      user?.id,
      dto.roleIds ?? [],
    );

    return {
      message: 'Invitation created successfully.',
      data: {
        id: invitation.id,
        email: invitation.email,
        expiresAt: invitation.expiresAt,
        status: invitation.status,
      },
    };
  }

  @Post('invitations/request')
  @RateLimit('signUp')
  @HttpCode(HttpStatus.OK)
  @Public('asking for an invitation')
  async requestInvitation(@Body() dto: RequestUserInvitationDto) {
    const { error } = validateEmail(dto.email);
    if (error) throw new BadRequestException(error.message);

    await this.authService.requestInvitation(dto);

    return {
      message:
        'If your request can be approved, you will receive an invitation email shortly.',
    };
  }

  @Post('invitations/bulk')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.CREATE_INVITATION)
  async createBulkInvitations(
    @Body() dto: CreateBulkUserInvitationDto,
    @CurrentUser() user: { id: string },
  ) {
    const result = await this.authService.createBulkInvitations(dto.emails, user?.id);
    return {
      message: `${result.succeeded.length} invitation(s) sent successfully.`,
      data: result,
    };
  }

  @Get('invitations')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.READ_INVITATION)
  async listInvitations(@Query() query: ListInvitationsQueryDto) {
    const data = await this.authService.listInvitations({
      page: query.page ?? 0,
      size: query.size ?? 10,
      status: query.status,
    });
    return {
      message: 'Invitations retrieved.',
      data,
    };
  }

  @Post('invitations/check')
  @NotAudited()
  @HttpCode(HttpStatus.OK)
  @RateLimit('tokenCheck')
  @Public('the invitation link is the proof')
  async checkInvitation(@Body() { token }: CheckLinkDto) {
    const invitation = await this.authService.getInvitationByToken(token);

    return {
      message: 'Invitation is valid.',
      data: {
        email: invitation.email,
        expiresAt: invitation.expiresAt,
      },
    };
  }

  @Post('invitations/complete')
  @RateLimit('tokenCheck')
  @HttpCode(HttpStatus.OK)
  @Public('the invitation link is the proof')
  async completeInvitation(
    @Body() dto: CompleteUserInvitationDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const signedIn = await this.authService.completeInvitation({ ...dto, ...clientOf(request) });

    return {
      message: 'Your account has been created successfully!',
      data: this.answer(signedIn, response),
    };
  }

  /** Who is signed in, the roles they hold and what those allow right now. */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @Public('any signed-in user reads their own session')
  @BeforePasswordChange()
  @BeforeMfaSetup()
  async me(@CurrentUser() user: { id: string }) {
    const me = await this.authService.me(user.id);
    const { roles, permissions, workspaces, ...rest } = me;
    return {
      message: 'Session fetched successfully.',
      data: { user: rest, roles, permissions, workspaces },
    };
  }

  @Post('password')
  @RateLimit('ownCredentials')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @Public('any signed-in user changes their own password')
  @BeforePasswordChange()
  @BeforeMfaSetup()
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() user: AuthUser,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const signedIn = await this.authService.changePassword(user.id, dto, clientOf(request));
    return { message: 'Your password has been changed.', data: this.answer(signedIn, response) };
  }

  /** Where the signed-in user is signed in. */
  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  @Public('any signed-in user sees their own sessions')
  async listSessions(@CurrentUser() user: AuthUser) {
    return { message: 'Sessions retrieved.', data: await this.sessions.list(user.id, user.sessionId) };
  }

  @Delete('sessions/:id')
  @UseGuards(JwtAuthGuard)
  @Public('any signed-in user ends their own sessions')
  async endSession(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    if (!(await this.sessions.end(user.id, id, SessionEndReason.ENDED_BY_USER))) {
      throw new NotFoundException('Session not found');
    }
    return { message: 'That device is signed out.' };
  }

  @Delete('sessions')
  @UseGuards(JwtAuthGuard)
  @Public('any signed-in user ends their own sessions')
  async endOtherSessions(@CurrentUser() user: AuthUser) {
    await this.sessions.endAll(user.id, SessionEndReason.ENDED_BY_USER, { except: user.sessionId });
    return { message: 'Your other devices are signed out.' };
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.UPDATE_OWN_PROFILE)
  async updateProfile(
    @Body() dto: UpdateProfileDto,
    @CurrentUser() user: AuthUser,
    @Req() request: Request,
  ) {
    const session = await this.authService.updateProfile(user, dto, clientOf(request));
    return {
      message: 'Profile updated successfully.',
      data: session,
    };
  }

  @Post('invitations/:id/revoke')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.REVOKE_INVITATION)
  @Audited('invitation')
  async revokeInvitation(@Param('id', ParseUUIDPipe) id: string) {
    const invitation = await this.authService.revokeInvitation(id);
    return {
      message: 'Invitation revoked.',
      data: { id: invitation.id, email: invitation.email, status: invitation.status },
    };
  }

  @Post('invitations/:id/approve')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.APPROVE_INVITATION)
  @Audited('invitation')
  async approveInvitation(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
  ) {
    const invitation = await this.authService.approveInvitation(id, user?.id);

    return {
      message: 'Invitation approved and email sent.',
      data: {
        id: invitation.id,
        email: invitation.email,
        expiresAt: invitation.expiresAt,
        status: invitation.status,
      },
    };
  }

  /** Confirms an email address from the link sent at sign-up (VER-6). */
  @Post('email/verify')
  @RateLimit('tokenCheck')
  @HttpCode(HttpStatus.OK)
  @Public('the confirmation link is the proof')
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    await this.authService.verifyEmail(dto.token);
    return { message: 'Your email is confirmed.' };
  }

  @Post('email/resend')
  @RateLimit('emailLink', 'emailLinkPerAddress')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @Public('any signed-in user asks for their own confirmation link')
  async resendEmailVerification(@CurrentUser() user: { id: string }) {
    await this.authService.resendEmailVerification(user.id);
    return { message: 'We sent you a new confirmation link.' };
  }

  @Post('password-reset/request')
  @RateLimit('emailLink', 'emailLinkPerAddress')
  @HttpCode(HttpStatus.OK)
  @Public('forgotten password')
  async requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    await this.authService.requestPasswordReset(dto.email);

    return {
      message:
        'If an account exists for that email, a password reset link has been sent.',
    };
  }

  @Post('password-reset/check')
  @NotAudited()
  @HttpCode(HttpStatus.OK)
  @RateLimit('tokenCheck')
  @Public('the reset link is the proof')
  async checkPasswordReset(@Body() { token }: CheckLinkDto) {
    const resetRequest = await this.authService.getPasswordResetByToken(token);

    return {
      message: 'Password reset token is valid.',
      data: {
        expiresAt: resetRequest.expiresAt,
      },
    };
  }

  @Post('password-reset/confirm')
  @RateLimit('tokenCheck')
  @HttpCode(HttpStatus.OK)
  @Public('the reset link is the proof')
  async confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto, @Req() request: Request) {
    await this.authService.confirmPasswordReset({ ...dto, ...clientOf(request) });

    return {
      message: 'Your password has been reset successfully.',
    };
  }
}
