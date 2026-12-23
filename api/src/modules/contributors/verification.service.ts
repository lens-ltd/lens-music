import { NotificationEvent } from '../notifications/notification-events';
import { NotificationKind } from '../../entities/notification.entity';
import { tellPerson } from '../notifications/tell-person';
import { NotificationsService } from '../notifications/notifications.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import {
  CONTRIBUTOR_STATUS_OF_REQUEST,
  ContributorVerificationStatus,
  IDENTITY_CHANGED,
  VERIFICATION_CLAIM_MINUTES,
  VERIFICATION_REASONS,
  VerificationRequestStatus,
} from '../../constants/contributor.constants';
import { PERMISSIONS } from '../../constants/permission.constants';
import { ContributorVerificationRequest } from '../../entities/contributor-verification-request.entity';
import { Contributor } from '../../entities/contributor.entity';
import { getPagination, getPagingData } from '../../helpers/pagination.helper';
import { UUID } from '../../types/common.types';
import { EmailService } from '../email/email.service';
import { ContributorAccessService } from './contributor-access.service';
import { VerificationFile } from '../../entities/verification-file.entity';
import { canInWorkspace } from '../../common/workspace-scope';
import { StoredFile, VerificationFilesService } from './verification-files.service';
import { DecideVerificationDto, RequestVerificationDto } from './dto/verification.dto';
import { errorText } from '../../common/safe-log';

const REQUEST_COLUMNS = `
  r."id", r."contributor_id" AS "contributorId", r."status", r."links", r."note",
  r."created_at" AS "createdAt", r."reviewed_at" AS "reviewedAt",
  r."reason_code" AS "reasonCode", r."reason_note" AS "reasonNote",
  r."claimed_at" AS "claimedAt",
  CASE WHEN rq."id" IS NULL THEN NULL ELSE json_build_object('id', rq."id", 'name', rq."name", 'email', rq."email") END AS "requestedBy",
  CASE WHEN rv."id" IS NULL THEN NULL ELSE json_build_object('id', rv."id", 'name', rv."name") END AS "reviewedBy",
  CASE WHEN cl."id" IS NULL THEN NULL ELSE json_build_object('id', cl."id", 'name', cl."name") END AS "claimedBy"`;

const REQUEST_JOINS = `
  LEFT JOIN "user" rq ON rq."id" = r."requested_by_id"
  LEFT JOIN "user" rv ON rv."id" = r."reviewed_by_id"
  LEFT JOIN "user" cl ON cl."id" = r."claimed_by_id"`;

/**
 * Contributor verification (VER-1 to VER-3): an ask carries evidence, a
 * reviewer decides it with a reason, and the contributor's status is whatever
 * the newest ask says. Nothing else writes `verificationStatus`.
 */
