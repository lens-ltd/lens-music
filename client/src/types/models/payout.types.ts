export type PayoutStatus = 'REQUESTED' | 'APPROVED' | 'PAID' | 'DECLINED' | 'CANCELLED' | 'FAILED';
export const PAYOUT_STATUSES: PayoutStatus[] = ['REQUESTED', 'APPROVED', 'PAID', 'DECLINED', 'CANCELLED', 'FAILED'];

/** Amounts are whole minor units as text. */
export interface Payout {
  id: string;
  status: PayoutStatus;
  currency: string;
  amountMinor: string;
  paidCurrency: string;
  /** Known once it is approved, at the rate of that day. */
  paidMinor: string | null;
  rate: string | null;
  reference: string | null;
  reason: string | null;
  createdAt: string;
  closedAt: string | null;
}

export interface StaffPayout extends Payout {
  workspace: { id: string; name: string };
  /** Somebody else must decide about it. */
  isYours: boolean;
}

export type PayoutDecision =
  | { action: 'approve'; body: { code: string; rate?: string } }
  | { action: 'decline' | 'fail'; body: { reason: string } }
  | { action: 'paid'; body: { reference: string } };
