import { Injectable, NotFoundException } from "@nestjs/common";
import { Repository } from "typeorm";
import { ContributorMembership } from "../../entities/contributor-membership.entity";
import { InjectRepository } from "@nestjs/typeorm";
import {
  getPagination,
  getPagingData,
  Pagination,
} from "../../helpers/pagination.helper";
import { ContributorAccessService } from "./contributor-access.service";
import { AuthUser } from "../../common/decorators/current-user.decorator";
import { PERMISSIONS } from "../../constants/permission.constants";
import { UUID } from "../../types/common.types";

@Injectable()
export class ContributorMembershipService {
  constructor(
    @InjectRepository(ContributorMembership)
    private readonly contributorMembershipRepository: Repository<ContributorMembership>,
    private readonly contributorAccess: ContributorAccessService,
  ) {}

  /**
   * Membership writes require manage rights on the parent contributor.
   */
  async createContributorMembership(
    contributorMembership: Partial<ContributorMembership>,
    actor?: AuthUser,
  ): Promise<ContributorMembership> {
    if (contributorMembership.parentContributorId) {
      await this.contributorAccess.assertCanManage(
        actor,
        contributorMembership.parentContributorId as UUID,
      );
    }
    if (contributorMembership.memberContributorId) {
      await this.contributorAccess.assertCanSee(
        actor,
        contributorMembership.memberContributorId as UUID,
      );
    }
    return this.contributorMembershipRepository.save(contributorMembership);
  }

  async fetchContributorMemberships(query: {
    size: number;
    page: number;
    filters?: { parentContributorId?: UUID; memberContributorId?: UUID };
    user: AuthUser;
  }): Promise<Pagination> {
    const { size, page, filters, user } = query;
    const { take, skip } = getPagination({ size, page });
    const memberships = this.contributorMembershipRepository
      .createQueryBuilder("membership")
      .leftJoinAndSelect("membership.memberContributor", "member")
      .leftJoinAndSelect("membership.parentContributor", "parent")
      .orderBy("membership.createdAt", "DESC")
      .take(take)
      .skip(skip);
    if (filters?.parentContributorId) {
      memberships.andWhere("membership.parentContributorId = :parentId", {
        parentId: filters.parentContributorId,
      });
    }
    if (filters?.memberContributorId) {
      memberships.andWhere("membership.memberContributorId = :memberId", {
        memberId: filters.memberContributorId,
      });
    }
    // Who is in a group is the business of the workspaces on either side of it.
    if (!user.permissions?.includes(PERMISSIONS.READ_ALL_CONTRIBUTORS)) {
      memberships.andWhere(
        `(member.workspaceId IN (:...workspaceIds) OR parent.workspaceId IN (:...workspaceIds)
          OR EXISTS (SELECT 1 FROM "contributor_managers" cm WHERE cm."user_id" = :userId
            AND cm."contributor_id" IN (member.id, parent.id)))`,
        {
          workspaceIds: (user.workspaces ?? []).map((workspace) => workspace.id),
          userId: user.id,
        },
      );
    }
    const contributorMemberships = await memberships.getManyAndCount();
    return getPagingData({ data: contributorMemberships, size, page });
  }

  async deleteContributorMembership(
    id: string,
    actor?: AuthUser,
  ): Promise<void> {
    const membership = await this.contributorMembershipRepository.findOne({
      where: { id },
    });
    if (!membership) {
      throw new NotFoundException("Contributor membership not found");
    }
    // Manage rights required on parent contributor.
    await this.contributorAccess.assertCanManage(
      actor,
      membership.parentContributorId,
    );
    await this.contributorMembershipRepository.delete(id);
  }
}
