import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { DataSource } from 'typeorm';
import logger from '../utils/logger';
import { migratesOnBoot, requireMigrated, resolveDbSsl, warnAboutUnverifiedDb } from './database.helper';

const PEM = '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----';
const live = { DB_HOST: 'db.example.com', NODE_ENV: 'production' };

describe('resolveDbSsl', () => {
  it('disables SSL for local hosts by default', () => {
    expect(resolveDbSsl({ DB_HOST: 'localhost' })).toBe(false);
  });

  it('enables SSL for remote hosts by default', () => {
    expect(resolveDbSsl({ DB_HOST: 'db.example.com' })).toEqual({ rejectUnauthorized: false });
  });

  it('lets DB_SSL override the host rule', () => {
    expect(resolveDbSsl({ DB_HOST: '172.17.0.2', DB_SSL: 'false' })).toBe(false);
    expect(resolveDbSsl({ DB_HOST: 'localhost', DB_SSL: 'TRUE' })).toEqual({ rejectUnauthorized: false });
  });

  it('checks the server in production, unless told not to', () => {
    expect(resolveDbSsl(live)).toEqual({ rejectUnauthorized: true });
    expect(resolveDbSsl({ ...live, DB_SSL_ALLOW_UNVERIFIED: 'true' })).toEqual({ rejectUnauthorized: false });
  });

  it('checks against the certificate it is given, as text or as a file', () => {
    const checked = { rejectUnauthorized: true, ca: PEM };
    expect(resolveDbSsl({ ...live, DB_SSL_CA: PEM.replace(/\n/g, '\\n'), DB_SSL_ALLOW_UNVERIFIED: 'true' })).toEqual(checked);
    const file = join(mkdtempSync(join(tmpdir(), 'lens-ca-')), 'ca.pem');
    writeFileSync(file, PEM);
    expect(resolveDbSsl({ DB_HOST: 'db.example.com', DB_SSL_CA: file })).toEqual(checked);
  });

  it('warns only when production does not check', () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    warnAboutUnverifiedDb(live);
    warnAboutUnverifiedDb({ ...live, DB_HOST: 'localhost', DB_SSL_ALLOW_UNVERIFIED: 'true' });
    expect(warn).not.toHaveBeenCalled();
    warnAboutUnverifiedDb({ ...live, DB_SSL_ALLOW_UNVERIFIED: 'true' });
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('migrations at boot', () => {
  const database = (pending: boolean) => ({ query: async () => [{ exists: true }], showMigrations: async () => pending }) as unknown as DataSource;
  afterEach(() => {
    delete process.env.DB_MIGRATE_ON_BOOT;
  });

  it('run unless switched off, and then the tables must be up to date', async () => {
    expect(migratesOnBoot({})).toBe(true);
    await expect(requireMigrated(database(true))).resolves.toBeUndefined();
    process.env.DB_MIGRATE_ON_BOOT = 'false';
    await expect(requireMigrated(database(true))).rejects.toThrow('migration:run');
    await expect(requireMigrated(database(false))).resolves.toBeUndefined();
  });
});
