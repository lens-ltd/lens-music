import { Injectable } from '@nestjs/common';
import { UUID } from '../../types/common.types';

export type ProviderStatus = 'PENDING' | 'PAID' | 'FAILED';

export interface PayoutOrder {
  /** The same id twice must never pay twice. */
  payoutId: UUID;
  recipient: string;
  currency: string;
  amountMinor: string;
}

/** Whoever moves the money: a bank, mobile money, or a person (MONEY-7). */
export interface PayoutProvider {
  readonly name: string;
  /** The provider's id for whoever is paid. */
  createRecipient(workspaceId: UUID): Promise<string>;
  payout(order: PayoutOrder): Promise<{ status: ProviderStatus; reference: string | null }>;
  getStatus(payoutId: UUID): Promise<ProviderStatus>;
}

export const PAYOUT_PROVIDER = Symbol('PAYOUT_PROVIDER');

/** Someone in finance sends the money outside Lens Music and types the bank's reference. */
@Injectable()
export class ManualPayoutProvider implements PayoutProvider {
  readonly name = 'manual';

  async createRecipient(workspaceId: UUID): Promise<string> {
    return workspaceId;
  }

  async payout(_order: PayoutOrder) {
    return { status: 'PENDING' as const, reference: null };
  }

  async getStatus(_payoutId: UUID) {
    return 'PENDING' as const;
  }
}
