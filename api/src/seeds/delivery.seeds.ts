import { DataSource } from 'typeorm';
import { DeliveryPartnerKind, MANUAL_PARTNER_SLUG } from '../constants/delivery.constants';
import { DeliveryPartner } from '../entities/delivery-partner.entity';
import { Store } from '../entities/store.entity';
import { StoreRoute } from '../entities/store-route.entity';
import logger from '../utils/logger';

/**
 * Makes sure the manual partner exists and that every active store has a
 * route. A store that already has one, to any partner, is left alone, so a
 * reseed never moves a store an admin has routed.
 */
export const seedDeliveryRoutes = async (dataSource: DataSource) => {
  const partnerRepo = dataSource.getRepository(DeliveryPartner);
  const routeRepo = dataSource.getRepository(StoreRoute);
  const seedLog = logger.child({ seed: 'delivery' });

  let manual = await partnerRepo.findOne({ where: { slug: MANUAL_PARTNER_SLUG } });
  if (!manual) {
    manual = await partnerRepo.save(
      partnerRepo.create({
        slug: MANUAL_PARTNER_SLUG,
        name: 'Manual upload',
        kind: DeliveryPartnerKind.MANUAL,
        ernVersion: '4.3',
        config: {},
        isSandbox: true,
        isActive: true,
      }),
    );
  }

  const stores = await dataSource.getRepository(Store).find({ where: { isActive: true } });
  const routed = new Set((await routeRepo.find({ select: ['storeId'] })).map((route) => route.storeId));
  const missing = stores.filter((store) => !routed.has(store.id));
  if (missing.length > 0) {
    await routeRepo.save(
      missing.map((store) =>
        routeRepo.create({ storeId: store.id, partnerId: manual.id, priority: 0, isActive: true }),
      ),
    );
  }
  seedLog.info({ routed: missing.length }, 'Delivery routes seed complete');
};
