import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { RolesService } from './roles.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions, Public } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../constants/permission.constants';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateRoleDto, SetRolePermissionsDto, UpdateRoleDto } from './dto/create-role.dto';
import { Audited } from '../audit/audited.decorator';

@Controller('roles')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  @Permissions(PERMISSIONS.MANAGE_ROLE)
  @Audited('role')
  async createRole(@Body() dto: CreateRoleDto, @CurrentUser() user: AuthUser) {
    const createdRole = await this.rolesService.createRole(dto, user.id);
    return { message: 'Role created successfully', data: createdRole };
  }

  @Get()
  @Permissions(PERMISSIONS.READ_ROLE)
  async fetchRoles(
    @Query('size') size = '10',
    @Query('page') page = '0',
    @Query() query: Record<string, string>,
  ) {
    const roles = await this.rolesService.fetchRoles({
      size: Number(size),
      page: Number(page),
      filters: query,
    });

    return { message: 'Roles returned successfully', data: roles };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.READ_ROLE)
  async getRoleById(@Param('id', ParseUUIDPipe) id: string) {
    const role = await this.rolesService.getRoleById(id);
    return { message: 'Role found successfully', data: role };
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.MANAGE_ROLE)
  @Audited('role')
  async updateRole(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto) {
    const role = await this.rolesService.updateRole(id, dto);
    return { message: 'Role updated successfully', data: role };
  }

  /** Replaces the role's permissions with this list. */
  @Put(':id/permissions')
  @Permissions(PERMISSIONS.MANAGE_ROLE)
  @Audited('role')
  async setRolePermissions(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetRolePermissionsDto,
    @CurrentUser() user: AuthUser,
  ) {
    const role = await this.rolesService.setRolePermissions(id, dto.permissions, user.id);
    return { message: 'Permissions updated successfully', data: role };
  }

  /** Deletes the role and takes it away from everyone who holds it. */
  @Delete(':id')
  @Permissions(PERMISSIONS.MANAGE_ROLE)
  @Audited('role')
  async deleteRole(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const result = await this.rolesService.deleteRole(id, user.id);
    return { message: 'Role deleted successfully', data: result };
  }
}

/** The permissions there are, by area: for the role editor and for showing what a user may do. */
@Controller('permissions')
@UseGuards(JwtAuthGuard)
export class PermissionsController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @Public('the list of permission names is the same for every signed-in user')
  listPermissions() {
    return { message: 'Permissions returned successfully', data: this.rolesService.listPermissionAreas() };
  }
}
