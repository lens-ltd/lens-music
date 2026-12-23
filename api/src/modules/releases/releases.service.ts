import { NotificationEvent } from '../notifications/notification-events';
import { NotificationKind } from '../../entities/notification.entity';
import { tellPerson } from '../notifications/tell-person';
import { NotificationsService } from '../notifications/notifications.service';
import { activeWorkspaceId } from '../../common/workspace-scope';
import { recordStatusChange } from './release-history';
import { ReleaseReviewService } from './release-review.service';
import { REVIEW_REASONS, ReviewReasonCode } from '../../constants/release-review.constants';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Release } from '../../entities/release.entity';
import { EmailService } from '../email/email.service';
import { RejectReleaseDto } from './dto/reject-release.dto';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../entities/release-genre.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { Genre } from '../../entities/genre.entity';
import { Track } from '../../entities/track.entity';
import { CreateReleaseDto } from './dto/create-release.dto';
import { measureCover } from '../uploads/cover-image';
import { UUID } from '../../types/common.types';
import {
  generateCatalogNumber,
  isValidGRid,
  isValidIso3166Alpha2,
  isValidIso639Language,
  isValidUpc,
  sortContributorsForDisplay,
} from '../../helpers/releases.helper';
import { releaseStoreHasDealCoverage } from '../../helpers/deals.helper';
import { CloudinaryImageUploaderService } from '../uploads/cloudinary-image-uploader.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import {
  ReleaseGenreType,
  ReleaseParentalAdvisory,
  ReleaseStatus,
  ReleaseType,
  RELEASE_TYPE_TRACK_LIMITS,
} from '../../constants/release.constants';
import { ReleaseLabelType } from '../../constants/release-label.constants';
import {
  ContributorRole,
  ContributorVerificationStatus,
} from '../../constants/contributor.constants';
import { UpdateReleaseOverviewDto } from './dto/update-release-overview.dto';
import { UpdateReleaseTerritoriesDto } from './dto/update-release-territories.dto';
import { UpsertReleaseGenreDto } from './dto/upsert-release-genre.dto';
import { Deal } from '../../entities/deal.entity';
import { TrackRightsController } from '../../entities/track-rights-controller.entity';
import { RightType } from '../../constants/ddex.constants';
import { CatalogAccessService } from '../catalog-access/catalog-access.service';
import { canTransition, describeReleaseStatus, transition } from './release-transitions';
import { DeliveryService } from '../delivery/delivery.service';
import { IdentifiersService } from '../identifiers/identifiers.service';
import { earliestReleaseDate, ReleaseDefaultsService } from './release-defaults.service';
import {
  ReadinessIssue,
  ReleaseReadiness,
  ReleaseReadinessService,
} from './release-readiness.service';
import { ReleaseRevisionService } from './release-revision.service';
import { ReleaseSaveService } from './release-save.service';
import { CreateDraftReleaseDto, SaveReleaseDto } from './dto/save-release.dto';
import { ARTIST_AGREEMENT_VERSION } from '../../constants/release.constants';
import { errorText } from '../../common/safe-log';

export interface ReleaseCheckResult {
  valid: boolean;
  /** The messages of `issues` that block, for clients that only show text. */
  errors: string[];
  issues: ReadinessIssue[];
  release?: Release;
}

class ReleaseIncompleteError extends Error {
  constructor(readonly issues: ReadinessIssue[]) {
    super('Release is incomplete after defaults');
  }
}

@Injectable()
export class ReleaseService {

