import { SetMetadata } from '@nestjs/common';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * How often one caller may do something (SEC-1). `by` says who a caller is: an
 * IP address, a signed-in user (their IP when signed out), or the email
 * address the request is about.
 */
export const RATE_LIMITS = {
  /** Every request counts here, whatever else limits it. */
  all: { limit: 300, windowMs: MINUTE, by: 'user' },
  signIn: { limit: 10, windowMs: MINUTE, by: 'ip' },
  /** A password or code asked of someone already signed in. */
  ownCredentials: { limit: 10, windowMs: MINUTE, by: 'user' },
  signUp: { limit: 5, windowMs: HOUR, by: 'ip' },
  emailLink: { limit: 5, windowMs: HOUR, by: 'ip' },
  emailLinkPerAddress: { limit: 3, windowMs: HOUR, by: 'email' },
  tokenCheck: { limit: 20, windowMs: MINUTE, by: 'ip' },
  /** Each one sends emails to addresses the caller typed. */
  splitRequest: { limit: 20, windowMs: HOUR, by: 'user' },
  upload: { limit: 60, windowMs: HOUR, by: 'user' },
} as const satisfies Record<string, { limit: number; windowMs: number; by: 'ip' | 'user' | 'email' }>;

export type RateLimitName = keyof typeof RATE_LIMITS;

export const RATE_LIMIT_KEY = 'rateLimit';

/** Counts the endpoint against these limits too. Endpoints that share a name share its count. */
export const RateLimit = (...names: RateLimitName[]) => SetMetadata(RATE_LIMIT_KEY, names);
