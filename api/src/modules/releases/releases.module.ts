import { ReleaseReviewService } from './release-review.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReleasesController } from './releases.controller';
import { ReleaseService } from './releases.service';
import { ReleaseQueryService } from './releases-query.service';
import { Release } from '../../entities/release.entity';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../entities/release-genre.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { Genre } from '../../entities/genre.entity';
import { UploadsModule } from '../uploads/uploads.module';
import { Deal } from '../../entities/deal.entity';
import { TrackRightsController } from '../../entities/track-rights-controller.entity';
import { EmailModule } from '../email/email.module';
import { DealsModule } from '../deals/deals.module';
import { IdentifiersModule } from '../identifiers/identifiers.module';
import { DeliveryModule } from '../delivery/delivery.module';
import { ReleaseDefaultsService } from './release-defaults.service';
import { ReleaseReadinessService } from './release-readiness.service';
import { ReleaseRevisionService } from './release-revision.service';
import { ReleaseSaveService } from './release-save.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Release,
      ReleaseContributor,
      ReleaseGenre,
      ReleaseLabel,
      Genre,
      Deal,
      TrackRightsController,
    ]),
    UploadsModule,
    EmailModule,
    DealsModule,
    IdentifiersModule,
    DeliveryModule,
  ],
  controllers: [ReleasesController],
  providers: [
    ReleaseService,
    ReleaseQueryService,
    ReleaseReviewService,
    ReleaseDefaultsService,
    ReleaseReadinessService,
    ReleaseSaveService,
    ReleaseRevisionService,
  ],
  exports: [ReleaseDefaultsService, ReleaseReadinessService],
})
export class ReleasesModule {}