  constructor(
    @InjectRepository(Release)
    private readonly releaseRepository: Repository<Release>,
    @InjectRepository(ReleaseContributor)
    private readonly releaseContributorRepository: Repository<ReleaseContributor>,
    @InjectRepository(ReleaseGenre)
    private readonly releaseGenreRepository: Repository<ReleaseGenre>,
    @InjectRepository(ReleaseLabel)
    private readonly releaseLabelRepository: Repository<ReleaseLabel>,
    @InjectRepository(Genre)
    private readonly genreRepository: Repository<Genre>,
    @InjectRepository(Deal)
    private readonly dealRepository: Repository<Deal>,
    @InjectRepository(TrackRightsController)
    private readonly trackRightsControllerRepository: Repository<TrackRightsController>,
    private readonly cloudinaryImageUploaderService: CloudinaryImageUploaderService,
    private readonly emailService: EmailService,
    private readonly notifications: NotificationsService,
    private readonly catalogAccess: CatalogAccessService,
    private readonly dataSource: DataSource,
    private readonly defaults: ReleaseDefaultsService,
    private readonly readiness: ReleaseReadinessService,
    private readonly saver: ReleaseSaveService,
    private readonly identifiers: IdentifiersService,
    private readonly delivery: DeliveryService,
    private readonly review: ReleaseReviewService,
    private readonly revisions: ReleaseRevisionService,
  ) { }

  private readonly logger = new Logger(ReleaseService.name);

