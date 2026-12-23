import * as Joi from 'joi';
import { readEncryptionKey } from '../helpers/secret-box.helper';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const isLocal = (url: string | undefined): boolean => {
  try {
    return LOCAL_HOSTS.has(new URL(url ?? '').hostname);
  } catch {
    return false;
  }
};

const listOf = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

/** An origin exactly as browsers send it: scheme and host, no path and no final slash. */
const isOrigin = (value: string): boolean => {
  try {
    return new URL(value).origin === value && /^https?:/.test(value);
  } catch {
    return false;
  }
};

/** Checks `CORS_ORIGINS`: a comma-separated list of origins. */
export const corsOriginsSchema = Joi.string()
  .allow('')
  .custom((value: string, helpers) => {
    const wrong = listOf(value).find((origin) => !isOrigin(origin));
    return wrong ? helpers.message({ custom: `"CORS_ORIGINS" has "${wrong}"; write https://host, with no path` }) : value;
  });

/**
 * These settings must be stated once the site is not local, whatever `NODE_ENV`
 * says: a wrong proxy count gives every visitor one address, and the first ten
 * sign-ins in a minute would lock out the rest.
 */
export const requireHttpSettings = (env: Record<string, unknown>, helpers: Joi.CustomHelpers) => {
  if (env.NODE_ENV !== 'production' && isLocal(env.APP_URL as string)) return env;
  if (listOf(env.CORS_ORIGINS as string).length === 0) {
    return helpers.message({ custom: '"CORS_ORIGINS" is required: the addresses the site is served from' });
  }
  if (env.TRUST_PROXY_HOPS === undefined) {
    return helpers.message({ custom: '"TRUST_PROXY_HOPS" is required: how many proxies are in front of the API' });
  }
  if (!readEncryptionKey(env.MFA_ENCRYPTION_KEY as string)) {
    return helpers.message({ custom: '"MFA_ENCRYPTION_KEY" is required: 32 random bytes in base64, from `openssl rand -base64 32`' });
  }
  return env;
};

/** The sites whose pages may call the API. Locally, the one in `APP_URL`. */
export const corsOrigins = (env: NodeJS.ProcessEnv = process.env): string[] => {
  const listed = listOf(env.CORS_ORIGINS);
  if (listed.length > 0) return listed;
  return env.APP_URL ? [new URL(env.APP_URL).origin] : [];
};

/** Whether the site is a developer's own, served without HTTPS. */
export const isLocalSite = (env: NodeJS.ProcessEnv = process.env): boolean =>
  env.NODE_ENV !== 'production' && isLocal(env.APP_URL);

/** Proxies in front of the API. Only that many `X-Forwarded-For` entries are believed. */
export const trustedProxyHops = (env: NodeJS.ProcessEnv = process.env): number =>
  Number(env.TRUST_PROXY_HOPS) || 0;
