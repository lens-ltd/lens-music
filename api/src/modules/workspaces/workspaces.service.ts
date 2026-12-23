import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { canInWorkspace } from '../../common/workspace-scope';
import { UserStatus } from '../../constants/user.constants';
import { WorkspaceAction, WorkspaceRole } from '../../constants/workspace.constants';
import { Label } from '../../entities/label.entity';
import { User } from '../../entities/user.entity';
import { WorkspaceInvitation } from '../../entities/workspace-invitation.entity';
import { WorkspaceMember } from '../../entities/workspace-member.entity';
import { Workspace } from '../../entities/workspace.entity';
import { UUID } from '../../types/common.types';
import { PermissionResolver } from '../access/permission-resolver.service';
import { AuthService } from '../auth/auth.service';
import {
  AddWorkspaceMemberDto,
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
} from './dto/workspace.dto';

/** What became of an address that was added to a workspace. */
export type AddMemberOutcome = 'ADDED' | 'INVITED' | 'WAITING_FOR_EMAIL';

/** Workspaces, who is in them, and a label's roster (ACCT-1, ACCT-5). */
/** People and artists of one workspace shown at once; far above any real one, but not without end. */
const MAX_ROWS = 500;

@Injectable()
export class WorkspacesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly resolver: PermissionResolver,
    private readonly authService: AuthService,
  ) {}

  private assertCan(user: AuthUser, workspaceId: UUID, action: WorkspaceAction): void {
    if (!canInWorkspace(user, workspaceId, 'VIEW')) {
      // The same answer whether or not it exists.
      throw new NotFoundException('Workspace not found');
    }
    if (!canInWorkspace(user, workspaceId, action)) {
      throw new ForbiddenException('Only an owner of this workspace can do this');
    }
  }

  async list(user: AuthUser) {
    return (await this.resolver.resolve(user.id))?.workspaces ?? [];
  }

  async create(dto: CreateWorkspaceDto, user: AuthUser) {
    const id = await this.dataSource.transaction(async (manager) => {
      const workspace = await manager.getRepository(Workspace).save(
        manager.getRepository(Workspace).create({ name: dto.name, type: dto.type, createdById: user.id }),
      );
      await manager.getRepository(WorkspaceMember).save(
        manager.getRepository(WorkspaceMember).create({
          workspaceId: workspace.id,
          userId: user.id,
          role: WorkspaceRole.OWNER,
          createdById: user.id,
        }),
      );
      return workspace.id;
    });
    this.resolver.invalidateUser(user.id);
    return this.read(id);
  }

  async detail(id: UUID, user: AuthUser) {
    this.assertCan(user, id, 'VIEW');
    return this.read(id);
  }

  private async read(id: UUID) {
    const workspace = await this.dataSource.getRepository(Workspace).findOne({
      where: { id },
      relations: { defaultLabel: true },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    return {
      id: workspace.id,
      name: workspace.name,
      type: workspace.type,
      isPersonal: Boolean(workspace.personalUserId),
      defaultLabel: workspace.defaultLabel
        ? { id: workspace.defaultLabel.id, name: workspace.defaultLabel.name }
        : null,
      payoutCurrency: workspace.payoutCurrency,
      createdAt: workspace.createdAt,
    };
  }

  async update(id: UUID, dto: UpdateWorkspaceDto, user: AuthUser) {
    this.assertCan(user, id, 'MANAGE');
    if (dto.defaultLabelId) {
      const owned = await this.dataSource
        .getRepository(Label)
        .exist({ where: { id: dto.defaultLabelId, workspaceId: id } });
      if (!owned) throw new NotFoundException('Label not found in this workspace');
    }
    await this.dataSource.getRepository(Workspace).update(id, {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.type !== undefined ? { type: dto.type } : {}),
      ...(dto.defaultLabelId !== undefined ? { defaultLabelId: dto.defaultLabelId } : {}),
      ...(dto.payoutCurrency ? { payoutCurrency: dto.payoutCurrency } : {}),
      lastUpdatedById: user.id,
    });
    // The name and type are part of every member's session.
    this.resolver.invalidateAll();
    return this.read(id);
  }

  /** Members, and the addresses still waiting. Waiting ones are shown to owners only. */
  async members(id: UUID, user: AuthUser) {
    this.assertCan(user, id, 'VIEW');
    const [members, invitations] = await Promise.all([
      this.dataSource.query(
        `SELECT u."id" AS "userId", u."name", u."email", m."role", m."created_at" AS "joinedAt",
           COALESCE(w."personal_user_id" = u."id", false) AS "isWorkspacePerson"
         FROM "workspace_members" m
         JOIN "user" u ON u."id" = m."user_id" JOIN "workspaces" w ON w."id" = m."workspace_id"
         WHERE m."workspace_id" = $1 ORDER BY m."created_at", lower(u."name") LIMIT ${MAX_ROWS}`,
        [id],
      ),
      canInWorkspace(user, id, 'MANAGE')
        ? this.dataSource.query(
            `SELECT "id", "email", "role", "created_at" AS "invitedAt"
             FROM "workspace_invitations" WHERE "workspace_id" = $1 ORDER BY "created_at" LIMIT ${MAX_ROWS}`,
            [id],
          )
        : [],
    ]);
    return { members, invitations };
  }

  /**
   * Adds someone by email. An account that proved the address joins now. Any
   * other address gets a place that is taken up once it is proved: through
   * the Lens invitation sent here, or by confirming an account made already.
   */
  async addMember(
    id: UUID,
    dto: AddWorkspaceMemberDto,
    user: AuthUser,
  ): Promise<{ outcome: AddMemberOutcome }> {
    this.assertCan(user, id, 'MANAGE');
    const email = dto.email.toLowerCase();
    const account = await this.dataSource.getRepository(User).findOne({ where: { email } });

    if (account) {
      if (account.status !== UserStatus.ACTIVE) {
        throw new ConflictException('This account is not active');
      }
      const member = await this.dataSource
        .getRepository(WorkspaceMember)
        .exist({ where: { workspaceId: id, userId: account.id } });
      if (member) throw new ConflictException('This person is already a member');
      if (account.emailVerifiedAt) {
        await this.dataSource.getRepository(WorkspaceMember).save({
          workspaceId: id,
          userId: account.id,
          role: dto.role,
          invitedById: user.id,
          createdById: user.id,
        });
        this.resolver.invalidateUser(account.id);
        return { outcome: 'ADDED' };
      }
    }

    const invitations = this.dataSource.getRepository(WorkspaceInvitation);
    const existing = await invitations.findOne({ where: { workspaceId: id, email } });
    const invitation = await invitations.save({
      ...(existing ?? {}),
      workspaceId: id,
      email,
      role: dto.role,
      invitedById: user.id,
      createdById: existing?.createdById ?? user.id,
    });
    if (account) return { outcome: 'WAITING_FOR_EMAIL' };
    try {
      await this.authService.inviteToWorkspace(email, user.id);
    } catch (error) {
      // No email went out, so do not show an invitation nobody received.
      if (!existing) await invitations.delete(invitation.id);
      throw error;
    }
    return { outcome: 'INVITED' };
  }

  async cancelInvitation(id: UUID, invitationId: UUID, user: AuthUser): Promise<void> {
    this.assertCan(user, id, 'MANAGE');
    const result = await this.dataSource
      .getRepository(WorkspaceInvitation)
      .delete({ id: invitationId, workspaceId: id });
    if (!result.affected) throw new NotFoundException('Invitation not found');
  }

  /**
   * Locks the workspace, so two owners stepping down at once cannot leave it
   * without one, and returns the membership to change.
   */
  private async lockMember(manager: EntityManager, id: UUID, userId: UUID) {
    const workspace = await manager
      .getRepository(Workspace)
      .findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
    const member = await manager
      .getRepository(WorkspaceMember)
      .findOne({ where: { workspaceId: id, userId } });
    if (!member) throw new NotFoundException('Member not found');
    if (workspace.personalUserId === userId) {
      throw new ConflictException('A person always stays an owner of their own workspace');
    }
    return member;
  }

  private async assertAnotherOwner(manager: EntityManager, id: UUID, userId: UUID): Promise<void> {
    const [{ count }]: [{ count: number }] = await manager.query(
      `SELECT COUNT(*)::int AS "count" FROM "workspace_members"
       WHERE "workspace_id" = $1 AND "user_id" <> $2 AND "role" = 'OWNER'`,
      [id, userId],
    );
    if (count === 0) throw new ConflictException('A workspace needs at least one owner');
  }

  async updateMember(id: UUID, userId: UUID, role: WorkspaceRole, user: AuthUser): Promise<void> {
    this.assertCan(user, id, 'MANAGE');
    await this.dataSource.transaction(async (manager) => {
      const member = await this.lockMember(manager, id, userId);
      if (member.role === WorkspaceRole.OWNER && role !== WorkspaceRole.OWNER) {
        await this.assertAnotherOwner(manager, id, userId);
      }
      await manager
        .getRepository(WorkspaceMember)
        .update(member.id, { role, lastUpdatedById: user.id });
    });
    this.resolver.invalidateUser(userId);
  }

  /** An owner removes anyone; a member removes themselves, which is leaving. */
  async removeMember(id: UUID, userId: UUID, user: AuthUser): Promise<void> {
    this.assertCan(user, id, userId === user.id ? 'VIEW' : 'MANAGE');
    await this.dataSource.transaction(async (manager) => {
      const member = await this.lockMember(manager, id, userId);
      if (member.role === WorkspaceRole.OWNER) await this.assertAnotherOwner(manager, id, userId);
      await manager.getRepository(WorkspaceMember).delete(member.id);
    });
    this.resolver.invalidateUser(userId);
  }

  /**
   * The workspace's artists (ACCT-5): its contributors that are a primary
   * artist somewhere, or have not been credited at all yet.
   */
  async roster(id: UUID, user: AuthUser) {
    this.assertCan(user, id, 'VIEW');
    return this.dataSource.query(
      `SELECT c."id", c."name", c."display_name" AS "displayName", c."type",
         c."verification_status" AS "verificationStatus",
         COALESCE(r."total", 0)::int AS "releaseCount", COALESCE(r."live", 0)::int AS "liveCount"
       FROM "contributors" c
       LEFT JOIN LATERAL (
         SELECT COUNT(DISTINCT rel."id") AS "total",
           COUNT(DISTINCT rel."id") FILTER (WHERE rel."status" = 'LIVE') AS "live"
         FROM "release_contributors" rc JOIN "releases" rel ON rel."id" = rc."release_id"
         WHERE rc."contributor_id" = c."id" AND rc."role" = 'PRIMARY_ARTIST'
           AND rel."workspace_id" = $1 AND rel."deleted_at" IS NULL
       ) r ON true
       WHERE c."workspace_id" = $1 AND c."deleted_at" IS NULL
         AND (r."total" > 0
           OR NOT EXISTS (SELECT 1 FROM "release_contributors" rc WHERE rc."contributor_id" = c."id")
              AND NOT EXISTS (SELECT 1 FROM "track_contributors" tc JOIN "tracks" t ON t."id" = tc."track_id"
                WHERE tc."contributor_id" = c."id" AND t."deleted_at" IS NULL))
       ORDER BY lower(COALESCE(c."display_name", c."name")) LIMIT ${MAX_ROWS}`,
      [id],
    );
  }

  /**
   * Staff move a release to another workspace. Its credits and label stay as
   * they are, even where they belong to the workspace it came from.
   */
  async moveRelease(releaseId: UUID, workspaceId: UUID, user: AuthUser): Promise<void> {
    const target = await this.dataSource.getRepository(Workspace).exist({ where: { id: workspaceId } });
    if (!target) throw new NotFoundException('Workspace not found');
    const [, moved]: [unknown, number] = await this.dataSource.query(
      `UPDATE "releases" SET "workspace_id" = $2, "last_updated_by_id" = $3
       WHERE "id" = $1 AND "deleted_at" IS NULL`,
      [releaseId, workspaceId, user.id],
    );
    if (!moved) throw new NotFoundException('Release not found');
  }
}
