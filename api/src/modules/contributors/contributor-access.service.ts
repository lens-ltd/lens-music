import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { canInWorkspace } from '../../common/workspace-scope';
import { Contributor } from '../../entities/contributor.entity';
import { ContributorManager } from '../../entities/contributor-manager.entity';
import { ContributorVerificationStatus } from '../../constants/contributor.constants';
import { PERMISSIONS } from '../../constants/permission.constants';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { UUID } from '../../types/common.types';

/**
 * Who may change a contributor: editors of the workspace that owns it, users
 * assigned to manage it, and anyone who can assign managers.
 */
@Injectable()
export class ContributorAccessService {
  constructor(
    @InjectRepository(ContributorManager)
    private readonly managerRepository: Repository<ContributorManager>,
    @InjectRepository(Contributor)
    private readonly contributorRepository: Repository<Contributor>,
  ) {}

  hasAssignPermission(user?: AuthUser | null): boolean {
    return Boolean(
      user?.permissions?.includes(PERMISSIONS.ASSIGN_CONTRIBUTOR_MANAGER),
    );
  }

  async isAssignedManager(
    userId: UUID,
    contributorId: UUID,
  ): Promise<boolean> {
    const row = await this.managerRepository.findOne({
      where: { userId, contributorId },
      select: ['id'],
    });
    return Boolean(row);
  }

  async canManage(
    user: AuthUser | undefined,
    contributorId: UUID,
  ): Promise<boolean> {
    if (!user?.id) {
      return false;
    }
    if (this.hasAssignPermission(user)) {
      return true;
    }
    const contributor = await this.contributorRepository.findOne({
      where: { id: contributorId },
      select: ['id', 'workspaceId'],
    });
    if (canInWorkspace(user, contributor?.workspaceId, 'EDIT')) return true;
    return this.isAssignedManager(user.id, contributorId);
  }

  /** Own, managed, verified, or staff. Any other contributor is not found. */
  async assertCanSee(user: AuthUser | undefined, contributorId: UUID): Promise<void> {
    if (user?.permissions?.includes(PERMISSIONS.READ_ALL_CONTRIBUTORS)) return;
    const contributor = await this.contributorRepository.findOne({
      where: { id: contributorId },
      select: ['id', 'workspaceId', 'verificationStatus'],
    });
    const visible =
      contributor &&
      (canInWorkspace(user, contributor.workspaceId, 'VIEW') ||
        contributor.verificationStatus === ContributorVerificationStatus.VERIFIED ||
        (user && (await this.isAssignedManager(user.id, contributorId))));
    if (!visible) throw new NotFoundException('Contributor not found');
  }

  async assertCanManage(
    user: AuthUser | undefined,
    contributorId: UUID,
  ): Promise<void> {
    const allowed = await this.canManage(user, contributorId);
    if (!allowed) {
      throw new ForbiddenException(
        'Only editors of the workspace this contributor belongs to, or its managers, can do this',
      );
    }
  }
}
