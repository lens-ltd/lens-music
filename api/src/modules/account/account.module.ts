import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { AccountDeletionService } from './account-deletion.service';
import { AccountExportService } from './account-export.service';
import { AccountController } from './account.controller';

/** What someone can do with their whole account: take their data, or leave (ACCT-6). */
@Module({
  imports: [AuthModule, EmailModule],
  controllers: [AccountController],
  providers: [AccountDeletionService, AccountExportService],
})
export class AccountModule {}
