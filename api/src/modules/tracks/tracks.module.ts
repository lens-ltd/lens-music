import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Track } from '../../entities/track.entity';
import { AudioFile } from '../../entities/audio-file.entity';
import { TrackContributor } from '../../entities/track-contributor.entity';
import { TracksController } from './tracks.controller';
import { AudioController } from './audio.controller';
import { TrackService } from './tracks.service';
import { TrackQueryService } from './tracks-query.service';
import { UploadsModule } from '../uploads/uploads.module';
import { Release } from '../../entities/release.entity';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { DeletedAudioService } from './deleted-audio.service';
import { AudioProbeService } from './audio-probe.service';
import { ReleaseTracksController } from './release-tracks.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Track,
      AudioFile,
      TrackContributor,
      Release,
      ReleaseContributor,
    ]),
    UploadsModule,
  ],
  controllers: [TracksController, AudioController, ReleaseTracksController],
  providers: [TrackService, TrackQueryService, AudioProbeService, DeletedAudioService],
})
export class TracksModule {}
