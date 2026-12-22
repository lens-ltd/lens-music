import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Release } from '../../entities/release.entity';
import { EmailService } from '../email/email.service';
import { RejectReleaseDto } from './dto/reject-release.dto';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../entities/release-genre.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { Genre } from '../../entities/genre.entity';
import { TrackStatus } from '../../entities/track.entity';
import { CreateReleaseDto } from './dto/create-release.dto';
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
import { ContributorRole } from '../../constants/contributor.constants';
import { UpdateReleaseOverviewDto } from './dto/update-release-overview.dto';
import { UpdateReleaseTerritoriesDto } from './dto/update-release-territories.dto';
import { UpsertReleaseGenreDto } from './dto/upsert-release-genre.dto';
import { Deal } from '../../entities/deal.entity';
import { TrackRightsController } from '../../entities/track-rights-controller.entity';
import { RightType } from '../../constants/ddex.constants';
import { BinaryLike, createHash } from 'crypto';
import { CatalogAccessService } from '../catalog-access/catalog-access.service';
import { canTransition, describeReleaseStatus, transition } from './release-transitions';

@Injectable()
export class ReleaseService {
  private static readonly MIN_COVER_ART_DIMENSION = 3000;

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
    private readonly catalogAccess: CatalogAccessService,
  ) { }

  private readonly logger = new Logger(ReleaseService.name);

  async createRelease(dto: CreateReleaseDto, userId: UUID): Promise<Release> {
    const release = this.releaseRepository.create({
      title: dto.title,
      type: dto.type,
      createdById: userId,
      catalogNumber: generateCatalogNumber(),
      upc: generateCatalogNumber(6, 'UPC'),
    });

    return this.releaseRepository.save(release);
  }

  async updateOverview(
    id: UUID,
    dto: UpdateReleaseOverviewDto,
    user: AuthUser,
  ): Promise<Release> {
    const release = await this.getAuthorizedRelease(id, user);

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

    const uploadedCoverArt = await this.cloudinaryImageUploaderService.uploadImage({
      file,
      folder: 'lens-music/releases/cover-art',
    });

    release.coverArtUrl = uploadedCoverArt.secureUrl;
    release.coverArtWidth = uploadedCoverArt.width;
    release.coverArtHeight = uploadedCoverArt.height;
    release.coverArtFileSizeBytes = uploadedCoverArt.bytes;
    const coverBytes = (file?.buffer ?? Buffer.alloc(0)) as BinaryLike;
    release.coverArtChecksumSha256 = createHash('sha256')
      .update(coverBytes)
      .digest('hex');

    if (uploadedCoverArt.colorMode && uploadedCoverArt.colorMode.toLowerCase() !== 'rgb') {
      throw new BadRequestException('Cover art must use RGB color mode');
    }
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

  async validateRelease(
    id: UUID,
    user: AuthUser,
  ): Promise<{ valid: boolean; errors: string[]; release?: Release }> {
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

    const { release, errors } = await this.validateReleaseContent(id);

    if (errors.length === 0) {
      if (release.status !== ReleaseStatus.VALIDATED) {
        transition(release, ReleaseStatus.VALIDATED, user);
      }
      const savedRelease = await this.releaseRepository.save(release);
      return { valid: true, errors, release: savedRelease };
    }

    return { valid: false, errors };
  }

  async submitRelease(
    id: UUID,
    user: AuthUser,
  ): Promise<{ valid: boolean; errors: string[]; release?: Release }> {
    const current = await this.catalogAccess.assertCanWriteRelease(id, user, {
      allowLocked: true,
    });
    if (!canTransition(current.status, ReleaseStatus.REVIEW)) {
      throw new ConflictException(
        `This release is ${describeReleaseStatus(current.status)} and cannot be submitted again`,
      );
    }

    const { release, errors } = await this.validateReleaseContent(id);

    if (errors.length === 0) {
      transition(release, ReleaseStatus.REVIEW, user);
      release.submittedById = user.id;
      release.submittedAt = new Date();
      const savedRelease = await this.releaseRepository.save(release);
      return { valid: true, errors, release: savedRelease };
    }

    return { valid: false, errors };
  }

  async approveRelease(id: UUID, user: AuthUser): Promise<Release> {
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
    // The release may have been edited in review; approve only what is valid now.
    const { errors } = await this.validateReleaseContent(id);
    if (errors.length > 0) {
      throw new BadRequestException({
        message: 'This release no longer passes validation and cannot be approved',
        errors,
      });
    }

    transition(release, ReleaseStatus.APPROVED, user);
    release.reviewNotes = undefined;
    release.reviewedById = user?.id;
    release.reviewedAt = new Date();
    release.lastUpdatedById = user?.id;

    const savedRelease = await this.releaseRepository.save(release);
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

    transition(release, ReleaseStatus.DRAFT, user);
    release.reviewNotes = dto.reviewNotes;
    release.reviewedById = user?.id;
    release.reviewedAt = new Date();
    release.lastUpdatedById = user?.id;

    const savedRelease = await this.releaseRepository.save(release);
    await this.notifyReleaseReviewOutcome(savedRelease, 'REJECTED');
    return savedRelease;
  }

  private async notifyReleaseReviewOutcome(
    release: Release,
    outcome: 'APPROVED' | 'REJECTED',
  ): Promise<void> {
    const recipient = release.createdBy?.email;
    if (!recipient) {
      return;
    }

    try {
      await this.emailService.sendReleaseReviewEmail({
        to: recipient,
        releaseTitle: release.title,
        outcome,
        reviewNotes: release.reviewNotes,
        releaseId: release.id,
      });
    } catch (error) {
      this.logger.warn(
        `Failed to send release review email for release ${release.id}: ${
          error instanceof Error ? error.message : String(error)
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

  private static readonly WRITING_ROLES = [
    ContributorRole.SONGWRITER,
    ContributorRole.COMPOSER,
    ContributorRole.LYRICIST,
  ];

  /** Runs every content rule. Callers check access and status first. */
  private async validateReleaseContent(
    id: UUID,
  ): Promise<{ release: Release; errors: string[] }> {
    const release = await this.releaseRepository.findOne({
      where: { id },
      relations: {
        tracks: { audioFiles: true, trackContributors: { contributor: true } },
        genres: { genre: true },
        releaseStores: { store: true },
        releaseLabels: { label: true },
      },
    });

    if (!release) {
      throw new NotFoundException('Release not found');
    }

    const errors: string[] = [];

    // --- Basic metadata ---
    if (!release.title) {
      errors.push('Title is required');
    }

    if (!release.type) {
      errors.push('Release type is required');
    }

    if (!release.primaryLanguage) {
      errors.push('Primary language is required');
    } else if (!isValidIso639Language(release.primaryLanguage)) {
      errors.push('Primary language must be a valid ISO 639-1 language code');
    }

    if (!release.metadataLanguage) {
      errors.push('Metadata language is required');
    } else if (!isValidIso639Language(release.metadataLanguage)) {
      errors.push('Metadata language must be a valid ISO 639-1 language code');
    }

    if (!release.cLine?.year || !release.cLine?.owner) {
      errors.push('C-line (year and owner) is required');
    }

    if (!release.pLine?.year || !release.pLine?.owner) {
      errors.push('P-line (year and owner) is required');
    }

    // --- Cover art ---
    if (!release.coverArtUrl) {
      errors.push('Cover art is required');
    }

    if (!release.coverArtWidth || !release.coverArtHeight) {
      errors.push('Cover art dimensions are required');
    } else {
      if (
        release.coverArtWidth < ReleaseService.MIN_COVER_ART_DIMENSION
        || release.coverArtHeight < ReleaseService.MIN_COVER_ART_DIMENSION
      ) {
        errors.push('Cover art must be at least 3000x3000 pixels');
      }

      if (release.coverArtWidth !== release.coverArtHeight) {
        errors.push('Cover art must have a square aspect ratio');
      }
    }

    if (release.coverArtUrl) {
      const coverArtLower = release.coverArtUrl.toLowerCase();
      const hasValidFormat =
        coverArtLower.includes('.jpg') ||
        coverArtLower.includes('.jpeg') ||
        coverArtLower.includes('.png');
      if (!hasValidFormat) {
        errors.push('Cover art must be in JPEG or PNG format');
      }
    }

    // --- Dates ---
    if (!release.originalReleaseDate) {
      errors.push('Original release date is required');
    }

    if (!release.digitalReleaseDate) {
      errors.push('Digital release date is required');
    }

    if (release.digitalReleaseDate) {
      const digitalDate = new Date(release.digitalReleaseDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (digitalDate <= today) {
        errors.push('Digital release date must be in the future');
      }
    }

    if (release.preorderDate && release.digitalReleaseDate) {
      const preorderDate = new Date(release.preorderDate);
      const digitalDate = new Date(release.digitalReleaseDate);

      if (preorderDate >= digitalDate) {
        errors.push('Preorder date must be before the digital release date');
      }
    }

    if (release.originalReleaseDate && release.digitalReleaseDate) {
      const originalDate = new Date(release.originalReleaseDate);
      const digitalDate = new Date(release.digitalReleaseDate);

      if (originalDate > digitalDate) {
        errors.push('Original release date must not be after the digital release date');
      }
    }

    if (!release.productionYear) {
      errors.push('Production year is required');
    }

    // --- Territories & Stores ---
    if (release.territories && release.territories.length > 0) {
      for (const territory of release.territories) {
        if (!isValidIso3166Alpha2(territory)) {
          errors.push(`Invalid territory code: ${territory}`);
        }
      }
    }

    if (!release.releaseStores || release.releaseStores.length === 0) {
      errors.push('At least one store is required');
    } else {
      for (const rs of release.releaseStores) {
        const storeName = rs.store?.name ?? 'Unknown store';
        if (!rs.store?.ddexPartyId?.trim()) {
          errors.push(
            `Store "${storeName}" is missing a DDEX Party ID (required for delivery)`,
          );
        }
      }
    }

    if (release.grid && !isValidGRid(release.grid)) {
      errors.push('GRid format is invalid (must be 18 alphanumeric characters)');
    }

    if (!release.coverArtChecksumSha256) {
      errors.push('Cover art checksum is required');
    }

    if (release.coverArtUrl && release.coverArtFileSizeBytes == null) {
      errors.push('Cover art file size is required');
    }

    // --- Tracks ---
    if (!release.tracks || release.tracks.length === 0) {
      errors.push('At least one track is required');
    } else {
      // Track count validation per release type
      if (release.type) {
        const limits = RELEASE_TYPE_TRACK_LIMITS[release.type];
        if (limits) {
          const trackCount = release.tracks.length;
          if (trackCount < limits.min) {
            errors.push(
              `A ${release.type.toLowerCase()} must have at least ${limits.min} track(s), but has ${trackCount}`,
            );
          }
          if (trackCount > limits.max) {
            errors.push(
              `A ${release.type.toLowerCase()} must have at most ${limits.max} track(s), but has ${trackCount}`,
            );
          }
        }
      }

      for (const track of release.tracks) {
        if (track.status !== TrackStatus.VALIDATED) {
          errors.push(`Track "${track.title}" is not validated`);
        }

        // Songwriter/Composer/Lyricist required per track
        const trackContributors = track.trackContributors || [];
        const hasWritingCredit = trackContributors.some((tc) =>
          ReleaseService.WRITING_ROLES.includes(tc.role),
        );
        if (!hasWritingCredit) {
          errors.push(
            `Track "${track.title}" must have at least one songwriter, composer, or lyricist`,
          );
        }

        const hasMakingAvailableRight = await this.trackRightsControllerRepository.exist({
          where: {
            trackId: track.id,
            rightType: RightType.MAKING_AVAILABLE_RIGHT,
          },
        });

        if (!hasMakingAvailableRight) {
          errors.push(
            `Track "${track.title}" must have at least one rights controller with MAKING_AVAILABLE_RIGHT`,
          );
        }
      }

      // Parental advisory auto-derivation
      const hasExplicitTrack = release.tracks.some(
        (track) => track.parentalAdvisory === ReleaseParentalAdvisory.EXPLICIT,
      );
      if (
        hasExplicitTrack &&
        release.parentalAdvisory !== ReleaseParentalAdvisory.EXPLICIT
      ) {
        errors.push(
          'Release must be marked as Explicit because it contains explicit tracks',
        );
      }
    }

    // --- Contributors ---
    const primaryArtist = await this.releaseContributorRepository.findOne({
      where: { releaseId: id, role: ContributorRole.PRIMARY_ARTIST },
    });

    if (!primaryArtist) {
      errors.push('At least one primary artist contributor is required');
    }

    // --- Genres ---
    const hasPrimaryGenre = (release.genres || []).some(
      (releaseGenre) => releaseGenre.type === ReleaseGenreType.PRIMARY,
    );

    if (!hasPrimaryGenre) {
      errors.push('A primary genre is required');
    }

    const deals = await this.dealRepository.find({
      where: { releaseId: id, isActive: true },
    });

    if (deals.length === 0) {
      errors.push('At least one active deal is required');
    } else {
      for (const deal of deals) {
        const allTerritories = [...(deal.territories || []), ...(deal.excludedTerritories || [])];
        for (const territory of allTerritories) {
          if (!isValidIso3166Alpha2(territory)) {
            errors.push(`Invalid deal territory code: ${territory}`);
          }
        }
      }
      if (release.releaseStores?.length) {
        for (const rs of release.releaseStores) {
          if (!releaseStoreHasDealCoverage(rs.storeId, deals)) {
            const storeName = rs.store?.name ?? rs.storeId;
            errors.push(
              `No active deal covers store "${storeName}" (add a global deal or a deal for this store)`,
            );
          }
        }
      }
    }

    return { release, errors };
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
