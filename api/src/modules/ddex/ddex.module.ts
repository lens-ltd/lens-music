import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Release } from '../../entities/release.entity';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../entities/release-genre.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { ReleaseTerritoryDetail } from '../../entities/release-territory-detail.entity';
import { Track } from '../../entities/track.entity';
import { TrackContributor } from '../../entities/track-contributor.entity';
import { TrackRightsController } from '../../entities/track-rights-controller.entity';
import { DdexErnGeneratorService } from './ddex-ern-generator.service';
import { DdexValidatorService } from './ddex-validator.service';
import { PartnerProfileValidator } from './partner-profile.validator';

/**
 * Builds and validates DDEX messages. It has no endpoints of its own: a
 * message is only ever built for a delivery.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Release,
      Track,
      ReleaseContributor,
      TrackContributor,
      ReleaseLabel,
      TrackRightsController,
      ReleaseGenre,
      ReleaseTerritoryDetail,
    ]),
  ],
  providers: [DdexErnGeneratorService, DdexValidatorService, PartnerProfileValidator],
  exports: [DdexErnGeneratorService, DdexValidatorService],
})
export class DdexModule {}
