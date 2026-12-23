import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeliveryPartner } from '../../../entities/delivery-partner.entity';
import { DeliveryBlockedError } from './delivery-adapter.interface';
import { HostPolicy, parsePartnerHosts } from './partner-hosts';

/** Reads partner credentials and the allowed hosts from the environment. */
@Injectable()
export class PartnerSecrets {
  constructor(private readonly config: ConfigService) {}

  /** The credential a partner names, or undefined when it names none or it is not set. */
  find(partner: DeliveryPartner): string | undefined {
    // The prefix is checked here too: a row may have been written another way.
    if (!partner.secretRef?.startsWith('PARTNER_')) return undefined;
    return this.config.get<string>(partner.secretRef)?.trim() || undefined;
  }

  get(partner: DeliveryPartner): string {
    const secret = this.find(partner);
    if (!secret) {
      throw new DeliveryBlockedError(`Lens has no credential for ${partner.name}`, 'adapter', [
        partner.secretRef
          ? `The setting ${partner.secretRef} is empty`
          : 'The partner names no credential variable',
      ]);
    }
    return secret;
  }

  hostPolicy(): HostPolicy {
    return { hosts: parsePartnerHosts(this.config.get<string>('PARTNER_HOSTS')) };
  }
}
