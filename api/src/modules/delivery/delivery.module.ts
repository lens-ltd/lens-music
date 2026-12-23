import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Deal } from '../../entities/deal.entity';
import { Delivery } from '../../entities/delivery.entity';
import { DeliveryEvent } from '../../entities/delivery-event.entity';
import { DeliveryPartner } from '../../entities/delivery-partner.entity';
import { PartnerEntityMap } from '../../entities/partner-entity-map.entity';
import { Release } from '../../entities/release.entity';
import { ReleaseStore } from '../../entities/release-store.entity';
import { Store } from '../../entities/store.entity';
import { StoreRoute } from '../../entities/store-route.entity';
import { DdexModule } from '../ddex/ddex.module';
import { IdentifiersModule } from '../identifiers/identifiers.module';
import { AdapterRegistry } from './adapters/adapter.registry';
import { ManualAdapter } from './adapters/manual.adapter';
import { DeliveryQueryService } from './delivery-query.service';
import { DeliveryStatusService } from './delivery-status.service';
import { DeliveryController } from './delivery.controller';
import { DeliveryProcessor } from './delivery.processor';
import { DeliveryService } from './delivery.service';
import { DdexPackageBuilder } from './packaging/ddex-package.builder';
import { CloudinaryPackageStorage } from './packaging/cloudinary-package-storage';
import { OldPackagesService } from './packaging/old-packages.service';
import { LocalDiskPackageStorage, PACKAGE_STORAGE } from './packaging/package-storage';
import { PartnersService } from './partners.service';

/**
 * Delivery of releases to partners (spec section 3): entities, the queue
 * worker, the adapters and the admin endpoints.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Delivery,
      DeliveryEvent,
      DeliveryPartner,
      StoreRoute,
      PartnerEntityMap,
      Release,
      ReleaseStore,
      Store,
      Deal,
    ]),
    DdexModule,
    IdentifiersModule,
  ],
  controllers: [DeliveryController],
  providers: [
    DeliveryService,
    DeliveryQueryService,
    DeliveryStatusService,
    DeliveryProcessor,
    PartnersService,
    DdexPackageBuilder,
    ManualAdapter,
    AdapterRegistry,
    {
      provide: PACKAGE_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get<string>('DELIVERY_PACKAGE_STORAGE') === 'cloudinary'
          ? new CloudinaryPackageStorage(config)
          : new LocalDiskPackageStorage(config),
    },
    OldPackagesService,
  ],
  exports: [DeliveryService, DeliveryQueryService],
})
export class DeliveryModule {}
