import { NotificationKind } from '../../entities/notification.entity';
import { tellPerson } from '../notifications/tell-person';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { errorText } from '../../common/safe-log';
import { canInWorkspace } from '../../common/workspace-scope';
import { isDeletedAddress } from '../../constants/account.constants';
import { SplitShare, SplitShareStatus, SplitSheet, SplitSheetStatus } from '../../entities/split.entity';
import { Track } from '../../entities/track.entity';
import { User } from '../../entities/user.entity';
import { Workspace } from '../../entities/workspace.entity';
import { UUID } from '../../types/common.types';
import { EmailService } from '../email/email.service';
import { ProposeSplitDto } from './dto/splits.dto';

const FULL = 10_000;
/** Shares shown to one person at once, newest first. */
const MAX_ROWS = 200;

/** Royalty splits (MONEY-5): proposed by the owner, in force once every payee has accepted. */
@Injectable()
export class SplitsService {
  private readonly logger = new Logger(SplitsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly email: EmailService,
  ) {}

  /** Money is for the owners of the workspace the release belongs to. */
  private async ownedTrack(trackId: UUID, user: AuthUser): Promise<Track> {
    const track = await this.dataSource
      .getRepository(Track)
      .findOne({ where: { id: trackId }, relations: { release: { workspace: true } } });
    if (!track?.release || !canInWorkspace(user, track.release.workspaceId, 'VIEW')) {
      throw new NotFoundException('Track not found');
    }
    if (!canInWorkspace(user, track.release.workspaceId, 'MANAGE')) {
      throw new ForbiddenException('Only an owner of this workspace can see or change its splits');
    }
    if (track.revisionOfId) throw new ConflictException('Change the split on the release itself');
    return track;
  }

  /** The sheets of a track, newest first. */
  async list(trackId: UUID, user: AuthUser) {
    await this.ownedTrack(trackId, user);
    const sheets = await this.dataSource.getRepository(SplitSheet).find({
      where: { trackId },
      relations: { shares: true },
      order: { createdAt: 'DESC' },
      take: 20,
    });
    return sheets.map(({ id, effectiveFrom, status, createdAt, shares = [] }) => ({
      id,
      effectiveFrom,
      status,
      createdAt,
      shares: shares
        .sort((a, b) => Number(a.email !== null) - Number(b.email !== null) || b.basisPoints - a.basisPoints)
        .map((share) => ({
          id: share.id,
          email: share.email,
          basisPoints: share.basisPoints,
          status: share.status,
        })),
    }));
  }

  async propose(trackId: UUID, dto: ProposeSplitDto, user: AuthUser) {
    const track = await this.ownedTrack(trackId, user);
    const asked = new Map(dto.shares.map(({ email, basisPoints }) => [email, basisPoints]));
    if (asked.size !== dto.shares.length) throw new BadRequestException('Each person can have one share');
    const total = dto.shares.reduce((sum, { basisPoints }) => sum + basisPoints, dto.ownerBasisPoints);
    if (total !== FULL) throw new BadRequestException('The shares must add up to exactly 100%');

    await this.dataSource.transaction(async (manager) => {
      await this.lockTrack(manager, trackId);
      // Whoever has a share now must agree to a change of it, and to losing it.
      // A deleted account can agree to nothing, so its share is the owner's to change.
      const gone = new Map<string, { userId: UUID; workspaceId: UUID }>();
      for (const { email, userId, workspaceId } of await this.payeesInForce(manager, trackId, dto.effectiveFrom)) {
        if (isDeletedAddress(email)) gone.set(email, { userId, workspaceId });
        else if (!asked.has(email)) asked.set(email, 0);
      }
      for (const email of asked.keys()) {
        if (isDeletedAddress(email) && !gone.has(email)) throw new BadRequestException('That account was deleted');
      }
      if (!asked.size && !gone.size) throw new BadRequestException('Add at least one person to share with');
      await manager
        .getRepository(SplitSheet)
        .update({ trackId, status: SplitSheetStatus.WAITING }, { status: SplitSheetStatus.WITHDRAWN });
      const sheet = await manager
        .getRepository(SplitSheet)
        .save({
          trackId,
          effectiveFrom: dto.effectiveFrom,
          createdById: user.id,
          status: [...asked.keys()].every((email) => gone.has(email)) ? SplitSheetStatus.ACTIVE : SplitSheetStatus.WAITING,
        });
      await manager.getRepository(SplitShare).insert([
        {
          sheetId: sheet.id,
          email: null,
          basisPoints: dto.ownerBasisPoints,
          status: SplitShareStatus.ACCEPTED,
          answeredAt: new Date(),
        },
        ...[...asked].map(([email, basisPoints]) => ({
          sheetId: sheet.id,
          email,
          basisPoints,
          ...(gone.has(email) ? { ...gone.get(email), status: SplitShareStatus.ACCEPTED, answeredAt: new Date() } : {}),
        })),
      ]);
    });

    const workspaceName = track.release?.workspace?.name ?? '';
    for (const [email, basisPoints] of asked) {
      if (isDeletedAddress(email)) continue;
      await this.send(() =>
        tellPerson(this.dataSource.manager, { email }, {
          kind: NotificationKind.SPLIT_REQUESTED, subject: track.title, path: '/splits',
        }),
      );
      await this.send(() =>
        this.email.sendSplitRequestEmail({ to: email, trackTitle: track.title, workspaceName, basisPoints }),
      );
    }
    return this.list(trackId, user);
  }

