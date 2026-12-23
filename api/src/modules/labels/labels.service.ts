import { NotFoundError } from '../../helpers/errors.helper';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Label } from '../../entities/label.entity';
import { escapeLike, getPagination, getPagingData, Pagination } from '../../helpers/pagination.helper';
import { UserService } from '../users/users.service';
import { CatalogUsageService } from '../catalog-access/catalog-usage.service';
import { UUID } from '../../types/common.types';
import { withCreator } from '../../common/person-ref';

@Injectable()
export class LabelService {
  constructor(
    @InjectRepository(Label)
    private readonly labelRepository: Repository<Label>,
    private readonly userService: UserService,
    private readonly catalogUsage: CatalogUsageService,
  ) {}

  // CREATE LABEL
  async createLabel({
    name,
    email,
    description,
    createdById,
    workspaceId,
    country,
    ddexPartyId,
    catalogPattern,
    catalogNextNumber,
  }: {
    name: string;
    email?: string;
    description?: string;
    createdById: UUID;
    workspaceId: UUID;
    country?: string;
    ddexPartyId?: string;
    catalogPattern?: string;
    catalogNextNumber?: number;
  }): Promise<Label> {
    const userExists = await this.userService.findUserById(createdById);
    if (!userExists) throw new NotFoundError('User not found');

    const newLabel = this.labelRepository.create({
      name,
      email,
      description,
      createdById,
      workspaceId,
      country: country?.toUpperCase(),
      ddexPartyId: ddexPartyId?.trim() || undefined,
      catalogPattern: catalogPattern || null,
      catalogNextNumber: catalogNextNumber ?? 1,
    });

    return this.labelRepository.save(newLabel);
  }

  // FETCH LABELS
  async fetchLabels({
    size,
    page,
    searchKey,
    workspaceId,
  }: {
    size: number;
    page: number;
    searchKey?: string;
    /** Undefined lists every workspace's labels. */
    workspaceId?: UUID;
  }): Promise<Pagination> {
    const { take, skip } = getPagination({ size, page });
    const condition: Record<string, unknown> = workspaceId ? { workspaceId } : {};
    if (searchKey) {
      condition.name = ILike(`%${escapeLike(searchKey)}%`);
    }
    const labels = await this.labelRepository.findAndCount({
      where: condition,
      relations: ['createdBy'],
      order: { name: 'ASC', createdAt: 'ASC' },
      take,
      skip,
    });
    const [rows, count] = labels;
    return getPagingData({ data: [rows.map((row) => withCreator(row)), count], size, page });
  }

  // GET LABEL BY ID
  async getLabelById(id: UUID): Promise<Label | null> {
    return this.labelRepository.findOne({ where: { id }, relations: ['createdBy'] });
  }

  // UPDATE LABEL
  async updateLabel({
    id,
    name,
    email,
    description,
    country,
    ddexPartyId,
    catalogPattern,
    catalogNextNumber,
  }: {
    id: UUID;
    name?: string;
    email?: string;
    description?: string;
    country?: string;
    ddexPartyId?: string;
    catalogPattern?: string;
    catalogNextNumber?: number;
  }): Promise<Label | null> {
    const labelExists = await this.labelRepository.findOne({ where: { id } });
    if (!labelExists) return null;

    labelExists.name = name || labelExists.name;
    labelExists.email = email || labelExists.email;
    labelExists.description = description || labelExists.description;
    labelExists.country = country?.toUpperCase() || labelExists.country;
    labelExists.ddexPartyId = ddexPartyId?.trim() || labelExists.ddexPartyId;
    // An empty pattern goes back to Lens numbers.
    if (catalogPattern !== undefined) labelExists.catalogPattern = catalogPattern || null;
    labelExists.catalogNextNumber = catalogNextNumber ?? labelExists.catalogNextNumber;

    return this.labelRepository.save(labelExists);
  }

  // DELETE LABEL
  async deleteLabel(id: UUID): Promise<void> {
    await this.catalogUsage.deleteLabel(id);
  }
}
