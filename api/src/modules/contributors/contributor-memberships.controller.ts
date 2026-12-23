import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from "@nestjs/common";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { PERMISSIONS } from "../../constants/permission.constants";
import {
  CurrentUser,
  AuthUser,
} from "../../common/decorators/current-user.decorator";
import { ContributorMembershipService } from "./contributor-membership.service";
import { CreateContributorMembershipDto } from "./dto/create-contributor-membership.dto";
import { UUID } from "../../types/common.types";

@Controller("contributor-memberships")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ContributorMembershipsController {
  constructor(
    private readonly contributorMembershipService: ContributorMembershipService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.UPDATE_CONTRIBUTOR)
  async create(
    @Body() dto: CreateContributorMembershipDto,
    @CurrentUser() user: AuthUser,
  ) {
    const contributorMembership =
      await this.contributorMembershipService.createContributorMembership(
        {
          parentContributorId: dto.parentContributorId,
          memberContributorId: dto.memberContributorId,
          createdById: user.id,
        },
        user,
      );
    return {
      message: "Contributor membership created successfully",
      data: contributorMembership,
    };
  }

  @Get()
  @Permissions(PERMISSIONS.READ_CONTRIBUTOR)
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query("size") size = "10",
    @Query("page") page = "0",
    @Query("parentContributorId", new ParseUUIDPipe({ optional: true })) parentContributorId?: UUID,
    @Query("memberContributorId", new ParseUUIDPipe({ optional: true })) memberContributorId?: UUID,
  ) {
    const data =
      await this.contributorMembershipService.fetchContributorMemberships({
        size: Number(size),
        page: Number(page),
        filters:
          parentContributorId || memberContributorId
            ? { parentContributorId, memberContributorId }
            : undefined,
        user,
      });
    return {
      message: "Contributor memberships fetched successfully",
      data,
    };
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.UPDATE_CONTRIBUTOR)
  async remove(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.contributorMembershipService.deleteContributorMembership(
      id,
      user,
    );
  }
}
