import { Inject, Injectable } from '@nestjs/common';
import { DeliveryPartnerKind } from '../../../constants/delivery.constants';
import { DeliveryPartner } from '../../../entities/delivery-partner.entity';
import { INBOUND_PARSERS, InboundParser } from '../inbound/inbound-parser';
import { DeliveryAdapter, DeliveryBlockedError } from './delivery-adapter.interface';
import { ManualAdapter } from './manual.adapter';
import { DdexSftpAdapter } from './sftp/ddex-sftp.adapter';
import { REST_ADAPTERS, RestAdapterBase } from './rest/rest-adapter.base';

/** Resolves the adapter for a partner from its kind, and for REST partners its slug. */
@Injectable()
export class AdapterRegistry {
  constructor(
    private readonly manual: ManualAdapter,
    private readonly sftp: DdexSftpAdapter,
    @Inject(INBOUND_PARSERS) private readonly parsers: readonly InboundParser[],
    @Inject(REST_ADAPTERS) private readonly rest: readonly RestAdapterBase[],
  ) {}

  private find(partner: DeliveryPartner): DeliveryAdapter | undefined {
    if (partner.kind === DeliveryPartnerKind.MANUAL) return this.manual;
    if (partner.kind === DeliveryPartnerKind.DDEX_SFTP) return this.sftp;
    if (partner.kind === DeliveryPartnerKind.REST) {
      return this.rest.find((adapter) => adapter.slug === partner.slug);
    }
  }

  resolve(partner: DeliveryPartner): DeliveryAdapter {
    const adapter = this.find(partner);
    if (adapter) return adapter;
    throw new DeliveryBlockedError(
      `Lens cannot deliver to ${partner.name} yet`,
      'adapter',
      [`No adapter is installed for a ${partner.kind} partner ("${partner.slug}")`],
    );
  }

  /** What reads the files a partner sends back, if anything does yet. */
  inboundParser(partner: DeliveryPartner): InboundParser | undefined {
    return this.parsers.find((parser) => parser.partner === partner.slug);
  }

  supports(partner: DeliveryPartner): boolean {
    return Boolean(this.find(partner));
  }
}
