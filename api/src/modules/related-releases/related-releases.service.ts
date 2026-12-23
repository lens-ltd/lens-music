import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RelatedRelease } from '../../entities/related-release.entity';
import { Release } from '../../entities/release.entity';
import { CreateRelatedReleaseDto } from './dto/create-related-release.dto';
import { UpdateRelatedReleaseDto } from './dto/update-related-release.dto';
import { UUID } from '../../types/common.types';
import { ReleaseStatus } from '../../constants/release.constants';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { CatalogAccessService } from '../catalog-access/catalog-access.service';

@Injectable()
export class RelatedReleasesService {
  constructor(
    @InjectRepository(RelatedRelease)
    private readonly relatedReleaseRepository: Repository<RelatedRelease>,
    @InjectRepository(Release)
    private readonly releaseRepository: Repository<Release>,
    private readonly catalogAccess: CatalogAccessService,
  ) {}

  async create(
    releaseId: UUID,
    dto: CreateRelatedReleaseDto,
    user: AuthUser,
  ): Promise<RelatedRelease> {
    await this.ensureRelease(releaseId);
    if (!dto.relatedReleaseId?.trim() && !dto.externalId?.trim()) {
      throw new BadRequestException(
        'Either relatedReleaseId or externalId is required',
      );
    }
    if (dto.relatedReleaseId) {
      if (dto.relatedReleaseId === releaseId) {
        throw new BadRequestException('A release cannot relate to itself');
      }
      await this.assertCanName(dto.relatedReleaseId, user);
    }
    const row = this.relatedReleaseRepository.create({
      releaseId,
      relatedReleaseId: dto.relatedReleaseId || undefined,
      relationType: dto.relationType,
      externalId: dto.externalId?.trim() || undefined,
      createdById: user.id,
    });
    const saved = await this.relatedReleaseRepository.save(row);
    await this.resetValidatedReleaseToDraft(releaseId);
    const [shown] = await this.find({ id: saved.id }, user);
    return shown;
  }

  async findByReleaseId(releaseId: UUID, user: AuthUser): Promise<RelatedRelease[]> {
    return this.find({ releaseId }, user);
  }

  /** The links, with the other release only where the user may read that one too. */
  private async find(
    where: { id: UUID } | { releaseId: UUID },
    user: AuthUser,
  ): Promise<RelatedRelease[]> {
    const rows = await this.relatedReleaseRepository.find({
      where,
      relations: ['relatedRelease'],
      order: { createdAt: 'ASC' },
    });
    for (const row of rows) {
      if (row.relatedRelease && !this.catalogAccess.canReadRelease(row.relatedRelease, user)) {
        row.relatedRelease = undefined;
      }
    }
    return rows;
  }

  /** One the user may not read gets the same answer as one that does not exist. */
  private async assertCanName(relatedReleaseId: UUID, user: AuthUser): Promise<void> {
    const target = await this.releaseRepository.findOne({ where: { id: relatedReleaseId } });
    if (!target || !this.catalogAccess.canReadRelease(target, user)) {
      throw new NotFoundException('Related release not found');
    }
  }

  async update(
    releaseId: UUID,
    id: UUID,
    dto: UpdateRelatedReleaseDto,
    user: AuthUser,
  ): Promise<RelatedRelease> {
    const row = await this.relatedReleaseRepository.findOne({
      where: { id, releaseId },
    });
    if (!row) {
      throw new NotFoundException('Related release link not found');
    }
    if (dto.relatedReleaseId !== undefined) {
      if (dto.relatedReleaseId === releaseId) {
        throw new BadRequestException('A release cannot relate to itself');
      }
      if (dto.relatedReleaseId && dto.relatedReleaseId !== row.relatedReleaseId) {
        await this.assertCanName(dto.relatedReleaseId, user);
      }
      row.relatedReleaseId = dto.relatedReleaseId || undefined;
    }
    if (dto.relationType !== undefined) {
      row.relationType = dto.relationType;
    }
    if (dto.externalId !== undefined) {
      row.externalId = dto.externalId?.trim() || undefined;
    }
    const relatedId = row.relatedReleaseId;
    const ext = row.externalId;
    if (!relatedId && !ext?.trim()) {
      throw new BadRequestException(
        'Either relatedReleaseId or externalId is required',
      );
    }
    const saved = await this.relatedReleaseRepository.save(row);
    await this.resetValidatedReleaseToDraft(releaseId);
    const [shown] = await this.find({ id: saved.id }, user);
    return shown;
  }

  async delete(releaseId: UUID, id: UUID): Promise<void> {
    const row = await this.relatedReleaseRepository.findOne({
      where: { id, releaseId },
    });
    if (!row) {
      throw new NotFoundException('Related release link not found');
    }
    await this.relatedReleaseRepository.delete(id);
    await this.resetValidatedReleaseToDraft(releaseId);
  }

  private async ensureRelease(releaseId: UUID): Promise<void> {
    const release = await this.releaseRepository.findOne({
      where: { id: releaseId },
    });
    if (!release) {
      throw new NotFoundException('Release not found');
    }
  }

  private async resetValidatedReleaseToDraft(releaseId: UUID): Promise<void> {
    const release = await this.releaseRepository.findOne({
      where: { id: releaseId },
    });
    if (release?.status === ReleaseStatus.VALIDATED) {
      await this.releaseRepository.update(releaseId, {
        status: ReleaseStatus.DRAFT,
      });
    }
  }
}
