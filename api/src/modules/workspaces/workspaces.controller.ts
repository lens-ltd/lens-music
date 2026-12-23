import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions, Public } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS } from '../../constants/permission.constants';
import { Audited } from '../audit/audited.decorator';
import {
  AddWorkspaceMemberDto,
  CreateWorkspaceDto,
  MoveReleaseDto,
  UpdateWorkspaceDto,
  UpdateWorkspaceMemberDto,
} from './dto/workspace.dto';
import { WorkspacesService } from './workspaces.service';

const BY_MEMBERSHIP = 'any signed-in user; their role in the workspace decides';

@Controller('workspaces')
@UseGuards(JwtAuthGuard)
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  @Public(BY_MEMBERSHIP)
  async list(@CurrentUser() user: AuthUser) {
    return { message: 'Workspaces fetched successfully', data: await this.workspaces.list(user) };
  }

  @Post()
  @Public(BY_MEMBERSHIP)
  @Audited('workspace')
  async create(@Body() dto: CreateWorkspaceDto, @CurrentUser() user: AuthUser) {
    return { message: 'Workspace created', data: await this.workspaces.create(dto, user) };
  }

  @Get(':id')
  @Public(BY_MEMBERSHIP)
  async detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return { message: 'Workspace fetched successfully', data: await this.workspaces.detail(id, user) };
  }

  @Patch(':id')
  @Public(BY_MEMBERSHIP)
  @Audited('workspace')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkspaceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { message: 'Workspace saved', data: await this.workspaces.update(id, dto, user) };
  }

  @Get(':id/members')
  @Public(BY_MEMBERSHIP)
  async members(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return { message: 'Members fetched successfully', data: await this.workspaces.members(id, user) };
  }

  @Post(':id/members')
  @Public(BY_MEMBERSHIP)
  @Audited('workspace')
  async addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddWorkspaceMemberDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { message: 'Member added', data: await this.workspaces.addMember(id, dto, user) };
  }

  @Patch(':id/members/:userId')
  @Public(BY_MEMBERSHIP)
  @Audited('workspace')
  async updateMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateWorkspaceMemberDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.workspaces.updateMember(id, userId, dto.role, user);
    return { message: 'Member updated' };
  }

  @Delete(':id/members/:userId')
  @HttpCode(HttpStatus.OK)
  @Public(BY_MEMBERSHIP)
  @Audited('workspace')
  async removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.workspaces.removeMember(id, userId, user);
    return { message: 'Member removed' };
  }

  @Delete(':id/invitations/:invitationId')
  @HttpCode(HttpStatus.OK)
  @Public(BY_MEMBERSHIP)
  @Audited('workspace')
  async cancelInvitation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.workspaces.cancelInvitation(id, invitationId, user);
    return { message: 'Invitation cancelled' };
  }

  @Get(':id/roster')
  @UseGuards(PermissionsGuard)
  @Permissions(PERMISSIONS.READ_CONTRIBUTOR)
  async roster(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return { message: 'Roster fetched successfully', data: await this.workspaces.roster(id, user) };
  }
}

/** Moving a release between workspaces is a staff action with no screen yet. */
@Controller('releases')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReleaseWorkspaceController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Post(':id/workspace')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_ALL_RELEASES)
  @Audited('release')
  async move(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveReleaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    await this.workspaces.moveRelease(id, dto.workspaceId, user);
    return { message: 'Release moved' };
  }
}
