import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersModule } from '../users/users.module';
import { User } from '../../entities/user.entity';
import { UserInvitation } from '../../entities/user-invitation.entity';
import { EmailVerificationToken } from '../../entities/email-verification-token.entity';
import { PasswordResetToken } from '../../entities/password-reset-token.entity';
import { AuthAttempt } from '../../entities/auth-attempt.entity';
import { SignInAttemptsService } from './sign-in-attempts.service';
import { MfaRecoveryCode } from '../../entities/mfa-recovery-code.entity';
import { UserMfa } from '../../entities/user-mfa.entity';
import { MfaController } from './mfa.controller';
import { MfaService } from './mfa.service';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserInvitation, PasswordResetToken, EmailVerificationToken, AuthAttempt, UserMfa, MfaRecoveryCode]),
    UsersModule,
    EmailModule,
  ],
  controllers: [AuthController, MfaController],
  providers: [AuthService, MfaService, SignInAttemptsService],
  exports: [AuthService, MfaService],
})
export class AuthModule {}
