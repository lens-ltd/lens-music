import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Store } from '../../entities/store.entity';
import { Release } from '../../entities/release.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { UUID } from '../../types/common.types';
import { AssignReleaseStoresDto } from './dto/assign-release-stores.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { ReleaseStatus } from '../../constants/release.constants';

@Injectable()
export class StoresService {
  constructor(
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
    @InjectRepository(Release)
    private readonly releaseRepository: Repository<Release>,
    @InjectRepository(ReleaseStore)
    private readonly releaseStoreRepository: Repository<ReleaseStore>,
  ) {}

  /**
   * List stores ordered for admin UI. Optional isActive filter for pickers.
   */
  async fetchStores(options?: { isActive?: boolean }): Promise<Store[]> {
    const where =
      options?.isActive === undefined
        ? undefined
        : { isActive: options.isActive };

    return this.storeRepository.find({
      where,
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async getStoreById(id: UUID): Promise<Store> {
    const store = await this.storeRepository.findOne({ where: { id } });
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    return store;
  }

  async updateStore(id: UUID, dto: UpdateStoreDto): Promise<Store> {
    const store = await this.storeRepository.findOne({ where: { id } });

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    if (dto.isActive !== undefined) store.isActive = dto.isActive;

    return this.storeRepository.save(store);
  }

  async assignReleaseStores(
    releaseId: UUID,
    dto: AssignReleaseStoresDto,
    createdById: UUID,
  ): Promise<ReleaseStore[]> {
    const release = await this.releaseRepository.findOne({ where: { id: releaseId } });

    if (!release) {
      throw new NotFoundException('Release not found');
    }

    const storeIds = dto.storeIds || [];
    const stores = storeIds.length
      ? await this.storeRepository.find({ where: { id: In(storeIds) } })
      : [];

    if (stores.length !== storeIds.length) {
      throw new NotFoundException('One or more stores were not found');
    }

    const existingReleaseStores = await this.releaseStoreRepository.find({
      where: { releaseId },
    });

    const existingByStoreId = new Map(existingReleaseStores.map((item) => [item.storeId, item]));

    const toCreate = storeIds
      .filter((storeId) => !existingByStoreId.has(storeId))
      .map((storeId) =>
        this.releaseStoreRepository.create({
          releaseId,
          storeId,
          createdById,
        }),
      );

    const selectedStoreIds = new Set(storeIds);
    const toDeleteIds = existingReleaseStores
      .filter((item) => !selectedStoreIds.has(item.storeId))
      .map((item) => item.id);
    if (toDeleteIds.length > 0) await this.assertStoresMayLeave(release, toDeleteIds);

    if (toCreate.length > 0) {
      await this.releaseStoreRepository.save(toCreate);
    }

    if (toDeleteIds.length > 0) {
      await this.releaseStoreRepository.delete(toDeleteIds);
    }

    await this.resetValidatedReleaseToDraft(releaseId);

    return this.findReleaseStores(releaseId);
  }

  async findReleaseStores(releaseId: UUID): Promise<ReleaseStore[]> {
    const release = await this.releaseRepository.findOne({ where: { id: releaseId } });

    if (!release) {
      throw new NotFoundException('Release not found');
    }

    return this.releaseStoreRepository.find({
      where: { releaseId },
      relations: ['store'],
      order: {
        store: {
          sortOrder: 'ASC',
          name: 'ASC',
        },
      },
    });
  }

  async deleteReleaseStore(releaseId: UUID, releaseStoreId: UUID): Promise<void> {
    const releaseStore = await this.releaseStoreRepository.findOne({
      where: { id: releaseStoreId, releaseId },
    });

    if (!releaseStore) {
      throw new NotFoundException('Release store assignment not found');
    }

    const release = await this.releaseRepository.findOneOrFail({ where: { id: releaseId } });
    await this.assertStoresMayLeave(release, [releaseStoreId]);
    await this.releaseStoreRepository.delete(releaseStoreId);
    await this.resetValidatedReleaseToDraft(releaseId);
  }

  /** A change to a live release can add stores; leaving one takes a takedown (LIFE-5). */
  private async assertStoresMayLeave(release: Release, releaseStoreIds: UUID[]): Promise<void> {
    if (!release.revisionOfId) return;
    const leaving = await this.releaseStoreRepository.find({ where: { id: In(releaseStoreIds) } });
    const isOnStores = await this.releaseStoreRepository.exist({
      where: { releaseId: release.revisionOfId, storeId: In(leaving.map(({ storeId }) => storeId)) },
    });
    if (isOnStores) {
      throw new ConflictException('This release is already on that store. Ask for a takedown to remove it from stores');
    }
  }

  private async resetValidatedReleaseToDraft(releaseId: UUID): Promise<void> {
    const release = await this.releaseRepository.findOne({ where: { id: releaseId } });

    if (release?.status === ReleaseStatus.VALIDATED) {
      await this.releaseRepository.update(releaseId, { status: ReleaseStatus.DRAFT });
    }
  }
}
