import { activeWorkspaceId, canInWorkspace } from "../../common/workspace-scope";
import { PersonRef, personRef } from "../../common/person-ref";
import { PERMISSIONS } from "../../constants/permission.constants";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { FindOptionsWhere, ILike, Raw, Repository } from "typeorm";
import { Contributor } from "../../entities/contributor.entity";
import { ContributorManager } from "../../entities/contributor-manager.entity";
import { User } from "../../entities/user.entity";
import {
  MAX_PAGE_SIZE,
  getPagination,
  getPagingData,
  Pagination,
} from "../../helpers/pagination.helper";
import { UUID } from "../../types/common.types";
import { phoneSearchDigits } from "../../helpers/phone.helper";
import { CreateContributorDto } from "./dto/create-contributor.dto";
import { UpdateContributorDto } from "./dto/update-contributor.dto";
import { ContributorMembership } from "../../entities/contributor-membership.entity";
import { isValidIsni, normalizeIsni } from "../../helpers/releases.helper";
import {
  ContributorVerificationStatus,
  VERIFIED_IDENTITY_FIELDS,
} from "../../constants/contributor.constants";
import { VerificationService } from "./verification.service";
import { ContributorAccessService } from "./contributor-access.service";
import { CatalogUsageService } from "../catalog-access/catalog-usage.service";
import { AuthUser } from "../../common/decorators/current-user.decorator";

/** Who manages a contributor; read by the staff who choose them. */
export interface ShownManager {
  id: UUID;
  contributorId: UUID;
  userId: UUID;
  createdAt: Date;
  user: PersonRef | null;
}

const shownManager = (manager: ContributorManager): ShownManager => ({
  id: manager.id,
  contributorId: manager.contributorId,
  userId: manager.userId,
  createdAt: manager.createdAt,
  user: personRef(manager.user, { withEmail: true }),
});

export type ContributorDetailsResponse = Contributor & {
  currentUserIsManager?: boolean;
  currentUserCanManage?: boolean;
};

@Injectable()
export class ContributorService {
  constructor(
    @InjectRepository(Contributor)
    private readonly contributorRepository: Repository<Contributor>,
    @InjectRepository(ContributorMembership)
    private readonly contributorMembershipRepository: Repository<ContributorMembership>,
    @InjectRepository(ContributorManager)
    private readonly managerRepository: Repository<ContributorManager>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly contributorAccess: ContributorAccessService,
    private readonly catalogUsage: CatalogUsageService,
    private readonly verification: VerificationService,
  ) {}

  private getPrioritizedContributorName({
    displayName,
    name,
    fallbackName,
  }: {
    displayName?: string;
    name?: string;
    fallbackName?: string;
  }): string | undefined {
    return name || displayName || fallbackName;
  }

  async create(
    dto: CreateContributorDto,
    user: AuthUser,
  ): Promise<Contributor> {
    const createdById = user.id;
    const workspaceId = activeWorkspaceId(user, 'EDIT');
    if (dto.parentContributorId) {
      await this.contributorAccess.assertCanManage(user, dto.parentContributorId);
    }
    if (dto.isni?.trim()) {
      if (!isValidIsni(dto.isni)) {
        throw new BadRequestException("ISNI format is invalid");
      }
      dto.isni = normalizeIsni(dto.isni);
    }
    const prioritizedName = this.getPrioritizedContributorName({
      name: dto.name?.trim(),
      displayName: dto.displayName.trim(),
    });

    const contributor = this.contributorRepository.create({
      name: prioritizedName,
      email: dto.email,
      phoneNumber: dto.phoneNumber,
      country: dto.country,
      gender: dto.gender,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      displayName: dto.displayName.trim(),
      profileLinks: dto.profileLinks,
      status: dto.status,
      verificationStatus: ContributorVerificationStatus.NOT_VERIFIED,
      type: dto.type,
      ipn: dto.ipn,
      ipi: dto.ipi,
      isni: dto.isni,
      workspaceId,
      createdById,
    });

    const savedContributor = await this.contributorRepository.save(contributor);

    if (dto.parentContributorId) {
      await this.contributorMembershipRepository.save({
        parentContributorId: dto?.parentContributorId,
        memberContributorId: savedContributor?.id,
        createdById,
      });
    }
    return savedContributor;
  }

