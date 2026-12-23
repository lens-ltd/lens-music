import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { validateEmail } from '../../helpers/validations.helper';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { BeforePasswordChange, Permissions, Public } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../constants/permission.constants';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateUserInvitationDto } from './dto/create-user-invitation.dto';
import { CreateBulkUserInvitationDto } from './dto/create-bulk-user-invitation.dto';
import { ListInvitationsQueryDto } from './dto/list-invitations-query.dto';
import { CompleteUserInvitationDto } from './dto/complete-user-invitation.dto';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { ConfirmPasswordResetDto } from './dto/confirm-password-reset.dto';
import { RequestUserInvitationDto } from './dto/request-user-invitation.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { User } from '../../entities/user.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { RateLimit } from '../rate-limit/rate-limits';
import { Audited } from '../audit/audited.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @RateLimit('signIn')
  @HttpCode(HttpStatus.OK)
  @Public('signing in')
  async login(@Body() dto: LoginDto) {
    const { user, accessToken } = await this.authService.login(dto);
    const { ...userWithoutPassword } = user as unknown as User;

    return {
      message: 'You have logged in successfully!',
      data: { user: userWithoutPassword, accessToken },
    };
  }

  @Post('register')
  @RateLimit('signUp')
  @HttpCode(HttpStatus.OK)
  @Public('open sign-up')
  async register(@Body() dto: RegisterDto) {
    const { error } = validateEmail(dto.email);
    if (error) throw new BadRequestException(error.message);

    const { user, accessToken } = await this.authService.register(dto);
    const { ...userWithoutPassword } = user as unknown as User;

    return {
      message: 'Your account has been created successfully!',
      data: { user: userWithoutPassword, accessToken },
    };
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

  @Get('invitations/:token')
  @RateLimit('tokenCheck')
  @Public('the invitation link is the proof')
  async getInvitation(@Param('token') token: string) {
    const invitation = await this.authService.getInvitationByToken(token);

    return {
      message: 'Invitation is valid.',
      data: {
        email: invitation.email,
        expiresAt: invitation.expiresAt,
      },
    };
  }

  @Post('invitations/:token/complete')
  @RateLimit('tokenCheck')
  @HttpCode(HttpStatus.OK)
  @Public('the invitation link is the proof')
  async completeInvitation(
    @Param('token') token: string,
    @Body() dto: CompleteUserInvitationDto,
  ) {
    const { user, accessToken } = await this.authService.completeInvitation({
      ...dto,
      token,
    });
    const { ...userWithoutPassword } = user as unknown as User;

    return {
      message: 'Your account has been created successfully!',
      data: { user: userWithoutPassword, accessToken },
    };
  }

  /** Who is signed in, the roles they hold and what those allow right now. */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @Public('any signed-in user reads their own session')
  @BeforePasswordChange()
  async me(@CurrentUser() user: { id: string }) {
    const me = await this.authService.me(user.id);
    const { roles, permissions, workspaces, ...rest } = me;
    return {
      message: 'Session fetched successfully.',
      data: { user: rest, roles, permissions, workspaces },
    };
  }

  @Post('password')
  @RateLimit('signIn')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @Public('any signed-in user changes their own password')
  @BeforePasswordChange()
  async changePassword(@Body() dto: ChangePasswordDto, @CurrentUser() user: { id: string }) {
    await this.authService.changePassword(user.id, dto);
    return { message: 'Your password has been changed.' };
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.UPDATE_OWN_PROFILE)
  async updateProfile(
    @Body() dto: UpdateProfileDto,
    @CurrentUser() user: { id: string },
  ) {
    const session = await this.authService.updateProfile(user.id, dto);
    return {
      message: 'Profile updated successfully.',
      data: session,
    };
  }

  @Post('invitations/:id/revoke')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.REVOKE_INVITATION)
  @Audited('invitation')
  async revokeInvitation(@Param('id') id: string) {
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
    @Param('id') id: string,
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

  @Get('password-reset/:token')
  @RateLimit('tokenCheck')
  @Public('the reset link is the proof')
  async getPasswordReset(@Param('token') token: string) {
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
  async confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto) {
    await this.authService.confirmPasswordReset(dto);

    return {
      message: 'Your password has been reset successfully.',
    };
  }
}