  /** Takes back a sheet that not everyone has answered. */
  async withdraw(trackId: UUID, user: AuthUser) {
    await this.ownedTrack(trackId, user);
    const withdrawn = await this.dataSource
      .transaction(async (manager) => {
        await this.lockTrack(manager, trackId);
        return manager
          .getRepository(SplitSheet)
          .update({ trackId, status: SplitSheetStatus.WAITING }, { status: SplitSheetStatus.WITHDRAWN });
      });
    if (!withdrawn.affected) throw new NotFoundException('There is no split waiting for answers');
    return this.list(trackId, user);
  }

  /** What others offered this person, by the address they have confirmed, and what they accepted. */
  async mine(user: AuthUser) {
    return this.dataSource.query(
      `SELECT share.id, share.basis_points AS "basisPoints", share.status, sheet.status AS "sheetStatus",
              sheet.effective_from::text AS "effectiveFrom", sheet.created_at AS "createdAt",
              track.title AS "trackTitle", release.title AS "releaseTitle", workspace.name AS "workspaceName"
         FROM split_shares share
         JOIN split_sheets sheet ON sheet.id = share.sheet_id
         JOIN tracks track ON track.id = sheet.track_id
         JOIN releases release ON release.id = track.release_id
         JOIN workspaces workspace ON workspace.id = release.workspace_id
         JOIN "user" person ON person.id = $1
        WHERE sheet.status IN ('WAITING', 'ACTIVE')
          AND (share.user_id = person.id
            OR share.status = 'WAITING' AND person.email_verified_at IS NOT NULL AND share.email = lower(person.email))
        ORDER BY (share.status = 'WAITING') DESC, sheet.created_at DESC LIMIT ${MAX_ROWS}`,
      [user.id],
    );
  }

  async answer(shareId: UUID, accept: boolean, user: AuthUser) {
    const outcome = await this.dataSource.transaction(async (manager) => {
      const person = await manager.getRepository(User).findOneByOrFail({ id: user.id });
      const share = await manager.getRepository(SplitShare).findOneBy({ id: shareId });
      // Only the address it was sent to, and only once that is proved.
      if (!share?.email || !person.emailVerifiedAt || share.email !== person.email?.toLowerCase()) {
        throw new NotFoundException('Split not found');
      }
      const { trackId } = await manager.getRepository(SplitSheet).findOneByOrFail({ id: share.sheetId });
      await this.lockTrack(manager, trackId);
      const sheet = await manager.getRepository(SplitSheet).findOneByOrFail({ id: share.sheetId });
      const current = await manager.getRepository(SplitShare).findOneByOrFail({ id: shareId });
      if (sheet.status !== SplitSheetStatus.WAITING || current.status !== SplitShareStatus.WAITING) {
        throw new ConflictException('This split is no longer waiting for your answer');
      }
      const workspace = await manager.getRepository(Workspace).findOneByOrFail({ personalUserId: user.id });
      await manager.getRepository(SplitShare).update(shareId, {
        status: accept ? SplitShareStatus.ACCEPTED : SplitShareStatus.DECLINED,
        userId: user.id,
        workspaceId: workspace.id,
        answeredAt: new Date(),
      });
      const open = await manager
        .getRepository(SplitShare)
        .existsBy({ sheetId: sheet.id, status: SplitShareStatus.WAITING });
      const status = !accept
        ? SplitSheetStatus.DECLINED
        : open
          ? SplitSheetStatus.WAITING
          : SplitSheetStatus.ACTIVE;
      if (status !== sheet.status) await manager.getRepository(SplitSheet).update(sheet.id, { status });
      return { status, sheet, email: share.email };
    });
    if (outcome.status !== SplitSheetStatus.WAITING) await this.tellOwner(outcome);
    return this.mine(user);
  }

  /** Two proposals, or a proposal and an answer, take turns. */
  private lockTrack(manager: EntityManager, trackId: UUID) {
    return manager.getRepository(Track).findOne({ where: { id: trackId }, lock: { mode: 'pessimistic_write' } });
  }

  private payeesInForce(
    manager: EntityManager,
    trackId: UUID,
    day: string,
  ): Promise<Array<{ email: string; userId: UUID; workspaceId: UUID }>> {
    return manager.query(
      `SELECT lower(person.email) AS email, share.user_id AS "userId", share.workspace_id AS "workspaceId" FROM split_shares share JOIN "user" person ON person.id = share.user_id
        WHERE share.basis_points > 0 AND share.sheet_id = (
          SELECT id FROM split_sheets WHERE track_id = $1 AND status = 'ACTIVE' AND effective_from <= $2
           ORDER BY effective_from DESC, created_at DESC LIMIT 1)`,
      [trackId, day],
    );
  }

  private async tellOwner({ status, sheet, email }: { status: SplitSheetStatus; sheet: SplitSheet; email: string }) {
    const track = await this.dataSource.getRepository(Track).findOneBy({ id: sheet.trackId });
    const owner = sheet.createdById
      ? await this.dataSource.getRepository(User).findOneBy({ id: sheet.createdById })
      : null;
    const to = owner?.email;
    if (!track || !owner || !to) return;
    const path = `/releases/${track.releaseId}/manage-tracks/${track.id}`;
    const kind = status === SplitSheetStatus.DECLINED ? NotificationKind.SPLIT_DECLINED : NotificationKind.SPLIT_AGREED;
    await this.send(() => tellPerson(this.dataSource.manager, { userId: owner.id }, { kind, subject: track.title, path }));
    await this.send(() =>
      this.email.sendSplitAnswerEmail({
        to,
        trackTitle: track.title,
        declinedBy: status === SplitSheetStatus.DECLINED ? email : null,
        trackUrl: path,
      }),
    );
  }

  /** The split is saved whatever happens to the email. It also shows under Splits. */
  private async send(email: () => Promise<unknown>): Promise<void> {
    try {
      await email();
    } catch (error) {
      this.logger.warn(`An email about a split was not sent: ${errorText(error)}`);
    }
  }
}
