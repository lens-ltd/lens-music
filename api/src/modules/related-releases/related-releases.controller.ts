import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  CurrentUser,
  AuthUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../constants/permission.constants';
import { RelatedReleasesService } from './related-releases.service';
import { CreateRelatedReleaseDto } from './dto/create-related-release.dto';
import { UpdateRelatedReleaseDto } from './dto/update-related-release.dto';
import { UUID } from '../../types/common.types';
import { CatalogAccessService } from '../catalog-access/catalog-access.service';

@Controller('releases/:releaseId/related-releases')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RelatedReleasesController {
  constructor(
    private readonly relatedReleasesService: RelatedReleasesService,
    private readonly catalogAccess: CatalogAccessService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async create(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @Body() dto: CreateRelatedReleaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteRelease(releaseId, user);
    const data = await this.relatedReleasesService.create(
      releaseId as UUID,
      dto,
      user,
    );
    return { message: 'Related release created successfully', data };
  }

  @Get()
  @Permissions(PERMISSIONS.READ_RELEASE)
  async findByReleaseId(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanReadRelease(releaseId, user);
    const data = await this.relatedReleasesService.findByReleaseId(
      releaseId as UUID,
      user,
    );
    return { message: 'Related releases fetched successfully', data };
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async update(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRelatedReleaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteRelease(releaseId, user);
    const data = await this.relatedReleasesService.update(
      releaseId as UUID,
      id as UUID,
      dto,
      user,
    );
    return { message: 'Related release updated successfully', data };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.UPDATE_RELEASE)
  async delete(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteRelease(releaseId, user);
    await this.relatedReleasesService.delete(releaseId as UUID, id as UUID);
    return { message: 'Related release removed successfully' };
  }
}
