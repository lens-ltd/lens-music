import { UUID } from '../../types/common.types';
import { SecurityEventKind } from '../../entities/security-event.entity';
import { SecurityEventsService } from '../security/security-events.service';
import {
  Body,
  Controller,
  ConflictException,
  Get,
  GoneException,
  HttpCode,
  HttpStatus,
  Inject,
  Ip,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Response } from 'express';
import { Repository } from 'typeorm';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AnyPermission, Permissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { DeliveryEventSource, DeliveryStatus } from '../../constants/delivery.constants';
import { PERMISSIONS } from '../../constants/permission.constants';
import { Delivery } from '../../entities/delivery.entity';
import { Store } from '../../entities/store.entity';
import { CatalogAccessService } from '../catalog-access/catalog-access.service';
import { DeliveryQueryService } from './delivery-query.service';
import { DeliveryStatusService } from './delivery-status.service';
import { DeliveryService } from './delivery.service';
import {
  CreatePartnerDto,
  ListDeliveriesQueryDto,
  RecordDeliveryStatusDto,
  RequestTakedownDto,
  SetStoreRouteDto,
  UpdatePartnerDto,
} from './dto/delivery.dto';
import { PACKAGE_STORAGE, PackageStorage } from './packaging/package-storage';
import { PartnersService } from './partners.service';
import { Audited } from '../audit/audited.decorator';

