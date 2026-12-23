import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { UUID } from '../../types/common.types';
import { RateLimit } from '../rate-limit/rate-limits';
import { CatalogAccessService } from '../catalog-access/catalog-access.service';
import { BulkCreateTracksDto } from './dto/bulk-tracks.dto';
import { TrackService } from './tracks.service';

/** Uploading the music for a release: many files at once (WIZ-33). */
@Controller('releases/:releaseId')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReleaseTracksController {
  constructor(
    private readonly trackService: TrackService,
    private readonly catalogAccess: CatalogAccessService,
  ) {}

  @Get('audio/sign')
  @RateLimit('upload')
  @Permissions(PERMISSIONS.CREATE_TRACK)
  async signAudioUpload(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteRelease(releaseId as UUID, user, { touchesRecordings: true });
    return {
      message: 'Upload signature generated',
      data: await this.trackService.getReleaseUploadSignature(releaseId as UUID),
    };
  }

  @Post('tracks/bulk')
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.CREATE_TRACK)
  async createTracks(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @Body() dto: BulkCreateTracksDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteRelease(releaseId as UUID, user, { touchesRecordings: true });
    const tracks = await this.trackService.createTracksFromUploads(
      releaseId as UUID,
      dto,
      user.id,
    );
    return { message: 'Tracks created', data: tracks };
  }
}
