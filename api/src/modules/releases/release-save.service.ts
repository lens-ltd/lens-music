import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { ContributorRole } from '../../constants/contributor.constants';
import { ReleaseLabelType } from '../../constants/release-label.constants';
import {
  ReleaseGenreType,
  ReleaseStatus,
  ReleaseTerritoryMode,
} from '../../constants/release.constants';
import { Contributor } from '../../entities/contributor.entity';
import { Genre } from '../../entities/genre.entity';
import { Label } from '../../entities/label.entity';
import { ReleaseContributor } from '../../entities/release-contributor.entity';
import { ReleaseGenre } from '../../entities/release-genre.entity';
import { ReleaseLabel } from '../../entities/release-label.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { Release } from '../../entities/release.entity';
import { Store } from '../../entities/store.entity';
import {
  isValidGRid,
  isValidIso3166Alpha2,
  isValidIso639Language,
} from '../../helpers/releases.helper';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { CatalogAccessService, FIXED_ON_STORES } from '../catalog-access/catalog-access.service';
import { UUID } from '../../types/common.types';
import { IdentifiersService } from '../identifiers/identifiers.service';
import { SaveReleaseDto } from './dto/save-release.dto';
import { ReleaseRevisionService } from './release-revision.service';
import { transition } from './release-transitions';

const has = <K extends keyof SaveReleaseDto>(dto: SaveReleaseDto, key: K): boolean =>
  Object.prototype.hasOwnProperty.call(dto, key) && dto[key] !== undefined;

const text = (value: string | null | undefined): string | undefined =>
  value?.trim() || undefined;

/**
 * The wizard's one write (WIZ-31): overview fields, main artists, genres,
 * territory scope, store selection and label, all or nothing. The caller has
 * already checked that the user may edit the release and supplies the
 * transaction.
 */
@Injectable()
export class ReleaseSaveService {
  constructor(
    private readonly catalogAccess: CatalogAccessService,
    private readonly revisions: ReleaseRevisionService,
  ) {}

  async save(
    release: Release,
    dto: SaveReleaseDto,
    user: AuthUser,
    manager: EntityManager,
  ): Promise<void> {
    const userId = user.id;
    const { upc, grid, releaseAsap } = release;
    this.applyOverview(release, dto);
    if (release.revisionOfId) {
      if ((release.upc || null) !== (upc || null) || (release.grid || null) !== (grid || null)) {
        throw new ConflictException(FIXED_ON_STORES);
      }
      if (release.releaseAsap && !releaseAsap) throw new ConflictException('This release already has a date');
    }
    this.applyScope(release, dto);

    // A change after validation sends the release back to draft to be checked again.
    if (release.status === ReleaseStatus.VALIDATED) {
      transition(release, ReleaseStatus.DRAFT);
    }
    release.lastUpdatedById = userId;
    await manager.getRepository(Release).save(release);

    if (has(dto, 'mainArtistIds')) {
      await this.catalogAccess.assertCanCredit(release.workspaceId, dto.mainArtistIds ?? [], user, {
        releaseId: release.id,
        manager,
      });
      await this.replaceMainArtists(release.id, dto.mainArtistIds ?? [], userId, manager);
    }
    if (has(dto, 'primaryGenreId') || dto.primaryGenreId === null) {
      await this.setGenre(release.id, ReleaseGenreType.PRIMARY, dto.primaryGenreId, manager);
    }
    if (has(dto, 'secondaryGenreId') || dto.secondaryGenreId === null) {
      await this.setGenre(release.id, ReleaseGenreType.SECONDARY, dto.secondaryGenreId, manager);
    }
    if (has(dto, 'storeIds') && !release.autoAddNewStores) {
      if (release.revisionOfId) await this.revisions.assertKeepsStores(manager, release, dto.storeIds ?? []);
      await this.replaceStores(release.id, dto.storeIds ?? [], userId, manager);
    }
    if (has(dto, 'primaryLabelId') || dto.primaryLabelId === null) {
      if (dto.primaryLabelId) {
        await this.catalogAccess.assertCanUseLabel(release.workspaceId, dto.primaryLabelId, user, {
          releaseId: release.id,
          manager,
        });
      }
      await this.setPrimaryLabel(release.id, dto.primaryLabelId, userId, manager);
    }
  }