  /**
   * The contributors a user may see: their workspace's own and the ones they
   * are assigned to manage. `includeShared` adds verified contributors of
   * other workspaces, to credit; those are found by name only, so a search
   * cannot be used to learn whose phone or email something is.
   */
  async findAll({
    size,
    page,
    type,
    verificationStatuses,
    searchKey,
    includeShared,
    user,
  }: {
    size?: number;
    page?: number;
    type?: string;
    verificationStatuses?: ContributorVerificationStatus[];
    searchKey?: string;
    includeShared?: boolean;
    user: AuthUser;
  }): Promise<Pagination> {
    const { take, skip } = getPagination({ size, page });
    const readsAll = Boolean(
      user.permissions?.includes(PERMISSIONS.READ_ALL_CONTRIBUTORS),
    );
    const query = this.contributorRepository
      .createQueryBuilder("contributor")
      .orderBy("contributor.createdAt", "DESC")
      .take(take)
      .skip(skip);

    if (type) query.andWhere("contributor.type = :type", { type });
    if (verificationStatuses?.length) {
      query.andWhere("contributor.verificationStatus IN (:...verificationStatuses)", {
        verificationStatuses,
      });
    }

    const search = searchKey?.trim();
    const pattern = `%${search?.replace(/[\\%_]/g, "\\$&")}%`;
    // Phones are stored as E.164, so "0788 123 456" and "+250788123456"
    // should find the same person: compare digits only.
    const digits = search ? phoneSearchDigits(search) : undefined;
    const byName = search
      ? "(contributor.name ILIKE :pattern OR contributor.displayName ILIKE :pattern)"
      : "TRUE";
    const byAnything = search
      ? `(contributor.name ILIKE :pattern OR contributor.displayName ILIKE :pattern
          OR contributor.email ILIKE :pattern OR contributor.phoneNumber ILIKE :pattern
          OR contributor.country ILIKE :pattern
          ${digits ? "OR regexp_replace(contributor.phoneNumber, '[^0-9]', '', 'g') LIKE :phoneDigits" : ""})`
      : "TRUE";
    query.setParameters({ pattern, phoneDigits: `%${digits}%` });

    if (readsAll) {
      query.andWhere(byAnything);
    } else {
      const own = `(contributor.workspaceId = :workspaceId OR EXISTS (
        SELECT 1 FROM "contributor_managers" cm
        WHERE cm."contributor_id" = contributor.id AND cm."user_id" = :userId))`;
      const shared = includeShared
        ? ` OR (contributor.verificationStatus = :verified AND ${byName})`
        : "";
      query
        .andWhere(`((${own} AND ${byAnything})${shared})`)
        .setParameters({
          workspaceId: activeWorkspaceId(user),
          userId: user.id,
          verified: ContributorVerificationStatus.VERIFIED,
        });
    }

    const data = await query.getManyAndCount();
    return getPagingData({ data, size, page });
  }

  async findOne(
    id: UUID,
    currentUser?: AuthUser,
  ): Promise<ContributorDetailsResponse | null> {
    const contributor = await this.contributorRepository.findOne({
      where: { id },
      relations: {
        parentMemberships: true,
        childMemberships: true,
      },
    });
    if (!contributor) {
      return null;
    }
    // A verified contributor of another workspace can be looked up; the
    // response keeps only its name and type. Any other is not found.
    if (
      currentUser &&
      !currentUser.permissions?.includes(PERMISSIONS.READ_ALL_CONTRIBUTORS) &&
      !canInWorkspace(currentUser, contributor.workspaceId, "VIEW") &&
      contributor.verificationStatus !== ContributorVerificationStatus.VERIFIED &&
      !(await this.contributorAccess.isAssignedManager(currentUser.id, id))
    ) {
      return null;
    }

    const currentUserIsManager = currentUser?.id
      ? await this.contributorAccess.isAssignedManager(currentUser.id, id)
      : false;
    const currentUserCanManage = await this.contributorAccess.canManage(
      currentUser,
      id,
    );

    return Object.assign(contributor, {
      currentUserIsManager,
      currentUserCanManage,
    });
  }

  async listManagers(contributorId: UUID): Promise<ShownManager[]> {
    const contributor = await this.contributorRepository.findOne({
      where: { id: contributorId },
      select: ["id"],
    });
    if (!contributor) {
      throw new NotFoundException("Contributor not found");
    }

    const managers = await this.managerRepository.find({
      where: { contributorId },
      relations: { user: true },
      order: { createdAt: "DESC" },
      take: MAX_PAGE_SIZE,
    });
    return managers.map(shownManager);
  }

