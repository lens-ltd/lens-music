export interface AccountDeletion {
  /** When the account goes; null while nobody asked. */
  dueAt: string | null;
  waitDays: number;
  blockers: Array<{ kind: 'LAST_ADMIN' | 'ONLY_OWNER' | 'OPEN_PAYOUT'; workspace?: string }>;
  balances: Array<{ currency: string; amountMinor: string }>;
  liveReleases: number;
}