const STAFF_PERMISSIONS: string[] = [
  PERMISSIONS.READ_DELIVERY,
  PERMISSIONS.MANAGE_DELIVERY,
  PERMISSIONS.REVIEW_RELEASE,
];

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DeliveryController {
  constructor(
    private readonly service: DeliveryService,
    private readonly query: DeliveryQueryService,
    private readonly statuses: DeliveryStatusService,
    private readonly partners: PartnersService,
    private readonly catalogAccess: CatalogAccessService,
    @InjectRepository(Delivery)
    private readonly deliveries: Repository<Delivery>,
    @InjectRepository(Store)
    private readonly stores: Repository<Store>,
    @Inject(PACKAGE_STORAGE) private readonly storage: PackageStorage,
    private readonly events: SecurityEventsService,
  ) {}

  // -------------------------------------------------------------- deliveries

  @Get('deliveries')
  @Permissions(PERMISSIONS.READ_DELIVERY)
  async list(@Query() query: ListDeliveriesQueryDto) {
    return { message: 'Deliveries fetched successfully', data: await this.query.list(query) };
  }

  @Get('deliveries/summary')
  @Permissions(PERMISSIONS.READ_DELIVERY)
  async summary() {
    return { message: 'Delivery summary fetched successfully', data: await this.query.summary() };
  }

  @Get('deliveries/takedown-requests')
  @Permissions(PERMISSIONS.READ_DELIVERY)
  async takedownRequests() {
    return {
      message: 'Takedown requests fetched successfully',
      data: await this.query.takedownRequests(),
    };
  }

  @Get('deliveries/:id')
  @Permissions(PERMISSIONS.READ_DELIVERY)
  async detail(@Param('id', ParseUUIDPipe) id: string) {
    return { message: 'Delivery fetched successfully', data: await this.query.detail(id) };
  }

  @Post('deliveries/:id/retry')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_DELIVERY)
  @Audited('delivery')
  async retry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.service.retry(id, user);
    return { message: 'Delivery queued again', data: await this.query.detail(id) };
  }

  @Post('deliveries/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_DELIVERY)
  @Audited('delivery')
  async cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.service.cancel(id, user);
    return { message: 'Delivery cancelled', data: await this.query.detail(id) };
  }

  /** A manual package has been uploaded to the recipient. */
  @Post('deliveries/:id/mark-sent')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_DELIVERY)
  @Audited('delivery')
  async markSent(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.service.markSent(id, user);
    return { message: 'Delivery marked as sent', data: await this.query.detail(id) };
  }

  /** What the recipient or a store said, entered by hand. */
  @Post('deliveries/:id/status')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_DELIVERY)
  @Audited('delivery')
  async recordStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordDeliveryStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    const delivery = await this.deliveries.findOne({ where: { id } });
    if (!delivery) throw new NotFoundException('Delivery not found');
    if (
      delivery.status !== DeliveryStatus.SENT &&
      delivery.status !== DeliveryStatus.ACKNOWLEDGED
    ) {
      throw new ConflictException('A result can only be recorded once the delivery is sent');
    }
    let storeSlug: string | undefined;
    if (dto.storeId) {
      const store = await this.stores.findOne({ where: { id: dto.storeId } });
      if (!store || !delivery.storeIds.includes(store.id)) {
        throw new NotFoundException('This store is not part of the delivery');
      }
      storeSlug = store.slug;
    }
    await this.statuses.apply(
      [
        {
          deliveryId: id,
          storeSlug,
          status: dto.status,
          storeUrl: dto.storeUrl,
          message: dto.message,
          occurredAt: new Date(),
          raw: { enteredBy: user.id },
        },
      ],
      DeliveryEventSource.ADMIN,
      user.id,
    );
    return { message: 'Result recorded', data: await this.query.detail(id) };
  }

  @Get('deliveries/:id/package')
  @Permissions(PERMISSIONS.MANAGE_DELIVERY)
  async downloadPackage(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const delivery = await this.deliveries.findOne({ where: { id } });
    if (!delivery) throw new NotFoundException('Delivery not found');
    if (!delivery.packageKey) throw new NotFoundException('This delivery has no package');
    const stored = await this.storage.open(delivery.packageKey);
    if (!stored) {
      throw new GoneException('The package is no longer stored. Build it again to download it.');
    }
    // A package holds every audio file of the release.
    await this.events.record({
      kind: SecurityEventKind.MASTER_OPENED,
      actorId: user.id as UUID,
      ip,
      details: { deliveryId: id, files: await this.query.audioFileCount(delivery.releaseId) },
    });
    response.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${delivery.batchId ?? delivery.id}.zip"`,
    });
    const size = stored.sizeBytes ?? Number(delivery.packageSizeBytes ?? 0);
    if (size > 0) response.setHeader('Content-Length', String(size));
    return new StreamableFile(stored.stream);
  }

  // ---------------------------------------------------------------- releases

  /** One line per store. Staff also see the recipient's words and the deliveries. */
  @Get('releases/:releaseId/delivery')
  @Permissions(PERMISSIONS.READ_RELEASE)
  async releaseDelivery(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const release = await this.catalogAccess.assertCanReadRelease(releaseId, user);
    const forStaff = (user.permissions ?? []).some((permission) =>
      STAFF_PERMISSIONS.includes(permission),
    );
    return {
      message: 'Release delivery fetched successfully',
      data: await this.query.releaseView(release, { forStaff }),
    };
  }

  /** What would stop this release from being delivered, for the review screen. */
  @Get('releases/:releaseId/delivery/blockers')
  @AnyPermission(PERMISSIONS.REVIEW_RELEASE, PERMISSIONS.MANAGE_DELIVERY)
  async blockers(@Param('releaseId', ParseUUIDPipe) releaseId: string) {
    return {
      message: 'Delivery blockers fetched successfully',
      data: await this.service.blockers(releaseId),
    };
  }

  /** Deliver an approved release, or deliver it again after a change. */
  @Post('releases/:releaseId/deliver')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.MANAGE_DELIVERY)
  @Audited('release', 'releaseId')
  async deliver(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const deliveries = await this.service.deliverRelease(releaseId, user);
    return {
      message: 'Delivery queued',
      data: deliveries.map((delivery) => ({ id: delivery.id, status: delivery.status })),
    };
  }

  @Post('releases/:releaseId/takedown-request')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.REQUEST_TAKEDOWN)
  @Audited('release', 'releaseId')
  async requestTakedown(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @Body() dto: RequestTakedownDto,
    @CurrentUser() user: AuthUser,
  ) {
    // Asking is not an edit: the release is locked by now, and stays so.
    await this.catalogAccess.assertCanWriteRelease(releaseId, user, { allowLocked: true });
    await this.service.requestTakedown(releaseId, dto.reason, user);
    return { message: 'Takedown requested' };
  }

  @Post('releases/:releaseId/takedown-request/approve')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.APPROVE_TAKEDOWN)
  @Audited('release', 'releaseId')
  async approveTakedown(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const deliveries = await this.service.approveTakedown(releaseId, user);
    return {
      message: 'Takedown approved',
      data: deliveries.map((delivery) => ({ id: delivery.id, status: delivery.status })),
    };
  }

  @Post('releases/:releaseId/takedown-request/decline')
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.APPROVE_TAKEDOWN)
  @Audited('release', 'releaseId')
  async declineTakedown(
    @Param('releaseId', ParseUUIDPipe) releaseId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.service.declineTakedown(releaseId, user);
    return { message: 'Takedown request declined' };
  }

  // ---------------------------------------------------------------- partners

  @Get('delivery-partners')
  @Permissions(PERMISSIONS.READ_DELIVERY)
  async listPartners() {
    return { message: 'Partners fetched successfully', data: await this.partners.list() };
  }

  @Post('delivery-partners')
  @Permissions(PERMISSIONS.MANAGE_PARTNERS)
  @Audited('partner')
  async createPartner(@Body() dto: CreatePartnerDto, @CurrentUser() user: AuthUser) {
    return { message: 'Partner created', data: await this.partners.create(dto, user) };
  }

  @Patch('delivery-partners/:id')
  @Permissions(PERMISSIONS.MANAGE_PARTNERS)
  @Audited('partner')
  async updatePartner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerDto,
    @CurrentUser() user: AuthUser,
  ) {
    return { message: 'Partner updated', data: await this.partners.update(id, dto, user) };
  }

  @Get('store-routes')
  @Permissions(PERMISSIONS.READ_DELIVERY)
  async storeRoutes() {
    return { message: 'Store routes fetched successfully', data: await this.partners.storeRoutes() };
  }

  @Put('stores/:storeId/route')
  @Permissions(PERMISSIONS.MANAGE_PARTNERS)
  async setStoreRoute(
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body() dto: SetStoreRouteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return {
      message: 'Store routed',
      data: await this.partners.setStoreRoute(storeId, dto, user),
    };
  }
}
