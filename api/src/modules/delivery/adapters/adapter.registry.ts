import { Injectable } from '@nestjs/common';
import { DeliveryPartnerKind } from '../../../constants/delivery.constants';
import { DeliveryPartner } from '../../../entities/delivery-partner.entity';
import { DeliveryAdapter, DeliveryBlockedError } from './delivery-adapter.interface';
import { ManualAdapter } from './manual.adapter';

/**
 * Resolves the adapter for a partner from its kind, and for REST partners its
 * slug. The SFTP and REST adapters arrive with the first signed partner.
 */
@Injectable()
export class AdapterRegistry {
  constructor(private readonly manual: ManualAdapter) {}

  resolve(partner: DeliveryPartner): DeliveryAdapter {
    if (partner.kind === DeliveryPartnerKind.MANUAL) return this.manual;
    throw new DeliveryBlockedError(
      `Lens cannot deliver to ${partner.name} yet`,
      'adapter',
      [`No adapter is installed for a ${partner.kind} partner ("${partner.slug}")`],
    );
  }

  supports(partner: DeliveryPartner): boolean {
    return partner.kind === DeliveryPartnerKind.MANUAL;
  }
}
