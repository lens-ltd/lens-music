/** Amounts are whole minor units as text, e.g. cents or francs. */
export interface Earnings {
  payoutCurrency: string | null;
  balances: Array<{ currency: string; amountMinor: string }>;
}

/** One change of the balance. */
export interface EarningsEntry {
  id: string;
  createdAt: string;
  kind: 'SALES' | 'REVERSAL' | 'CONVERSION' | 'PAYOUT';
  currency: string;
  amountMinor: string;
  releaseId: string | null;
  releaseTitle: string | null;
  /** False for a share of someone else’s release, which cannot be opened. */
  isOwn: boolean | null;
  periodStart: string | null;
  periodEnd: string | null;
  fromCurrency: string | null;
  toCurrency: string | null;
  rate: string | null;
}

export const PAYOUT_CURRENCIES = ['RWF', 'USD', 'EUR', 'GBP', 'KES', 'UGX', 'TZS'];