  async assignManager(
    contributorId: UUID,
    userId: UUID,
    assignedById: UUID,
  ): Promise<ShownManager> {
    const contributor = await this.contributorRepository.findOne({
      where: { id: contributorId },
      select: ["id"],
    });
    if (!contributor) {
      throw new NotFoundException("Contributor not found");
    }

    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ["id", "name", "email"],
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    const existing = await this.managerRepository.findOne({
      where: { contributorId, userId },
    });
    if (existing) {
      throw new ConflictException(
        "User is already a manager of this contributor",
      );
    }

    const saved = await this.managerRepository.save(
      this.managerRepository.create({
        contributorId,
        userId,
        createdById: assignedById,
      }),
    );

    return shownManager({ ...saved, user });
  }

  async unassignManager(
    contributorId: UUID,
    userId: UUID,
  ): Promise<void> {
    const existing = await this.managerRepository.findOne({
      where: { contributorId, userId },
    });
    if (!existing) {
      throw new NotFoundException("Manager assignment not found");
    }
    await this.managerRepository.remove(existing);
  }

  async update(
    id: UUID,
    dto: UpdateContributorDto,
    lastUpdatedById: UUID,
    actor?: AuthUser,
  ): Promise<Contributor> {
    await this.contributorAccess.assertCanManage(actor, id);

    if (dto.isni !== undefined) {
      if (dto.isni?.trim()) {
        if (!isValidIsni(dto.isni)) {
          throw new BadRequestException("ISNI format is invalid");
        }
        dto.isni = normalizeIsni(dto.isni);
      } else {
        dto.isni = undefined;
      }
    }

    return this.contributorRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Contributor);
      // Locked, so a decision taken at the same moment is already in what is read next.
      await repository.findOne({ where: { id }, select: ["id"], lock: { mode: "pessimistic_write" } });
      const contributor = await repository.findOne({
        where: { id },
        relations: { parentMemberships: true, childMemberships: true },
      });
      if (!contributor) {
        throw new NotFoundException("Contributor not found");
      }
      const checked = VERIFIED_IDENTITY_FIELDS.map((field) => contributor[field] || null);

      if (dto.displayName !== undefined) {
        contributor.displayName = dto.displayName.trim();
      }
      if (dto.name !== undefined) {
        contributor.name =
          dto.name.trim() || contributor.displayName || contributor.name;
      }
      if (dto.email !== undefined) contributor.email = dto.email;
      if (dto.phoneNumber !== undefined)
        contributor.phoneNumber = dto.phoneNumber;
      if (dto.country !== undefined) contributor.country = dto.country;
      if (dto.gender !== undefined) contributor.gender = dto.gender;
      if (dto.dateOfBirth !== undefined) {
        contributor.dateOfBirth = dto.dateOfBirth
          ? new Date(dto.dateOfBirth)
          : undefined;
      }
      if (dto.profileLinks !== undefined)
        contributor.profileLinks = dto.profileLinks;
      if (dto.status !== undefined) contributor.status = dto.status;
      if (dto.type !== undefined) contributor.type = dto.type;
      if (dto.ipn !== undefined) contributor.ipn = dto.ipn;
      if (dto.ipi !== undefined) contributor.ipi = dto.ipi;
      if (dto.isni !== undefined) contributor.isni = dto.isni;

      contributor.lastUpdatedById = lastUpdatedById;

      const isNewIdentity = VERIFIED_IDENTITY_FIELDS.some(
        (field, index) => (contributor[field] || null) !== checked[index],
      );
      const saved = await repository.save(contributor);
      if (
        isNewIdentity &&
        saved.verificationStatus === ContributorVerificationStatus.VERIFIED &&
        !actor?.permissions?.includes(PERMISSIONS.VERIFY_CONTRIBUTOR)
      ) {
        await this.verification.closeForNewIdentity(manager, id, lastUpdatedById);
        saved.verificationStatus = ContributorVerificationStatus.NOT_VERIFIED;
      }
      return saved;
    });
  }

  async remove(id: UUID, actor?: AuthUser): Promise<void> {
    await this.contributorAccess.assertCanManage(actor, id);

    await this.catalogUsage.deleteContributor(id);
  }
}