  private applyOverview(release: Release, dto: SaveReleaseDto) {
    if (has(dto, 'title')) release.title = dto.title?.trim() ?? '';
    if (has(dto, 'type')) release.type = dto.type;
    if (dto.titleVersion !== undefined) release.titleVersion = text(dto.titleVersion);
    if (dto.primaryLanguage !== undefined) {
      const language = text(dto.primaryLanguage)?.toLowerCase();
      if (language && !isValidIso639Language(language)) {
        throw new BadRequestException('Choose a language from the list.');
      }
      release.primaryLanguage = language;
    }
    if (has(dto, 'parentalAdvisory')) release.parentalAdvisory = dto.parentalAdvisory!;

    if (has(dto, 'releaseAsap')) release.releaseAsap = dto.releaseAsap!;
    if (dto.digitalReleaseDate !== undefined && !release.releaseAsap) {
      release.digitalReleaseDate = dto.digitalReleaseDate ?? undefined;
    }
    if (release.releaseAsap && has(dto, 'releaseAsap')) {
      // The date is worked out when the release is submitted.
      release.digitalReleaseDate = undefined;
    }
    if (dto.originalReleaseDate !== undefined) {
      release.originalReleaseDate = dto.originalReleaseDate ?? undefined;
    }
    if (dto.preorderDate !== undefined) {
      release.preorderDate = dto.preorderDate ?? undefined;
    }

    for (const key of ['cLine', 'pLine'] as const) {
      const line = dto[key];
      if (line === undefined) continue;
      release[key] = line?.owner?.trim()
        ? { year: line.year, owner: line.owner.trim() }
        : null;
    }

    if (dto.upc !== undefined) {
      release.upc = dto.upc ? IdentifiersService.normalizeUserUpc(dto.upc) : undefined;
    }
    if (dto.grid !== undefined) {
      const grid = text(dto.grid);
      if (grid && !isValidGRid(grid)) {
        throw new BadRequestException('This GRid is not valid. It has 18 letters and digits.');
      }
      release.grid = grid;
    }
    if (dto.description !== undefined) release.description = text(dto.description);
    if (dto.marketingComment !== undefined) {
      release.marketingComment = text(dto.marketingComment);
    }
    if (has(dto, 'keywords')) {
      release.keywords = (dto.keywords ?? []).map((keyword) => keyword.trim()).filter(Boolean);
    }
  }

  private applyScope(release: Release, dto: SaveReleaseDto) {
    if (has(dto, 'territoryMode')) release.territoryMode = dto.territoryMode!;
    if (has(dto, 'territories')) {
      const codes = Array.from(
        new Set((dto.territories ?? []).map((code) => code.trim().toUpperCase())),
      );
      const unknown = codes.find((code) => !isValidIso3166Alpha2(code));
      if (unknown) throw new BadRequestException(`“${unknown}” is not a country code.`);
      release.territories = codes;
    }
    // Worldwide stores no list.
    if (release.territoryMode === ReleaseTerritoryMode.WORLDWIDE) release.territories = [];
    if (has(dto, 'autoAddNewStores')) release.autoAddNewStores = dto.autoAddNewStores!;
  }

  private async replaceMainArtists(
    releaseId: UUID,
    contributorIds: string[],
    userId: UUID,
    manager: EntityManager,
  ) {
    const ids = Array.from(new Set(contributorIds));
    if (ids.length > 0) {
      const found = await manager.getRepository(Contributor).count({ where: { id: In(ids) } });
      if (found !== ids.length) throw new NotFoundException('Contributor not found');
    }
    const repository = manager.getRepository(ReleaseContributor);
    const existing = await repository.find({
      where: { releaseId, role: ContributorRole.PRIMARY_ARTIST },
    });
    const stale = existing.filter((row) => !ids.includes(row.contributorId));
    if (stale.length > 0) await repository.remove(stale);
    for (const [index, contributorId] of ids.entries()) {
      const row =
        existing.find((item) => item.contributorId === contributorId) ??
        repository.create({
          releaseId,
          contributorId: contributorId as UUID,
          role: ContributorRole.PRIMARY_ARTIST,
          createdById: userId,
        });
      row.sequenceNumber = index + 1;
      await repository.save(row);
    }
  }

  private async setGenre(
    releaseId: UUID,
    type: ReleaseGenreType,
    genreId: string | null | undefined,
    manager: EntityManager,
  ) {
    const repository = manager.getRepository(ReleaseGenre);
    await repository.delete({ releaseId, type });
    if (!genreId) return;
    const genre = await manager.getRepository(Genre).findOne({ where: { id: genreId as UUID } });
    if (!genre) throw new NotFoundException('Genre not found');
    await repository.save(repository.create({ releaseId, genreId, type }));
  }

  private async replaceStores(
    releaseId: UUID,
    storeIds: string[],
    userId: UUID,
    manager: EntityManager,
  ) {
    const ids = Array.from(new Set(storeIds));
    if (ids.length > 0) {
      const found = await manager
        .getRepository(Store)
        .count({ where: { id: In(ids), isActive: true } });
      if (found !== ids.length) throw new NotFoundException('Store not found');
    }
    const repository = manager.getRepository(ReleaseStore);
    const existing = await repository.find({ where: { releaseId } });
    const stale = existing.filter((row) => !ids.includes(row.storeId));
    if (stale.length > 0) await repository.remove(stale);
    const have = new Set(existing.map((row) => row.storeId));
    const fresh = ids.filter((id) => !have.has(id as UUID));
    if (fresh.length > 0) {
      await repository.save(
        fresh.map((storeId) =>
          repository.create({ releaseId, storeId: storeId as UUID, createdById: userId }),
        ),
      );
    }
  }

  private async setPrimaryLabel(
    releaseId: UUID,
    labelId: string | null | undefined,
    userId: UUID,
    manager: EntityManager,
  ) {
    const repository = manager.getRepository(ReleaseLabel);
    await repository.delete({ releaseId, type: ReleaseLabelType.PRIMARY });
    if (!labelId) return;
    const label = await manager.getRepository(Label).findOne({ where: { id: labelId as UUID } });
    if (!label) throw new NotFoundException('Label not found');
    // The label may already be attached as a secondary one.
    await repository.delete({ releaseId, labelId: labelId as UUID });
    await repository.save(
      repository.create({
        releaseId,
        labelId: labelId as UUID,
        type: ReleaseLabelType.PRIMARY,
        createdById: userId,
      }),
    );
  }
}
