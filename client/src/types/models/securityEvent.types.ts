export const SECURITY_EVENT_KINDS = [
  'FAILED_SIGN_IN',
  'LOCKOUT',
  'SESSION_REUSED',
  'PERMISSION_REFUSED',
  'RATE_LIMITED',
  'MFA_CHANGED',
  'ROLE_CHANGED',
  'MASTER_OPENED',
] as const;

export type SecurityEventKind = (typeof SECURITY_EVENT_KINDS)[number];

export interface SecurityEvent {
  id: string;
  createdAt: string;
  kind: SecurityEventKind;
  ip: string | null;
  details: Record<string, unknown> | null;
  /** Who did it, and the account it was done to. Null when unknown or deleted. */
  actor: { id: string; name: string } | null;
  subject: { id: string; name: string } | null;
}
