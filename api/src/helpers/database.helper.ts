import { readFileSync } from 'fs';
import type { DataSource } from 'typeorm';
import logger from '../utils/logger';

const LOCAL_DB_HOSTS = ['localhost', '127.0.0.1', '/var/run/postgresql'];

export type DbSsl = false | { rejectUnauthorized: boolean; ca?: string };

/** `DB_SSL_CA` is the certificate itself (line breaks may be written `\n`) or the path of its file. */
const readCertificate = (value: string): string =>
  value.startsWith('-----BEGIN') ? value.replace(/\\n/g, '\n') : readFileSync(value, 'utf8');

/**
 * The `ssl` option for every database connection. `DB_SSL=true|false` wins; when
 * unset, local hosts connect without SSL and anything else uses it.
 *
 * With `DB_SSL_CA` the server has to prove itself with that certificate. Without
 * it, production checks against the public authorities, so a server with its own
 * certificate is refused, unless `DB_SSL_ALLOW_UNVERIFIED=true` accepts any.
 */
export const resolveDbSsl = (env: NodeJS.ProcessEnv = process.env): DbSsl => {
  const flag = env.DB_SSL?.trim().toLowerCase();
  const useSsl =
    flag === 'true' ? true : flag === 'false' ? false : !LOCAL_DB_HOSTS.includes(env.DB_HOST || '');
  if (!useSsl) return false;

  const certificate = env.DB_SSL_CA?.trim();
  if (certificate) return { rejectUnauthorized: true, ca: readCertificate(certificate) };
  if (env.NODE_ENV !== 'production') return { rejectUnauthorized: false };
  return { rejectUnauthorized: env.DB_SSL_ALLOW_UNVERIFIED !== 'true' };
};

/** Says so at boot when production would accept any server as its database. */
export const warnAboutUnverifiedDb = (env: NodeJS.ProcessEnv = process.env): void => {
  const ssl = resolveDbSsl(env);
  if (env.NODE_ENV === 'production' && ssl && !ssl.rejectUnauthorized) {
    logger.warn('The database certificate is not checked. Set DB_SSL_CA and remove DB_SSL_ALLOW_UNVERIFIED.');
  }
};

/** Off once a deploy step runs `npm run migration:run` as the login that owns the tables. */
export const migratesOnBoot = (env: NodeJS.ProcessEnv = process.env): boolean => env.DB_MIGRATE_ON_BOOT !== 'false';

/** Stops an API whose tables are older than its code: the deploy step was missed. */
export const requireMigrated = async (dataSource: DataSource): Promise<void> => {
  if (migratesOnBoot()) return;
  // Looked up first: `showMigrations` would try to create the table.
  const [{ exists }] = await dataSource.query(`SELECT to_regclass('public.migrations') IS NOT NULL AS "exists"`);
  if (!exists || (await dataSource.showMigrations())) {
    throw new Error('The database is missing migrations. Run `npm run migration:run` before starting the API.');
  }
};
