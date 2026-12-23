import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../constants/permission.constants';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { SetUserRolesDto } from './dto/set-user-roles.dto';
import { SetUserStatusDto } from './dto/set-user-status.dto';
import { UserStatus } from '../../constants/user.constants';
import { Audited } from '../audit/audited.decorator';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @Permissions(PERMISSIONS.READ_USER)
  async listUsers(@Query() query: ListUsersQueryDto) {
    const data = await this.userService.listUsers({
      page: query.page,
      size: query.size,
      searchKey: query.searchKey,
    });

    return {
      message: 'Users retrieved.',
      data,
    };
  }

  @Get(':id')
  @Permissions(PERMISSIONS.READ_USER)
  async getUser(@Param('id', ParseUUIDPipe) id: string) {
    const user = await this.userService.getUserDetails(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return {
      message: 'User retrieved.',
      data: user,
    };
  }

  /** Replaces the user's roles with this list. */
  @Put(':id/roles')
  @Permissions(PERMISSIONS.ASSIGN_ROLE)
  @Audited('user')
  async setUserRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetUserRolesDto,
    @CurrentUser() actor: AuthUser,
  ) {
    const user = await this.userService.setUserRoles(id, dto.roleIds, actor.id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return {
      message: 'Roles updated.',
      data: user,
    };
  }

  /** Deactivates or reactivates the account. Accounts are never deleted. */
  @Patch(':id/status')
  @Permissions(PERMISSIONS.UPDATE_USER)
  @Audited('user')
  async setUserStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetUserStatusDto,
    @CurrentUser() actor: AuthUser,
  ) {
    const user = await this.userService.setUserStatus(id, dto.status, actor.id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return {
      message: dto.status === UserStatus.ACTIVE ? 'User reactivated.' : 'User deactivated.',
      data: user,
    };
  }

  /** Removes the authenticator app of someone who cannot use it any more. */
  @Delete(':id/mfa')
  @Permissions(PERMISSIONS.UPDATE_USER)
  @Audited('user')
  async resetMfa(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUser) {
    const user = await this.userService.resetMfa(id, actor.id);
    if (!user) throw new NotFoundException('User not found');
    return { message: 'Two-step sign-in reset.', data: user };
  }
}
