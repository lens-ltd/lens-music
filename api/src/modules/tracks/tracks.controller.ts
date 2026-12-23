import { TrackCatalogueQueryDto } from "./dto/track-catalogue-query.dto";
import { SecurityEventKind } from "../../entities/security-event.entity";
import { SecurityEventsService } from "../security/security-events.service";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { LongRunning } from "../../common/interceptors/request-timeout.interceptor";
import { RateLimit } from "../rate-limit/rate-limits";
import { AUDIO_UPLOAD, RemoveTemporaryFile } from "../uploads/upload-limits";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  CurrentUser,
  AuthUser,
} from "../../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { PERMISSIONS } from "../../constants/permission.constants";
import { CreateTrackDto } from "./dto/create-track.dto";
import { UpdateTrackDto } from "./dto/update-track.dto";
import { ReorderTracksDto } from "./dto/reorder-tracks.dto";
import { RegisterAudioDto } from "./dto/register-audio.dto";
import { AuditService } from "../audit/audit.service";
import { TrackService } from "./tracks.service";
import { TrackQueryService } from "./tracks-query.service";
import { UUID } from "../../types/common.types";
import { CatalogAccessService } from "../catalog-access/catalog-access.service";
import { ListTracksQueryDto } from "./dto/list-tracks-query.dto";
@Controller("tracks")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TracksController {
  constructor(
    private readonly trackService: TrackService,
    private readonly trackQueryService: TrackQueryService,
    private readonly catalogAccess: CatalogAccessService,
    private readonly audit: AuditService,
    private readonly events: SecurityEventsService,
  ) {}
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.CREATE_TRACK)
  async createTrack(
    @Body() dto: CreateTrackDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteRelease(dto.releaseId, user, { touchesRecordings: true });
    const track = await this.trackService.createTrack(dto, user.id);
    return { message: "Track created successfully", data: track };
  }
  @Patch("reorder")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.UPDATE_TRACK)
  async reorderTracks(
    @Body() dto: ReorderTracksDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteRelease(dto.releaseId, user, { touchesRecordings: true });
    const tracks = await this.trackService.reorderTracks(dto);
    return { message: "Tracks reordered successfully", data: tracks };
  }
  @Patch(":id")
  @Permissions(PERMISSIONS.UPDATE_TRACK)
  async updateTrack(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateTrackDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteTrack(id, user);
    const track = await this.trackService.updateTrack(id as UUID, dto);
    return { message: "Track updated successfully", data: track };
  }
  @Post(":id/validate")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.UPDATE_TRACK)
  async validateTrack(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteTrack(id, user);
    const result = await this.trackService.validateTrack(id as UUID);
    return { message: "Track validation completed", data: result };
  }
  @Get(":id/audio/sign")
  @RateLimit("upload")
  @Permissions(PERMISSIONS.UPDATE_TRACK)
  async getAudioUploadSignature(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteTrack(id, user, { touchesRecordings: true });
    const signature = await this.trackService.getUploadSignature(id as UUID);
    return { message: "Upload signature generated", data: signature };
  }
  /** A link to listen to a file. It works for 10 minutes. */
  @Get(":id/audio/:audioFileId/url")
  @Permissions(PERMISSIONS.READ_TRACK)
  async getAudioLink(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("audioFileId", ParseUUIDPipe) audioFileId: string,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
  ) {
    await this.catalogAccess.assertCanReadTrack(id, user);
    const link = await this.trackService.getAudioLink(id as UUID, audioFileId as UUID);
    await this.events.record({
      kind: SecurityEventKind.MASTER_OPENED,
      actorId: user.id as UUID,
      ip,
      details: { trackId: id, audioFileId },
    });
    // Staff can listen to any workspace's unreleased music, so each time is written down.
    if (this.catalogAccess.canReadAcrossWorkspaces(user)) {
      await this.audit.record({
        actorId: user.id as UUID,
        actorEmail: user.email ?? null,
        action: "tracks.listen",
        method: "GET",
        route: "tracks/:id/audio/:audioFileId/url",
        entityType: "track",
        entityId: id,
        changes: null,
        params: { audioFileId },
        ip: ip?.slice(0, 64) ?? null,
      });
    }
    return { message: "Audio link created", data: link };
  }
  @Post(":id/audio/register")
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.UPDATE_TRACK)
  async registerAudio(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RegisterAudioDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteTrack(id, user, { touchesRecordings: true });
    const audioFile = await this.trackService.registerUploadedAudio(
      id as UUID,
      dto,
      user.id,
    );
    return { message: "Audio file registered successfully", data: audioFile };
  }
  /** @deprecated The site uploads straight to storage: `audio/sign`, then `audio/register`. */
  @Post(":id/audio")
  @RateLimit("upload")
  @LongRunning()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(RemoveTemporaryFile, FileInterceptor("file", AUDIO_UPLOAD))
  @Permissions(PERMISSIONS.UPDATE_TRACK)
  async uploadAudio(
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteTrack(id, user, { touchesRecordings: true });
    if (!file) throw new BadRequestException("Audio file is required");
    const audioFile = await this.trackService.uploadAudio(
      id as UUID,
      file,
      user.id,
    );
    return { message: "Audio file uploaded successfully", data: audioFile };
  }
  @Delete(":id/audio/:audioFileId")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.UPDATE_TRACK)
  async deleteAudio(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("audioFileId", ParseUUIDPipe) audioFileId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteTrack(id, user, { touchesRecordings: true });
    await this.trackService.deleteAudio(id as UUID, audioFileId as UUID);
    return { message: "Audio file deleted successfully" };
  }
  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.DELETE_TRACK)
  async deleteTrack(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteTrack(id, user, { touchesRecordings: true });
    await this.trackService.deleteTrack(id as UUID);
    return { message: "Track deleted successfully" };
  }
  /** Tracks of every release, for the pages that work on songs rather than releases. */
  @Get("catalogue")
  @Permissions(PERMISSIONS.READ_TRACK)
  async catalogue(
    @CurrentUser() user: AuthUser,
    @Query() query: TrackCatalogueQueryDto,
  ) {
    const tracks = await this.trackQueryService.catalogue({ ...query, workspaceId: this.catalogAccess.listScope(user) });
    return { message: "Tracks fetched successfully", data: tracks };
  }
  @Get(":id")
  @Permissions(PERMISSIONS.READ_TRACK)
  async getTrackById(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanReadTrack(id, user);
    const track = await this.trackQueryService.getTrackById(id);
    return { message: "Track fetched successfully", data: track };
  }
  @Get()
  @Permissions(PERMISSIONS.READ_TRACK)
  async fetchTracks(
    @CurrentUser() user: AuthUser,
    @Query() { size, page, releaseId }: ListTracksQueryDto,
  ) {
    if (releaseId) {
      await this.catalogAccess.assertCanReadRelease(releaseId, user);
    }
    const tracks = await this.trackQueryService.fetchAllTracks({
      size,
      page,
      releaseId,
      // One release's tracks follow that release's workspace, checked above.
      workspaceId: releaseId ? undefined : this.catalogAccess.listScope(user),
    });
    return { message: "Tracks fetched successfully", data: tracks };
  }
}
