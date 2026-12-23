import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Contributor } from '../../entities/contributor.entity';
import { ContributorMembership } from '../../entities/contributor-membership.entity';
import { ContributorManager } from '../../entities/contributor-manager.entity';
import { User } from '../../entities/user.entity';
import { ContributorsController } from './contributors.controller';
import { ContributorMembershipsController } from './contributor-memberships.controller';
import { ContributorService } from './contributors.service';
import { ContributorMembershipService } from './contributor-membership.service';
import { ContributorAccessService } from './contributor-access.service';
import { EmailModule } from '../email/email.module';

import { ContributorVerificationRequest } from '../../entities/contributor-verification-request.entity';
import { VerificationFile } from '../../entities/verification-file.entity';
import { UploadsModule } from '../uploads/uploads.module';
import { OldVerificationFilesService } from './old-verification-files.service';
import { VerificationFilesService } from './verification-files.service';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Contributor,
      ContributorMembership,
      ContributorManager,
      ContributorVerificationRequest,
      User,
      VerificationFile,
    ]),
    UploadsModule,
    EmailModule,
  ],
  controllers: [
    // Before ContributorsController: its `:id` routes would otherwise shadow these.
    VerificationController,
    ContributorsController,
    ContributorMembershipsController,
  ],
  providers: [
    ContributorService,
    ContributorMembershipService,
    ContributorAccessService,
    VerificationService,
    VerificationFilesService,
    OldVerificationFilesService,
  ],
  exports: [ContributorAccessService, ContributorService, VerificationService],
})
export class ContributorsModule {}
