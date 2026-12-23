import { ReleaseRevisionService } from './release-revision.service';
import { ApproveReleaseDto } from './dto/approve-release.dto';
import { ReleaseReviewService } from './release-review.service';
import {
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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { LongRunning } from "../../common/interceptors/request-timeout.interceptor";
import { RateLimit } from "../rate-limit/rate-limits";
import { COVER_UPLOAD } from "../uploads/upload-limits";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  CurrentUser,
  AuthUser,
} from "../../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { withCreator } from "../../common/person-ref";
import { PERMISSIONS } from "../../constants/permission.constants";
import {
  CreateDraftReleaseDto,
  SaveReleaseDto,
  SubmitReleaseDto,
} from "./dto/save-release.dto";
import { UpdateReleaseOverviewDto } from "./dto/update-release-overview.dto";
import { UpdateReleaseTerritoriesDto } from "./dto/update-release-territories.dto";
import { RejectReleaseDto } from "./dto/reject-release.dto";
import { ListReleasesQueryDto, ReviewQueueQueryDto } from "./dto/list-releases-query.dto";
import { ReleaseService } from "./releases.service";
import { ReleaseQueryService } from "./releases-query.service";
import { UpsertReleaseGenreDto } from "./dto/upsert-release-genre.dto";
import { ReleaseGenreType } from "../../constants/release.constants";
import { CatalogAccessService } from "../catalog-access/catalog-access.service";
import { Audited } from "../audit/audited.decorator";
@Controller("releases")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReleasesController {
  constructor(
    private readonly releaseService: ReleaseService,
    private readonly releaseQueryService: ReleaseQueryService,
    private readonly catalogAccess: CatalogAccessService,
    private readonly releaseReviewService: ReleaseReviewService,
    private readonly revisions: ReleaseRevisionService,
  ) {}
  @Post()
  @Permissions(PERMISSIONS.CREATE_RELEASE)
  async createRelease(
    @Body() dto: CreateDraftReleaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.releaseService.createRelease(dto, user);
    return { message: "Release created successfully", data: release };
  }
  @Patch(":id/overview")
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async updateReleaseOverview(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateReleaseOverviewDto,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.releaseService.updateOverview(id, dto, user);
    return { message: "Release overview updated successfully", data: release };
  }
  @Patch(":id/territories")
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async updateReleaseTerritories(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateReleaseTerritoriesDto,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.releaseService.updateTerritories(id, dto, user);
    return {
      message: "Release territories updated successfully",
      data: release,
    };
  }
  @Post(":id/cover-art")
  @RateLimit("upload")
  @LongRunning()
  @UseInterceptors(
    FileInterceptor("file", COVER_UPLOAD),
  )
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async uploadReleaseCoverArt(
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.releaseService.uploadCoverArt(id, file, user);
    return {
      message: "Release cover art uploaded successfully",
      data: release,
    };
  }
  @Post(":id/genres")
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async upsertReleaseGenre(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpsertReleaseGenreDto,
    @CurrentUser() user: AuthUser,
  ) {
    const releaseGenre = await this.releaseService.upsertReleaseGenre(id, dto, user);
    return { message: "Release genre saved successfully", data: releaseGenre };
  }
  @Get(":id/genres")
  @Permissions(PERMISSIONS.READ_RELEASE)
  async getReleaseGenres(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const releaseGenres = await this.releaseService.getReleaseGenres(id, user);
    return { message: "Release genres fetched successfully", data: releaseGenres };
  }
  @Delete(":id/genres")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async deleteReleaseGenre(
    @Param("id", ParseUUIDPipe) id: string,
    @Query("type") type: ReleaseGenreType,
    @CurrentUser() user: AuthUser,
  ) {
    await this.releaseService.deleteReleaseGenreByType(id, type, user);
    return { message: "Release genre removed successfully" };
  }
  @Get(":id/readiness")
  @Permissions(PERMISSIONS.READ_RELEASE)
  async getReleaseReadiness(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.releaseService.getReadiness(id, user);
    return { message: "Release readiness returned successfully", data };
  }
  @Post(":id/validate")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async validateRelease(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.releaseService.validateRelease(id, user);
    return { message: "Release validation completed", data: result };
  }
  @Post(":id/submit")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  @Audited('release')
  async submitRelease(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SubmitReleaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.releaseService.submitRelease(id, user, {
      rightsConfirmed: dto?.rightsConfirmed,
    });
    return { message: "Release submission completed", data: result };
  }
  @Get("review/queue")
  @Permissions(PERMISSIONS.REVIEW_RELEASE)
  async fetchReviewQueue(
    @Query() query: ReviewQueueQueryDto,
  ) {
    const releases = await this.releaseQueryService.fetchReviewQueue({
      status: query.status,
      size: query.size,
      page: query.page,
    });
    return { message: "Review queue fetched successfully", data: releases };
  }
  /** Opens a draft of changes to a release that stores have, or returns the open one (LIFE-5). */
  @Post(":id/revision")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  @Audited('release')
  async startRevision(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteRelease(id, user, { allowLocked: true });
    const { id: revisionId, status } = await this.revisions.start(id, user);
    return { message: "You can change this release now", data: { id: revisionId, status } };
  }
  /** What a change would do to the release it is about. */
  @Get(":id/revision")
  @Permissions(PERMISSIONS.READ_RELEASE)
  async getRevision(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanReadRelease(id, user);
    return { message: "Changes fetched successfully", data: await this.revisions.changes(id) };
  }
  /** Who holds the review, the checklist and the reasons to send a release back. */
  @Get(":id/review")
  @Permissions(PERMISSIONS.REVIEW_RELEASE)
  async getReview(@Param("id", ParseUUIDPipe) id: string) {
    const data = await this.releaseReviewService.review(id);
    return { message: "Review fetched successfully", data };
  }
  @Post(":id/review/claim")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.REVIEW_RELEASE)
  @Audited('release')
  async claimReview(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.releaseReviewService.claim(id, user);
    return { message: "Review claimed", data };
  }
  @Post(":id/review/release")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.REVIEW_RELEASE)
  @Audited('release')
  async releaseReview(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.releaseReviewService.release(id, user);
    return { message: "Review released", data };
  }
  /** Every status the release went through: who, when and why (LIFE-7). */
  @Get(":id/history")
  @Permissions(PERMISSIONS.READ_RELEASE)
  async getHistory(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanReadRelease(id, user);
    const data = await this.releaseReviewService.history(id);
    return { message: "Release history fetched successfully", data };
  }
  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.APPROVE_RELEASE)
  @Audited('release')
  async approveRelease(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ApproveReleaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.releaseService.approveRelease(id, user, dto.checklist);
    return { message: "Release approved successfully", data: withCreator(release, { withEmail: true }) };
  }
  @Post(":id/reject")
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.REJECT_RELEASE)
  @Audited('release')
  async rejectRelease(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RejectReleaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.releaseService.rejectRelease(id, dto, user);
    return { message: "Release rejected successfully", data: withCreator(release, { withEmail: true }) };
  }
  @Get()
  @Permissions(PERMISSIONS.READ_RELEASE)
  async fetchAllReleases(
    @CurrentUser() user: AuthUser,
    @Query() query: ListReleasesQueryDto,
  ) {
    const releases = await this.releaseQueryService.fetchAllReleases({
      workspaceId: this.catalogAccess.listScope(user),
      createdById: query.createdById,
      artistId: query.artistId,
      size: query.size,
      page: query.page,
      status: query.status,
      digitalReleaseDateFrom: query.digitalReleaseDateFrom,
      digitalReleaseDateTo: query.digitalReleaseDateTo,
      searchKey: query.searchKey,
    });
    return { message: "Releases fetched successfully", data: releases };
  }
  @Get(":id")
  @Permissions(PERMISSIONS.READ_RELEASE)
  async getReleaseById(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanReadRelease(id, user);
    const release = await this.releaseQueryService.getReleaseById(id, {
      withEmail: [PERMISSIONS.REVIEW_RELEASE, PERMISSIONS.READ_USER].some((name) => user.permissions?.includes(name)),
    });
    if (!release) {
      throw new NotFoundException("Release not found");
    }
    return { message: "Release fetched successfully", data: release };
  }
  @Patch(":id")
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async saveRelease(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SaveReleaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.releaseService.saveRelease(id, dto, user);
    return { message: "Release saved", data: release };
  }
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.DELETE_RELEASE)
  @Audited('release')
  async deleteRelease(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.releaseService.deleteRelease(id, user);
  }
}
