import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { LabelService } from './labels.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../constants/permission.constants';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { CreateLabelDto } from './dto/create-label.dto';
import { UpdateLabelDto } from './dto/update-label.dto';
import { activeWorkspaceId } from '../../common/workspace-scope';
import { UUID } from '../../types/common.types';
import { CatalogAccessService } from '../catalog-access/catalog-access.service';
import { withCreator } from '../../common/person-ref';
import { SearchQueryDto } from '../../common/dto/pagination-query.dto';

@Controller('labels')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LabelsController {
  constructor(
    private readonly labelService: LabelService,
    private readonly catalogAccess: CatalogAccessService,
  ) {}

  @Post()
  @Permissions(PERMISSIONS.MANAGE_LABEL)
  async createLabel(@Body() dto: CreateLabelDto, @CurrentUser() user: AuthUser) {
    const label = await this.labelService.createLabel({
      ...dto,
      createdById: user.id,
      workspaceId: activeWorkspaceId(user, 'EDIT'),
    });
    return { message: 'Label created successfully', data: label };
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.MANAGE_LABEL)
  async updateLabel(
    @Param('id', ParseUUIDPipe) id: UUID,
    @Body() dto: UpdateLabelDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteLabel(id, user);
    const labelExists = await this.labelService.getLabelById(id);
    if (!labelExists) throw new NotFoundException('Label not found');

    const updatedLabel = await this.labelService.updateLabel({ ...dto, id });
    return { message: 'Label updated successfully', data: updatedLabel };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.MANAGE_LABEL)
  async deleteLabel(
    @Param('id', ParseUUIDPipe) id: UUID,
    @CurrentUser() user: AuthUser,
  ) {
    await this.catalogAccess.assertCanWriteLabel(id, user);
    await this.labelService.deleteLabel(id);
  }

  @Get()
  @Permissions(PERMISSIONS.READ_LABEL)
  async fetchLabels(
    @CurrentUser() user: AuthUser,
    @Query() query: SearchQueryDto,
  ) {
    const labels = await this.labelService.fetchLabels({
      size: query.size,
      page: query.page,
      searchKey: query.searchKey,
      workspaceId: this.catalogAccess.listScope(user),
    });
    return { message: 'Labels returned successfully', data: labels };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.READ_LABEL)
  async getLabel(@Param('id', ParseUUIDPipe) id: UUID, @CurrentUser() user: AuthUser) {
    await this.catalogAccess.assertCanReadLabel(id, user);
    const label = await this.labelService.getLabelById(id);
    if (!label) throw new NotFoundException('Label not found');
    return { message: 'Label found successfully', data: withCreator(label) };
  }
}
