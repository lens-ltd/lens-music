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
} from "@nestjs/common";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { PERMISSIONS } from "../../constants/permission.constants";
import {
  CurrentUser,
  AuthUser,
} from "../../common/decorators/current-user.decorator";
import { ContributorService } from "./contributors.service";
import { CreateContributorDto } from "./dto/create-contributor.dto";
import { UpdateContributorDto } from "./dto/update-contributor.dto";
import { AssignContributorManagerDto } from "./dto/assign-contributor-manager.dto";
import { Audited } from "../audit/audited.decorator";
import { UUID } from "../../types/common.types";
import { ContributorVerificationStatus } from "../../constants/contributor.constants";

@Controller("contributors")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ContributorsController {
  constructor(private readonly contributorService: ContributorService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.CREATE_CONTRIBUTOR)
  async create(
    @Body() dto: CreateContributorDto,
    @CurrentUser() user: AuthUser,
  ) {
    const contributor = await this.contributorService.create(dto, user);
    return { message: "Contributor created successfully", data: contributor };
  }

  @Get()
  @Permissions(PERMISSIONS.READ_CONTRIBUTOR)
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query("size") size = "10",
    @Query("page") page = "0",
    @Query("type") type?: string,
    @Query("searchKey") searchKey?: string,
    @Query("searchName") searchName?: string,
    @Query("verificationStatus") verificationStatus?: string,
    @Query("includeShared") includeShared?: string,
  ) {
    const verificationStatuses = (verificationStatus ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter((value): value is ContributorVerificationStatus =>
        Object.values(ContributorVerificationStatus).includes(
          value as ContributorVerificationStatus,
        ),
      );
    const data = await this.contributorService.findAll({
      size: Number(size),
      page: Number(page),
      type,
      verificationStatuses,
      searchKey: searchKey || searchName,
      includeShared: includeShared === "true",
      user,
    });
    return { message: "Contributors fetched successfully", data };
  }

  @Get(":id/managers")
  @Permissions(PERMISSIONS.ASSIGN_CONTRIBUTOR_MANAGER)
  async listManagers(@Param("id", ParseUUIDPipe) id: string) {
    const managers = await this.contributorService.listManagers(id);
    return {
      message: "Contributor managers fetched successfully",
      data: managers,
    };
  }

  @Post(":id/managers")
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.ASSIGN_CONTRIBUTOR_MANAGER)
  async assignManager(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AssignContributorManagerDto,
    @CurrentUser() user: AuthUser,
  ) {
    const manager = await this.contributorService.assignManager(
      id,
      dto.userId,
      user.id,
    );
    return {
      message: "Contributor manager assigned successfully",
      data: manager,
    };
  }

  @Delete(":id/managers/:userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.ASSIGN_CONTRIBUTOR_MANAGER)
  async unassignManager(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("userId", ParseUUIDPipe) userId: string,
  ) {
    await this.contributorService.unassignManager(id, userId);
  }

  @Get(":id")
  @Permissions(PERMISSIONS.READ_CONTRIBUTOR)
  async findOne(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const contributor = await this.contributorService.findOne(id, user);
    if (!contributor) {
      throw new NotFoundException("Contributor not found");
    }
    return { message: "Contributor fetched successfully", data: contributor };
  }

  @Patch(":id")
  @Permissions(PERMISSIONS.UPDATE_CONTRIBUTOR)
  @Audited("contributor")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateContributorDto,
    @CurrentUser() user: AuthUser,
  ) {
    const contributor = await this.contributorService.update(
      id,
      dto,
      user.id,
      user,
    );
    return { message: "Contributor updated successfully", data: contributor };
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(PERMISSIONS.DELETE_CONTRIBUTOR)
  async remove(
    @Param("id", ParseUUIDPipe) id: UUID,
    @CurrentUser() user: AuthUser,
  ) {
    await this.contributorService.remove(id, user);
  }
}
