import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AnyPermission, Permissions } from '../../common/decorators/permissions.decorator';
import { LongRunning } from '../../common/interceptors/request-timeout.interceptor';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  VERIFICATION_CLAIM_MINUTES,
  VERIFICATION_REASONS,
} from '../../constants/contributor.constants';
import { PERMISSIONS } from '../../constants/permission.constants';
import { UUID } from '../../types/common.types';
import { RateLimit } from '../rate-limit/rate-limits';
import { DOCUMENTS_UPLOAD, MAX_DOCUMENTS, RemoveTemporaryFile } from '../uploads/upload-limits';
import { Audited } from '../audit/audited.decorator';
import {
  DecideVerificationDto,
  RequestVerificationDto,
  VerificationQueueQueryDto,
} from './dto/verification.dto';
import { VerificationFilesService } from './verification-files.service';
import { VerificationService } from './verification.service';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class VerificationController {
  constructor(
    private readonly verification: VerificationService,
    private readonly files: VerificationFilesService,
  ) {}

  /** Asks for a contributor to be verified, with evidence. */
  @Post('contributors/:id/request-verification')
  @Permissions(PERMISSIONS.UPDATE_CONTRIBUTOR)
  @RateLimit('upload')
  @LongRunning()
  @UseInterceptors(RemoveTemporaryFile, FilesInterceptor('files', MAX_DOCUMENTS, DOCUMENTS_UPLOAD))
  @Audited('contributor')
  async request(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestVerificationDto,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.verification.request(id, dto, user, files ?? []);
    return { message: 'Verification requested successfully', data };
  }

  /** Every ask made for a contributor and how each ended. */
  @Get('contributors/:id/verification-requests')
  @AnyPermission(PERMISSIONS.READ_CONTRIBUTOR, PERMISSIONS.VERIFY_CONTRIBUTOR)
  async history(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const data = await this.verification.history(id, user);
    return { message: 'Verification history fetched successfully', data };
  }

  @Get('verification-requests')
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  async queue(@Query() query: VerificationQueueQueryDto, @CurrentUser() user: AuthUser) {
    const { page, size, status } = query;
    const data = await this.verification.queue({ page, size, status }, user);
    return { message: 'Verification queue fetched successfully', data };
  }

  /** The reasons a decision can carry, and how long a claim holds. */
  @Get('verification-requests/reasons')
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  reasons() {
    return {
      message: 'Verification reasons fetched successfully',
      data: { reasons: VERIFICATION_REASONS, claimMinutes: VERIFICATION_CLAIM_MINUTES },
    };
  }

  @Get('verification-requests/:id')
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  async detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const data = await this.verification.detail(id, user);
    return { message: 'Verification request fetched successfully', data };
  }

  /** One evidence document, always as a download: it is never shown inside the site. */
  @Get('verification-requests/:id/files/:fileId')
  @AnyPermission(PERMISSIONS.READ_CONTRIBUTOR, PERMISSIONS.VERIFY_CONTRIBUTOR)
  async openFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { file, stream } = await this.files.open(id as UUID, fileId as UUID, user, ip);
    response.attachment(file.name);
    response.set({ 'Content-Type': file.type, 'Content-Length': String(file.sizeBytes), 'Cache-Control': 'private, no-store' });
    return new StreamableFile(stream);
  }

  @Post('verification-requests/:id/claim')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  @Audited('verification')
  async claim(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const data = await this.verification.claim(id, user);
    return { message: 'Request claimed', data };
  }

  @Post('verification-requests/:id/release')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  @Audited('verification')
  async release(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const data = await this.verification.release(id, user);
    return { message: 'Request released', data };
  }

  @Post('verification-requests/:id/decision')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.VERIFY_CONTRIBUTOR)
  @Audited('verification')
  async decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideVerificationDto,
    @CurrentUser() user: AuthUser,
  ) {
    const data = await this.verification.decide(id, dto, user);
    return { message: 'Decision recorded', data };
  }
}
