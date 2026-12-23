import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { DeliveryStatus, MANUAL_PARTNER_SLUG } from '../../constants/delivery.constants';
import { Delivery } from '../../entities/delivery.entity';
import { DeliveryPartner } from '../../entities/delivery-partner.entity';
import { InboundFileStatus, PartnerInboundFile } from '../../entities/partner-inbound-file.entity';
import { Store } from '../../entities/store.entity';
import { StoreRoute } from '../../entities/store-route.entity';
import { UUID } from '../../types/common.types';
import { AdapterRegistry } from './adapters/adapter.registry';
import { CreatePartnerDto, SetStoreRouteDto, UpdatePartnerDto } from './dto/delivery.dto';

const CONNECTION_FIELDS = ['host', 'port', 'username', 'basePath', 'ackPath', 'hostKey', 'baseUrl'] as const;

/** Partners and the routes that say which partner carries each store. */
@Injectable()
export class PartnersService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(DeliveryPartner)
    private readonly partners: Repository<DeliveryPartner>,
    @InjectRepository(StoreRoute)
    private readonly routes: Repository<StoreRoute>,
    @InjectRepository(Store)
    private readonly stores: Repository<Store>,
    @InjectRepository(Delivery)
    private readonly deliveries: Repository<Delivery>,
    private readonly registry: AdapterRegistry,
  ) {}

  /** Partners with the stores each carries and its last successful delivery. */
  async list() {
    const [partners, routes, lastSent, unreadable] = await Promise.all([
      this.partners.find({ order: { isActive: 'DESC', name: 'ASC' } }),
      this.routes.find({ where: { isActive: true }, relations: { store: true } }),
      this.deliveries
        .createQueryBuilder('delivery')
        .select('delivery.partnerId', 'partnerId')
        .addSelect('MAX(delivery.sentAt)', 'lastSentAt')
        .where('delivery.status IN (:...statuses)', {
          statuses: [DeliveryStatus.SENT, DeliveryStatus.ACKNOWLEDGED],
        })
        .groupBy('delivery.partnerId')
        .getRawMany<{ partnerId: UUID; lastSentAt: Date | null }>(),
      this.dataSource
        .getRepository(PartnerInboundFile)
        .createQueryBuilder('file')
        .select('file.partnerId', 'partnerId')
        .addSelect('COUNT(*)::int', 'count')
        .where('file.status = :status', { status: InboundFileStatus.UNREADABLE })
        .groupBy('file.partnerId')
        .getRawMany<{ partnerId: UUID; count: number }>(),
    ]);
    const lastSentAt = new Map(lastSent.map((row) => [row.partnerId, row.lastSentAt]));
    return partners.map((partner) => ({
      id: partner.id,
      slug: partner.slug,
      name: partner.name,
      kind: partner.kind,
      ernVersion: partner.ernVersion ?? null,
      recipientDpid: partner.recipientDpid ?? null,
      // The name of a variable, never its value.
      secretRef: partner.secretRef ?? null,
      connection: {
        host: partner.config?.host ?? null,
        port: partner.config?.port ?? null,
        username: partner.config?.username ?? null,
        basePath: partner.config?.basePath ?? null,
        ackPath: partner.config?.ackPath ?? null,
        hostKey: partner.config?.hostKey ?? null,
        baseUrl: partner.config?.baseUrl ?? null,
      },
      isSandbox: partner.isSandbox,
      isActive: partner.isActive,
      // Whether Lens can deliver to this kind of partner today.
      isDeliverable: this.registry.supports(partner),
      // Files the partner sent that nobody could read: a person has to look.
      unreadableFiles: unreadable.find((row) => row.partnerId === partner.id)?.count ?? 0,
      lastSentAt: lastSentAt.get(partner.id) ?? null,
      stores: routes
        .filter((route) => route.partnerId === partner.id && route.store)
        .sort((a, b) => a.store.sortOrder - b.store.sortOrder)
        .map((route) => ({ id: route.store.id, name: route.store.name, slug: route.store.slug })),
    }));
  }

  /** Every store with the partner that carries it, if any. */
  async storeRoutes() {
    const [stores, routes] = await Promise.all([
      this.stores.find({ order: { sortOrder: 'ASC', name: 'ASC' } }),
      this.routes.find({
        where: { isActive: true },
        relations: { partner: true },
        order: { priority: 'DESC', createdAt: 'ASC' },
      }),
    ]);
    return stores.map((store) => {
      const route = routes.find((item) => item.storeId === store.id && item.partner?.isActive);
      return {
        storeId: store.id,
        name: store.name,
        slug: store.slug,
        isActive: store.isActive,
        route: route
          ? {
              id: route.id,
              partnerId: route.partnerId,
              partnerName: route.partner.name,
              partnerKind: route.partner.kind,
              partnerStoreCode: route.partnerStoreCode ?? null,
              isSandbox: route.partner.isSandbox,
            }
          : null,
      };
    });
  }

  async create(dto: CreatePartnerDto, actor: AuthUser): Promise<DeliveryPartner> {
    if (await this.partners.findOne({ where: { slug: dto.slug } })) {
      throw new ConflictException('A partner with this slug already exists');
    }
    return this.partners.save(
      this.partners.create({
        slug: dto.slug,
        name: dto.name.trim(),
        kind: dto.kind,
        ernVersion: '4.3',
        recipientDpid: dto.recipientDpid || undefined,
        secretRef: dto.secretRef || undefined,
        config: {},
        // A new partner is a sandbox until someone says it is live.
        isSandbox: true,
        isActive: true,
        createdById: actor.id,
      }),
    );
  }

  async update(id: UUID, dto: UpdatePartnerDto, actor: AuthUser): Promise<DeliveryPartner> {
    const partner = await this.partners.findOne({ where: { id } });
    if (!partner) throw new NotFoundException('Partner not found');
    if (dto.name !== undefined) partner.name = dto.name.trim();
    if (dto.recipientDpid !== undefined) {
      partner.recipientDpid = dto.recipientDpid || (null as never);
    }
    if (dto.secretRef !== undefined) partner.secretRef = dto.secretRef || (null as never);
    if (dto.connection) {
      const config = { ...partner.config };
      for (const key of CONNECTION_FIELDS) {
        const value = dto.connection[key];
        if (value !== undefined) Object.assign(config, { [key]: value || undefined });
      }
      partner.config = config;
    }
    if (dto.isSandbox !== undefined) {
      if (!dto.isSandbox && !partner.recipientDpid) {
        throw new ConflictException(
          'A partner needs a DDEX party id before it can leave the sandbox',
        );
      }
      partner.isSandbox = dto.isSandbox;
    }
    if (dto.isActive !== undefined) {
      if (!dto.isActive && partner.slug === MANUAL_PARTNER_SLUG) {
        const others = await this.partners.count({
          where: { isActive: true, id: Not(partner.id) },
        });
        if (others === 0) {
          throw new ConflictException('The last active partner cannot be turned off');
        }
      }
      partner.isActive = dto.isActive;
    }
    partner.lastUpdatedById = actor.id;
    return this.partners.save(partner);
  }

  /**
   * Routes a store to a partner. The store's other routes are turned off, so
   * moving a store from one partner to another is this one call.
   */
  async setStoreRoute(storeId: UUID, dto: SetStoreRouteDto, actor: AuthUser): Promise<StoreRoute> {
    const [store, partner] = await Promise.all([
      this.stores.findOne({ where: { id: storeId } }),
      this.partners.findOne({ where: { id: dto.partnerId } }),
    ]);
    if (!store) throw new NotFoundException('Store not found');
    if (!partner) throw new NotFoundException('Partner not found');
    if (!partner.isActive) throw new ConflictException('This partner is turned off');

    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(StoreRoute);
      await repository.update(
        { storeId, partnerId: Not(partner.id) },
        { isActive: false, lastUpdatedById: actor.id },
      );
      const existing = await repository.findOne({ where: { storeId, partnerId: partner.id } });
      const route =
        existing ?? repository.create({ storeId, partnerId: partner.id, createdById: actor.id });
      route.isActive = true;
      route.priority = 0;
      if (dto.partnerStoreCode !== undefined) {
        route.partnerStoreCode = dto.partnerStoreCode.trim() || (null as never);
      }
      route.lastUpdatedById = actor.id;
      return repository.save(route);
    });
  }
}