  /**
   * Starts a draft. Nothing is required: the wizard creates the release
   * first and the artist fills it in. Main artist, genre, language and label
   * come from the workspace's previous release, unless an artist is named.
   */
  async createRelease(
    dto: CreateReleaseDto | CreateDraftReleaseDto,
    user: AuthUser,
  ): Promise<Release> {
    const workspaceId = activeWorkspaceId(user, 'EDIT');
    const mainArtistId = 'mainArtistId' in dto ? dto.mainArtistId : undefined;
    if (mainArtistId) await this.catalogAccess.assertCanCredit(workspaceId, [mainArtistId], user);
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Release);
      const release = await repository.save(
        repository.create({
          title: dto.title?.trim() ?? '',
          type: dto.type ?? ReleaseType.SINGLE,
          workspaceId,
          createdById: user.id,
          catalogNumber: generateCatalogNumber(),
        }),
      );
      await this.defaults.applyAtCreation(release, user.id, manager, { mainArtistId });
      return release;
    });
  }

  /** The wizard's one save (WIZ-31): everything in the body, or nothing. */
  async saveRelease(id: UUID, dto: SaveReleaseDto, user: AuthUser): Promise<Release> {
    await this.getAuthorizedRelease(id, user);
    await this.dataSource.transaction(async (manager) => {
      const release = await manager.getRepository(Release).findOneOrFail({ where: { id } });
      await this.saver.save(release, dto, user, manager);
    });
    return this.releaseRepository.findOneOrFail({ where: { id } });
  }

  /** What is still missing before this release can be submitted (WIZ-32). */
  async getReadiness(
    id: UUID,
    user: AuthUser,
  ): Promise<ReleaseReadiness & { leadTimeDays: number; earliestReleaseDate: string }> {
    await this.catalogAccess.assertCanReadRelease(id, user);
    const { issues, ready, progress } = await this.readiness.evaluate(
      id,
      this.dataSource.manager,
      { leadTimeDays: this.defaults.leadTimeDays },
    );
    return {
      ready,
      issues,
      progress,
      leadTimeDays: this.defaults.leadTimeDays,
      earliestReleaseDate: earliestReleaseDate(new Date(), this.defaults.leadTimeDays),
    };
  }

  async updateOverview(
    id: UUID,
    dto: UpdateReleaseOverviewDto,
    user: AuthUser,
  ): Promise<Release> {
    const release = await this.getAuthorizedRelease(id, user);
    if (release.revisionOfId) throw new ConflictException('Open this change in the editor');

    release.title = dto.title.trim();
    release.type = dto.type;
    release.titleVersion = dto.titleVersion?.trim() || undefined;
    release.version = dto.version?.trim() || undefined;
    release.upc = dto.upc?.trim() || undefined;
    release.productionYear = dto.productionYear;
    release.originalReleaseDate = dto.originalReleaseDate;
    release.digitalReleaseDate = dto.digitalReleaseDate;
    release.preorderDate = dto.preorderDate || undefined;
    release.cLine = {
      year: dto.cLine.year,
      owner: dto.cLine.owner.trim(),
    };
    release.pLine = {
      year: dto.pLine.year,
      owner: dto.pLine.owner.trim(),
    };
    release.parentalAdvisory = dto.parentalAdvisory;
    release.primaryLanguage = dto.primaryLanguage.trim();
    release.metadataLanguage = dto.metadataLanguage?.trim() || undefined;
    release.grid = dto.grid?.trim() || undefined;
    release.description = dto.description?.trim() || undefined;
    if (dto.keywords !== undefined) {
      release.keywords = dto.keywords.map((k) => k.trim()).filter(Boolean);
    }
    release.marketingComment = dto.marketingComment?.trim() || undefined;
    if (dto.grid !== undefined) {
      const trimmed = dto.grid?.trim();
      release.grid = trimmed || undefined;
      if (release.grid && !isValidGRid(release.grid)) {
        throw new BadRequestException(
          'GRid format is invalid (must be 18 alphanumeric characters)',
        );
      }
    }
    this.resetValidatedReleaseToDraft(release);

    return this.releaseRepository.save(release);
  }


  async updateTerritories(
    id: UUID,
    dto: UpdateReleaseTerritoriesDto,
    user: AuthUser,
  ): Promise<Release> {
    const release = await this.getAuthorizedRelease(id, user);

    release.territories = dto.territories;
    this.resetValidatedReleaseToDraft(release);

    return this.releaseRepository.save(release);
  }

  async uploadCoverArt(
    id: UUID,
    file: Express.Multer.File | undefined,
    user: AuthUser,
  ): Promise<Release> {
    const release = await this.getAuthorizedRelease(id, user);

    if (!file) throw new BadRequestException('Image file is required');
    // Before it is sent anywhere, so a refused cover is never stored.
    const cover = await measureCover(file.buffer);
    const uploaded = await this.cloudinaryImageUploaderService.uploadImage({
      file,
      folder: 'lens-music/releases/cover-art',
    });

    release.coverArtUrl = uploaded.secureUrl;
    release.coverArtWidth = cover.width;
    release.coverArtHeight = cover.height;
    release.coverArtFileSizeBytes = cover.bytes;
    release.coverArtChecksumSha256 = cover.checksumSha256;
    release.coverArtChecksumMd5 = cover.checksumMd5;
    this.resetValidatedReleaseToDraft(release);

    return this.releaseRepository.save(release);
  }

  // DELETE RELEASE (drafts only, soft delete: LIFE-3)
  async deleteRelease(id: UUID, user: AuthUser): Promise<void> {
    const release = await this.catalogAccess.assertCanWriteRelease(id, user, {
      allowLocked: true,
    });
    if (release.status !== ReleaseStatus.DRAFT) {
      throw new ConflictException(
        `Only a draft can be deleted; this release is ${describeReleaseStatus(release.status)}`,
      );
    }
    await this.releaseRepository.softDelete(id);
  }

  async validateRelease(id: UUID, user: AuthUser): Promise<ReleaseCheckResult> {
    const current = await this.catalogAccess.assertCanWriteRelease(id, user, {
      allowLocked: true,
    });
    // Re-validating a validated release is allowed; anything later is locked.
    if (
      current.status !== ReleaseStatus.VALIDATED &&
      !canTransition(current.status, ReleaseStatus.VALIDATED)
    ) {
      throw new ConflictException(
        `This release is ${describeReleaseStatus(current.status)} and cannot be validated again`,
      );
    }

    return this.runCheck((manager) =>
      this.completeAndCheck(id, manager).then(async (check) => {
        if (!check.valid) return check;
        const release = await manager.getRepository(Release).findOneOrFail({ where: { id } });
        if (release.status !== ReleaseStatus.VALIDATED) {
          transition(release, ReleaseStatus.VALIDATED, user);
        }
        return { ...check, release: await manager.getRepository(Release).save(release) };
      }),
    );
  }

  /**
   * Sends a release to review. In one transaction: the artist's inputs are
   * checked, everything else is filled in, codes are assigned where Lens has
   * them to give, and the tracks and the release change status together.
   */
  async submitRelease(
    id: UUID,
    user: AuthUser,
    options: { rightsConfirmed?: boolean } = {},
  ): Promise<ReleaseCheckResult> {
    const current = await this.catalogAccess.assertCanWriteRelease(id, user, {
      allowLocked: true,
    });
    if (!canTransition(current.status, ReleaseStatus.REVIEW)) {
      throw new ConflictException(
        `This release is ${describeReleaseStatus(current.status)} and cannot be submitted again`,
      );
    }
    // An address nobody has proved cannot put a release in front of reviewers (VER-6).
    const [submitter]: Array<{ verified: boolean }> = await this.dataSource.query(
      `SELECT "email_verified_at" IS NOT NULL AS "verified" FROM "user" WHERE "id" = $1`,
      [user.id],
    );
    if (!submitter?.verified) {
      throw new ForbiddenException({
        message: 'Confirm your email address before you submit a release. We sent you a link when you signed up',
        code: 'email.unverified',
      });
    }
    if (options.rightsConfirmed !== true && !current.rightsConfirmedAt) {
      throw new BadRequestException(
        'Confirm that you own or control the rights to this release before you submit it',
      );
    }

    return this.runCheck(async (manager) => {
      const check = await this.completeAndCheck(id, manager);
      if (!check.valid) return check;

      const releases = manager.getRepository(Release);
      const release = await releases.findOneOrFail({
        where: { id },
        relations: { tracks: true },
      });
      const tracks = release.tracks ?? [];
      await this.identifiers.assignUpc(release, manager);
      await this.identifiers.assignCatalogNumber(release, manager);
      await this.identifiers.assignIsrcs(
        tracks,
        new Date(release.originalReleaseDate ?? release.digitalReleaseDate ?? Date.now()),
        manager,
      );
      const statusBefore = release.status;
      transition(release, ReleaseStatus.REVIEW, user);
      release.submittedById = user.id;
      release.submittedAt = new Date();
      if (options.rightsConfirmed === true) {
        release.rightsConfirmedAt = new Date();
        release.rightsConfirmedById = user.id;
        release.agreementVersion = ARTIST_AGREEMENT_VERSION;
      }
      const { tracks: _tracks, ...columns } = release;
      const saved = await releases.save(columns as Release);
      await recordStatusChange(manager, {
        releaseId: id,
        from: statusBefore,
        to: ReleaseStatus.REVIEW,
        actorId: user.id,
      });
      return { ...check, release: saved };
    });
  }

  /** Runs a check in a transaction; a release defaults cannot finish rolls back. */
  private async runCheck(
    work: (manager: EntityManager) => Promise<ReleaseCheckResult>,
  ): Promise<ReleaseCheckResult> {
    try {
      return await this.dataSource.transaction(work);
    } catch (error) {
      if (error instanceof ReleaseIncompleteError) {
        this.logger.warn(
          `Defaults left a release incomplete: ${error.issues.map((i) => i.code).join(', ')}`,
        );
        return {
          valid: false,
          issues: error.issues,
          errors: error.issues.map((issue) => issue.message),
        };
      }
      throw error;
    }
  }

  /**
   * Checks what the artist gave, then fills in the rest and checks that too.
   * When the artist's part has errors nothing is written.
   */
  private async completeAndCheck(
    id: UUID,
    manager: EntityManager,
  ): Promise<ReleaseCheckResult> {
    const options = { leadTimeDays: this.defaults.leadTimeDays };
    const artist = await this.readiness.evaluate(id, manager, options);
    const blocking = artist.issues.filter((issue) => issue.severity === 'error');
    if (blocking.length > 0) {
      return { valid: false, issues: artist.issues, errors: blocking.map((i) => i.message) };
    }
    await this.defaults.applyBeforeSubmit(id, manager);
    const system = await this.readiness.assertComplete(id, manager);
    if (system.length > 0) {
      // Defaults could not finish the release: undo them and say why.
      throw new ReleaseIncompleteError(system);
    }
    return { valid: true, issues: artist.issues, errors: [] };
  }

  /** Saves a review decision, its history row, and frees the claim, together. */
  private saveDecision(
    release: Release,
    decision: Pick<Parameters<typeof recordStatusChange>[1], 'to' | 'reasonCode' | 'note' | 'checklist'>,
    user: AuthUser,
    andThen?: (manager: EntityManager) => Promise<void>,
  ): Promise<Release> {
    return this.dataSource.transaction(async (manager) => {
      const releases = manager.getRepository(Release);
      const saved = await releases.save(release);
      await releases.update(release.id, { reviewClaimedById: null, reviewClaimedAt: null });
      await recordStatusChange(manager, {
        releaseId: release.id,
        from: ReleaseStatus.REVIEW,
        actorId: user?.id,
        ...decision,
      });
      await andThen?.(manager);
      return saved;
    });
  }

  async approveRelease(
    id: UUID,
    user: AuthUser,
    checklist: readonly string[] = [],
  ): Promise<Release> {
    const release = await this.releaseRepository.findOne({
      where: { id },
      relations: { createdBy: true },
    });
    if (!release) {
      throw new NotFoundException('Release not found');
    }
    if (release.status !== ReleaseStatus.REVIEW) {
      throw new ConflictException('Only releases in review can be approved');
    }
    // Whoever sent the release to review cannot be the one to approve it.
    const submitterId = release.submittedById ?? release.createdById;
    if (submitterId && submitterId === user?.id) {
      throw new ForbiddenException(
        'You submitted this release, so someone else has to approve it',
      );
    }
    await this.review.assertNotHeldByOther(id, user);
    // Nothing goes to stores under an artist nobody has checked (VER-4).
    const unverified = await this.unverifiedPrimaryArtists(id);
    if (unverified.length > 0) {
      throw new ConflictException({
        message: `Verify ${unverified.map((artist) => artist.name).join(', ')} before approving this release`,
        code: 'artist.unverified',
        contributors: unverified,
      });
    }
    // The release may have been edited in review; approve only what is valid now.
    const errors = await this.blockingIssuesInReview(id);
    if (errors.length > 0) {
      throw new BadRequestException({
        message: 'This release no longer passes validation and cannot be approved',
        errors,
      });
    }

    transition(release, ReleaseStatus.APPROVED, user);
    release.reviewNotes = undefined;
    release.reviewReasonCode = null;
    release.reviewedById = user?.id;
    release.reviewedAt = new Date();
    release.lastUpdatedById = user?.id;

    const savedRelease = await this.saveDecision(
      release,
      { to: ReleaseStatus.APPROVED, checklist },
      user,
      release.revisionOfId
        ? (manager) => this.revisions.apply(manager, release, { actorId: user.id, checklist })
        : undefined,
    );
    // Approval queues the deliveries and returns; the work runs in jobs. A
    // release that cannot be queued stays approved and is delivered by hand.
    try {
      const deliveries = await this.delivery.enqueueForRelease(savedRelease.revisionOfId ?? savedRelease.id, 'RELEASE', user);
      if (deliveries.length > 0 && !savedRelease.revisionOfId) savedRelease.status = ReleaseStatus.DELIVERING;
    } catch (error) {
      this.logger.error(
        `Release ${savedRelease.id} was approved but its delivery could not be queued: ${
          errorText(error)
        }`,
      );
    }
    await this.notifyReleaseReviewOutcome(savedRelease, 'APPROVED');
    return savedRelease;
  }

  async rejectRelease(
    id: UUID,
    dto: RejectReleaseDto,
    user: AuthUser,
  ): Promise<Release> {
    const release = await this.releaseRepository.findOne({
      where: { id },
      relations: { createdBy: true },
    });
    if (!release) {
      throw new NotFoundException('Release not found');
    }
    if (release.status !== ReleaseStatus.REVIEW) {
      throw new ConflictException('Only releases in review can be rejected');
    }

    await this.review.assertNotHeldByOther(id, user);
    transition(release, ReleaseStatus.DRAFT, user);
    release.reviewNotes = dto.reviewNotes;
    release.reviewReasonCode = dto.reasonCode;
    release.reviewedById = user?.id;
    release.reviewedAt = new Date();
    release.lastUpdatedById = user?.id;

    const savedRelease = await this.saveDecision(
      release,
      { to: ReleaseStatus.DRAFT, reasonCode: dto.reasonCode, note: dto.reviewNotes },
      user,
    );
    await this.notifyReleaseReviewOutcome(savedRelease, 'REJECTED');
    return savedRelease;
  }

  private async notifyReleaseReviewOutcome(
    release: Release,
    outcome: 'APPROVED' | 'REJECTED',
  ): Promise<void> {
    const isApproved = outcome === 'APPROVED';
    // An approved change is part of the release now.
    const releaseId = isApproved ? release.revisionOfId ?? release.id : release.id;
    if (release.createdById) {
      await tellPerson(this.dataSource.manager, { userId: release.createdById }, {
        kind: isApproved ? NotificationKind.RELEASE_APPROVED : NotificationKind.RELEASE_SENT_BACK,
        subject: release.title,
        path: `/releases/${releaseId}`,
      }).catch((error) => this.logger.warn(`A notification about release ${release.id} was not saved: ${errorText(error)}`));
    }
    const recipient = release.createdBy?.email;
    if (!recipient) {
      return;
    }
    if (!(await this.notifications.wantsEmail(release.createdBy!.id, NotificationEvent.RELEASE_REVIEW))) return;

    const reasonText = REVIEW_REASONS[release.reviewReasonCode as ReviewReasonCode];
    try {
      await this.emailService.sendReleaseReviewEmail({
        to: recipient,
        releaseTitle: release.title,
        outcome,
        reviewNotes: reasonText ? `${reasonText}. ${release.reviewNotes ?? ''}`.trim() : release.reviewNotes,
        releaseId,
      });
    } catch (error) {
      this.logger.warn(
        `Failed to send release review email for release ${release.id}: ${
          errorText(error)
        }`,
      );
    }
  }


  async upsertReleaseGenre(
    releaseId: UUID,
    dto: UpsertReleaseGenreDto,
    user: AuthUser,
  ): Promise<ReleaseGenre> {
    await this.getAuthorizedRelease(releaseId, user);

    const genre = await this.genreRepository.findOne({ where: { id: dto.genreId } });
    if (!genre) {
      throw new NotFoundException('Genre not found');
    }

    const existingByType = await this.releaseGenreRepository.findOne({
      where: { releaseId, type: dto.type },
    });

    if (existingByType) {
      existingByType.genreId = dto.genreId;
      existingByType.createdById = existingByType.createdById || user.id;
      const updated = await this.releaseGenreRepository.save(existingByType);
      await this.resetValidatedReleaseToDraftById(releaseId);
      return this.releaseGenreRepository.findOneOrFail({
        where: { id: updated.id },
        relations: { genre: true },
      });
    }

    const releaseGenre = this.releaseGenreRepository.create({
      releaseId,
      genreId: dto.genreId,
      type: dto.type,
      createdById: user.id,
    });

    const saved = await this.releaseGenreRepository.save(releaseGenre);
    await this.resetValidatedReleaseToDraftById(releaseId);

    return this.releaseGenreRepository.findOneOrFail({
      where: { id: saved.id },
      relations: { genre: true },
    });
  }

  async getReleaseGenres(releaseId: UUID, user: AuthUser): Promise<ReleaseGenre[]> {
    await this.catalogAccess.assertCanReadRelease(releaseId, user);
    return this.releaseGenreRepository.find({
      where: { releaseId },
      relations: { genre: true },
      order: { createdAt: 'ASC' },
    });
  }

  async deleteReleaseGenreByType(
    releaseId: UUID,
    type: ReleaseGenreType,
    user: AuthUser,
  ): Promise<void> {
    await this.getAuthorizedRelease(releaseId, user);

    const existing = await this.releaseGenreRepository.findOne({
      where: { releaseId, type },
    });

    if (!existing) {
      throw new NotFoundException('Release genre not found');
    }

    await this.releaseGenreRepository.delete(existing.id);
    await this.resetValidatedReleaseToDraftById(releaseId);
  }

  private async getAuthorizedRelease(id: UUID, user: AuthUser): Promise<Release> {
    return this.catalogAccess.assertCanWriteRelease(id, user);
  }

  /**
   * A release in review may have been edited by an admin; it is approved
   * only if it still holds. The date is not rechecked: time passing in the
   * queue is not the artist's error.
   */
  /** The release's primary artists who are not verified, in credit order. */
  async unverifiedPrimaryArtists(
    id: UUID,
  ): Promise<Array<{ id: UUID; name: string; verificationStatus: ContributorVerificationStatus }>> {
    return this.dataSource.query(
      `SELECT c."id", COALESCE(NULLIF(c."display_name", ''), c."name") AS "name",
         c."verification_status" AS "verificationStatus"
       FROM "release_contributors" rc
       JOIN "contributors" c ON c."id" = rc."contributor_id"
       WHERE rc."release_id" = $1 AND rc."role" = $2 AND c."verification_status" <> $3
       ORDER BY rc."sequence_number" NULLS LAST, c."name"`,
      [id, ContributorRole.PRIMARY_ARTIST, ContributorVerificationStatus.VERIFIED],
    );
  }

  private async blockingIssuesInReview(id: UUID): Promise<string[]> {
    const manager = this.dataSource.manager;
    const artist = await this.readiness.evaluate(id, manager, {
      leadTimeDays: this.defaults.leadTimeDays,
    });
    const system = await this.readiness.assertComplete(id, manager);
    return [...artist.issues, ...system]
      .filter((issue) => issue.severity === 'error' && issue.code !== 'releaseDate.past')
      .map((issue) => issue.message);
  }

  private resetValidatedReleaseToDraft(release: Release): void {
    if (release.status === ReleaseStatus.VALIDATED) {
      transition(release, ReleaseStatus.DRAFT);
    }
  }

  private async resetValidatedReleaseToDraftById(releaseId: UUID): Promise<void> {
    const release = await this.releaseRepository.findOne({ where: { id: releaseId } });

    if (release) {
      this.resetValidatedReleaseToDraft(release);
      if (release.status === ReleaseStatus.DRAFT) {
        await this.releaseRepository.save(release);
      }
    }
  }

  /**
   * Derives a display artist name from release contributors.
   * Format: "Primary1, Primary2 feat. Featured1, Featured2"
   * Not stored on entity — computed on demand to maintain normalization.
   */
  async computeDisplayArtistName(releaseId: UUID): Promise<string> {
    const contributors = sortContributorsForDisplay(
      await this.releaseContributorRepository.find({
        where: { releaseId },
        relations: ['contributor'],
      }),
    );

    const primaryNames = contributors
      .filter((rc) => rc.role === ContributorRole.PRIMARY_ARTIST)
      .map((rc) => rc.contributor?.displayName || rc.contributor?.name || '')
      .filter(Boolean);

    const featuredNames = contributors
      .filter((rc) => rc.role === ContributorRole.FEATURED_ARTIST)
      .map((rc) => rc.contributor?.displayName || rc.contributor?.name || '')
      .filter(Boolean);

    let displayName = primaryNames.join(', ');

    if (featuredNames.length > 0) {
      displayName += ` feat. ${featuredNames.join(', ')}`;
    }

    return displayName;
  }
}