@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly contributorAccess: ContributorAccessService,
    private readonly emailService: EmailService,
    private readonly notifications: NotificationsService,
    private readonly files: VerificationFilesService,
  ) {}

  /** Sets the contributor's status from its newest request. */
  private async syncContributor(manager: EntityManager, contributorId: UUID, actorId?: UUID) {
    const latest = await manager.getRepository(ContributorVerificationRequest).findOne({
      where: { contributorId },
      order: { createdAt: 'DESC' },
    });
    await manager.getRepository(Contributor).update(contributorId, {
      verificationStatus: latest
        ? CONTRIBUTOR_STATUS_OF_REQUEST[latest.status]
        : ContributorVerificationStatus.NOT_VERIFIED,
      ...(actorId ? { lastUpdatedById: actorId } : {}),
    });
  }

  /**
   * Ends a verification because the contributor is no longer who was checked.
   * Runs inside the transaction that saves the new identity. Releases already
   * approved are not touched.
   */
  async closeForNewIdentity(manager: EntityManager, contributorId: UUID, actorId: UUID): Promise<void> {
    await manager.getRepository(ContributorVerificationRequest).update(
      { contributorId, status: VerificationRequestStatus.APPROVED },
      {
        status: VerificationRequestStatus.CLOSED,
        reasonCode: IDENTITY_CHANGED,
        reasonNote: null,
        reviewedById: actorId,
        reviewedAt: new Date(),
        lastUpdatedById: actorId,
      },
    );
    await this.syncContributor(manager, contributorId, actorId);
  }

  private claimIsLive(request: Pick<ContributorVerificationRequest, 'claimedById' | 'claimedAt'>) {
    return Boolean(
      request.claimedById &&
        request.claimedAt &&
        Date.now() - new Date(request.claimedAt).getTime() < VERIFICATION_CLAIM_MINUTES * 60_000,
    );
  }

  /**
   * Asks for a contributor to be verified, with evidence. Allowed when the
   * contributor has never been asked about, or the last ask was rejected or
   * sent back for more: that is how a rejection is reopened.
   */
  async request(contributorId: UUID, dto: RequestVerificationDto, actor: AuthUser, uploads: Express.Multer.File[]) {
    await this.contributorAccess.assertCanManage(actor, contributorId);
    const links = [...new Set((dto.links ?? []).map((link) => link.trim()).filter(Boolean))];
    const note = dto.note?.trim() || null;
    if (links.length === 0 && !note && uploads.length === 0) {
      throw new BadRequestException(
        'Add at least one link to an official profile, a document or a note, so the reviewer has something to check',
      );
    }

    // Stored before the transaction: an upload is slow, and a row would stay locked.
    const stored = await this.files.store(uploads);
    const id = await this.saveRequest(contributorId, { links, note, stored }, actor).catch(async (error) => {
      await this.files.discard(stored);
      throw error;
    });
    const [request] = await this.files.addTo([await this.one(id)], actor);
    return request;
  }

  private saveRequest(
    contributorId: UUID,
    { links, note, stored }: { links: string[]; note: string | null; stored: StoredFile[] },
    actor: AuthUser,
  ): Promise<UUID> {
    return this.dataSource.transaction(async (manager) => {
      const contributor = await manager
        .getRepository(Contributor)
        .findOne({ where: { id: contributorId }, lock: { mode: 'pessimistic_write' } });
      if (!contributor) throw new NotFoundException('Contributor not found');
      if (contributor.verificationStatus === ContributorVerificationStatus.VERIFIED) {
        throw new BadRequestException('Contributor is already verified');
      }
      const repository = manager.getRepository(ContributorVerificationRequest);
      const open = await repository.findOne({
        where: { contributorId, status: VerificationRequestStatus.PENDING },
      });
      if (open) throw new ConflictException('A verification request is already waiting for a decision');

      const created = await repository.save(
        repository.create({
          contributorId,
          requestedById: actor.id,
          status: VerificationRequestStatus.PENDING,
          links,
          note,
          createdById: actor.id,
        }),
      );
      // An outside manager's papers are theirs, not the contributor's workspace's.
      const workspaceId = canInWorkspace(actor, contributor.workspaceId, 'EDIT') ? contributor.workspaceId : actor.workspaceId ?? null;
      const files = manager.getRepository(VerificationFile);
      await files.save(stored.map((file) => files.create({ ...file, requestId: created.id, workspaceId })));
      await this.syncContributor(manager, contributorId, actor.id);
      return created.id;
    });
  }

  private async one(id: UUID) {
    const [row] = await this.dataSource.query(
      `SELECT ${REQUEST_COLUMNS} FROM "contributor_verification_requests" r ${REQUEST_JOINS} WHERE r."id" = $1`,
      [id],
    );
    if (!row) throw new NotFoundException('Verification request not found');
    return row;
  }

  /** Every ask made for a contributor, newest first. */
  async history(contributorId: UUID, actor: AuthUser) {
    if (!(actor.permissions ?? []).includes(PERMISSIONS.VERIFY_CONTRIBUTOR)) {
      await this.contributorAccess.assertCanManage(actor, contributorId);
    }
    const requests = await this.dataSource.query(
      `SELECT ${REQUEST_COLUMNS} FROM "contributor_verification_requests" r ${REQUEST_JOINS}
       WHERE r."contributor_id" = $1 ORDER BY r."created_at" DESC LIMIT 100`,
      [contributorId],
    );
    return this.files.addTo(requests, actor);
  }

  /** The reviewers' queue: oldest first, so nothing waits behind newer asks. */
  async queue(
    { page, size, status }: { page: number; size: number; status?: VerificationRequestStatus },
    actor: AuthUser,
  ) {
    const { take, skip } = getPagination({ page, size });
    const wanted = status ?? VerificationRequestStatus.PENDING;
    const [rows, [{ count }]] = await Promise.all([
      this.dataSource.query(
        `SELECT ${REQUEST_COLUMNS},
           json_build_object('id', c."id", 'name', c."name", 'displayName', c."display_name", 'type', c."type") AS "contributor"
         FROM "contributor_verification_requests" r
         JOIN "contributors" c ON c."id" = r."contributor_id" ${REQUEST_JOINS}
         WHERE r."status" = $1 AND c."deleted_at" IS NULL
         ORDER BY r."created_at" ${wanted === VerificationRequestStatus.PENDING ? 'ASC' : 'DESC'}
         LIMIT $2 OFFSET $3`,
        [wanted, take, skip],
      ),
      this.dataSource.query(
        `SELECT COUNT(*)::int AS "count" FROM "contributor_verification_requests" r
         JOIN "contributors" c ON c."id" = r."contributor_id" WHERE r."status" = $1 AND c."deleted_at" IS NULL`,
        [wanted],
      ),
    ]);
    return getPagingData({ data: [await this.files.addTo(rows, actor), count], page, size });
  }

  /**
   * What a reviewer needs to decide (VER-3): the evidence, the contributor,
   * other contributors with the same name, and what the requester asked before.
   */
  async detail(id: UUID, actor: AuthUser) {
    const [request] = await this.files.addTo([await this.one(id)], actor);
    const [contributor] = await this.dataSource.query(
      `SELECT c."id", c."name", c."display_name" AS "displayName", c."type", c."country", c."email",
         c."profile_links" AS "profileLinks", c."verification_status" AS "verificationStatus",
         c."isni", c."ipi", c."ipn", c."created_at" AS "createdAt"
       FROM "contributors" c WHERE c."id" = $1`,
      [request.contributorId],
    );
    const [sameName, contributorHistory, requesterHistory] = await Promise.all([
      this.dataSource.query(
        `SELECT c."id", c."name", c."display_name" AS "displayName", c."type",
           c."verification_status" AS "verificationStatus", c."created_at" AS "createdAt",
           CASE WHEN u."id" IS NULL THEN NULL ELSE json_build_object('id', u."id", 'name', u."name") END AS "createdBy"
         FROM "contributors" c LEFT JOIN "user" u ON u."id" = c."created_by_id"
         WHERE c."id" <> $1 AND c."deleted_at" IS NULL
           AND (lower(btrim(c."name")) = lower(btrim($2))
             OR ($3::text IS NOT NULL AND lower(btrim(c."display_name")) = lower(btrim($3)))
             OR lower(btrim(c."display_name")) = lower(btrim($2))
             OR ($3::text IS NOT NULL AND lower(btrim(c."name")) = lower(btrim($3))))
         ORDER BY c."created_at" LIMIT 20`,
        [contributor.id, contributor.name ?? '', contributor.displayName ?? null],
      ),
      this.dataSource.query(
        `SELECT ${REQUEST_COLUMNS} FROM "contributor_verification_requests" r ${REQUEST_JOINS}
         WHERE r."contributor_id" = $1 AND r."id" <> $2 ORDER BY r."created_at" DESC LIMIT 100`,
        [request.contributorId, id],
      ),
      request.requestedBy
        ? this.dataSource.query(
            `SELECT r."id", r."status", r."created_at" AS "createdAt", r."reason_code" AS "reasonCode",
               json_build_object('id', c."id", 'name', c."name") AS "contributor"
             FROM "contributor_verification_requests" r JOIN "contributors" c ON c."id" = r."contributor_id"
             WHERE r."requested_by_id" = $1 AND r."id" <> $2 ORDER BY r."created_at" DESC LIMIT 20`,
            [request.requestedBy.id, id],
          )
        : [],
    ]);
    return { ...request, contributor, sameName, contributorHistory: await this.files.addTo(contributorHistory, actor), requesterHistory };
  }

  /** Takes a request, so other reviewers see someone is on it. */
  async claim(id: UUID, actor: AuthUser) {
    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ContributorVerificationRequest);
      const request = await repository.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!request) throw new NotFoundException('Verification request not found');
      if (request.status !== VerificationRequestStatus.PENDING) {
        throw new ConflictException('This request has already been decided');
      }
      if (this.claimIsLive(request) && request.claimedById !== actor.id) {
        throw new ConflictException('Another reviewer is working on this request');
      }
      await repository.update(id, { claimedById: actor.id, claimedAt: new Date() });
    });
    return this.one(id);
  }

  /** Gives a claimed request back to the queue. */
  async release(id: UUID, actor: AuthUser) {
    const repository = this.dataSource.getRepository(ContributorVerificationRequest);
    const request = await repository.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Verification request not found');
    if (request.claimedById && request.claimedById !== actor.id && this.claimIsLive(request)) {
      throw new ForbiddenException('Only the reviewer who took this request can give it back');
    }
    await repository.update(id, { claimedById: null, claimedAt: null });
    return this.one(id);
  }

  /**
   * Approves, rejects or sends back a request, with a reason from the fixed
   * list. Nobody decides a request they made themselves, and a request another
   * reviewer holds is left to them.
   */
  async decide(id: UUID, dto: DecideVerificationDto, actor: AuthUser) {
    if (!VERIFICATION_REASONS[dto.decision].includes(dto.reasonCode)) {
      throw new BadRequestException(`Reason must be one of: ${VERIFICATION_REASONS[dto.decision].join(', ')}`);
    }
    const note = dto.note?.trim() || null;
    if (dto.reasonCode === 'OTHER' && !note) {
      throw new BadRequestException('Say what the reason is');
    }
    if (dto.decision === VerificationRequestStatus.NEEDS_INFO && !note) {
      throw new BadRequestException('Say what is missing, so the requester knows what to add');
    }

    const contributorId = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ContributorVerificationRequest);
      const request = await repository.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!request) throw new NotFoundException('Verification request not found');
      if (request.status !== VerificationRequestStatus.PENDING) {
        throw new ConflictException('This request has already been decided');
      }
      if (request.requestedById === actor.id) {
        throw new ForbiddenException('You asked for this verification, so someone else has to decide it');
      }
      if (this.claimIsLive(request) && request.claimedById !== actor.id) {
        throw new ConflictException('Another reviewer is working on this request');
      }
      await repository.update(id, {
        status: dto.decision,
        reasonCode: dto.reasonCode,
        reasonNote: note,
        reviewedById: actor.id,
        reviewedAt: new Date(),
        claimedById: null,
        claimedAt: null,
        lastUpdatedById: actor.id,
      });
      await this.syncContributor(manager, request.contributorId, actor.id);
      return request.contributorId;
    });

    const decided = await this.one(id);
    void this.notify(contributorId, decided);
    return decided;
  }

  /** Throws unless the contributor is verified (for mapping to a store's artist id, VER-4). */
  async assertVerified(contributorId: UUID): Promise<void> {
    const contributor = await this.dataSource
      .getRepository(Contributor)
      .findOne({ where: { id: contributorId }, select: ['id', 'verificationStatus'] });
    if (!contributor) throw new NotFoundException('Contributor not found');
    if (contributor.verificationStatus !== ContributorVerificationStatus.VERIFIED) {
      throw new ForbiddenException('This contributor has to be verified first');
    }
  }

  /** Tells the requester the outcome. A failed email never fails the decision. */
  private async notify(
    contributorId: UUID,
    request: { status: VerificationRequestStatus; reasonNote: string | null; requestedBy: { id: UUID; email?: string } | null },
  ): Promise<void> {
    try {
      const asker = request.requestedBy;
      if (asker) {
        const artist = await this.dataSource.getRepository(Contributor).findOne({ where: { id: contributorId } });
        await tellPerson(this.dataSource.manager, { userId: asker.id }, {
          kind:
            request.status === VerificationRequestStatus.APPROVED
              ? NotificationKind.ARTIST_VERIFIED
              : request.status === VerificationRequestStatus.NEEDS_INFO
                ? NotificationKind.ARTIST_NEEDS_INFO
                : NotificationKind.ARTIST_REFUSED,
          subject: artist?.displayName || artist?.name,
          path: `/contributors/${contributorId}`,
        });
      }
      if (asker && !(await this.notifications.wantsEmail(asker.id, NotificationEvent.VERIFICATION))) return;
      const contributor = await this.dataSource
        .getRepository(Contributor)
        .findOne({ where: { id: contributorId } });
      const to = request.requestedBy?.email || contributor?.email;
      if (!contributor || !to) return;
      await this.emailService.sendContributorVerificationEmail({
        to,
        contributorName: contributor.displayName || contributor.name || 'Contributor',
        outcome:
          request.status === VerificationRequestStatus.APPROVED
            ? 'VERIFIED'
            : request.status === VerificationRequestStatus.NEEDS_INFO
              ? 'NEEDS_INFO'
              : 'REJECTED',
        notes: request.reasonNote ?? undefined,
        contributorId,
      });
    } catch (error) {
      this.logger.warn(
        `Failed to send contributor verification email for ${contributorId}: ${
          errorText(error)
        }`,
      );
    }
  }
}
