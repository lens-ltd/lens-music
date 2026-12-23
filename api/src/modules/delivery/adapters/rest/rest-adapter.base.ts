import { Delivery } from '../../../../entities/delivery.entity';
import { DeliveryPartner } from '../../../../entities/delivery-partner.entity';
import {
  DeliveryAdapter,
  DeliveryBlockedError,
  DeliveryContext,
  DeliveryIssue,
  DeliveryReceipt,
  StatusUpdate,
} from '../delivery-adapter.interface';
import { PartnerSecrets } from '../partner-secrets';
import {
  PartnerHostError,
  PartnerHttpClient,
  PartnerHttpError,
  PartnerHttpOptions,
} from './partner-http.client';

/** The adapters of the partners reached over an API, one per slug. None yet. */
export const REST_ADAPTERS = Symbol('REST_ADAPTERS');

/**
 * What every partner API has in common. A partner's own adapter adds its
 * calls and its mapping, written from that partner's documentation.
 */
export abstract class RestAdapterBase implements DeliveryAdapter {
  readonly kind = 'REST' as const;
  /** The slug of the partner this adapter is for. */
  abstract readonly slug: string;

  constructor(protected readonly secrets: PartnerSecrets) {}

  abstract deliver(ctx: DeliveryContext): Promise<DeliveryReceipt>;
  abstract update(ctx: DeliveryContext): Promise<DeliveryReceipt>;
  abstract takedown(ctx: DeliveryContext): Promise<DeliveryReceipt>;
  abstract pollStatus(delivery: Delivery): Promise<StatusUpdate[]>;

  /** The setup, before the release: an address that is allowed and a credential. */
  async validate({ partner }: DeliveryContext): Promise<DeliveryIssue[]> {
    try {
      this.client(partner);
      return [];
    } catch (error) {
      if (error instanceof DeliveryBlockedError) {
        const message = [error.message, ...error.details].join(': ');
        return [{ code: 'partner.setup', message }];
      }
      throw error;
    }
  }

  protected client(
    partner: DeliveryPartner,
    options: Partial<PartnerHttpOptions> = {},
  ): PartnerHttpClient {
    const token = this.secrets.get(partner);
    try {
      return new PartnerHttpClient({
        partner: partner.slug,
        baseUrl: partner.config?.baseUrl ?? '',
        policy: this.secrets.hostPolicy(),
        token,
        ...options,
      });
    } catch (error) {
      throw this.asDeliveryError(error, partner);
    }
  }

  /** One key per step of one attempt: a repeat inside the attempt is recognised, a new attempt is new. */
  protected idempotencyKey({ delivery }: DeliveryContext, step: string): string {
    return `lens-${delivery.id}-${delivery.attempt}-${step}`;
  }

  /** A refusal waits for a person; anything else goes back to the queue. */
  protected asDeliveryError(error: unknown, partner: DeliveryPartner): unknown {
    if (error instanceof PartnerHostError) {
      return new DeliveryBlockedError(`Lens cannot reach ${partner.name}`, 'adapter', [error.message]);
    }
    if (error instanceof PartnerHttpError && error.isPermanent) {
      return new DeliveryBlockedError(
        `${partner.name} refused the request`,
        'partner',
        this.explain(error),
      );
    }
    return error;
  }

  /** A partner's mapper turns its own error format into lines an admin can act on. */
  protected explain(error: PartnerHttpError): string[] {
    return [error.message];
  }
}
