import { envValidationOptions, envValidationSchema } from './env.validation';
import { corsOrigins } from './http.config';

const base = { NODE_ENV: 'development', DB_HOST: 'localhost', DB_USER: 'u', DB_NAME: 'n', JWT_SECRET: 'a-secret-that-is-long-enough-for-this' };
const problems = (env: object) =>
  envValidationSchema.validate({ ...base, ...env }, envValidationOptions).error?.message ?? '';

describe('HTTP settings', () => {
  it('needs none of them for a local site', () => {
    expect(problems({ APP_URL: 'http://localhost:5173' })).toBe('');
    expect(corsOrigins({ APP_URL: 'http://localhost:5173/' })).toEqual(['http://localhost:5173']);
  });

  it('needs them all once the site is public, even when NODE_ENV says otherwise', () => {
    const site = { APP_URL: 'https://site.example' };
    expect(problems(site)).toContain('CORS_ORIGINS');
    expect(problems({ ...site, CORS_ORIGINS: 'https://site.example' })).toContain('TRUST_PROXY_HOPS');
    expect(problems({ ...site, CORS_ORIGINS: 'https://site.example', TRUST_PROXY_HOPS: '0' })).toContain('MFA_ENCRYPTION_KEY');
    const key = Buffer.alloc(32).toString('base64');
    expect(
      problems({ ...site, CORS_ORIGINS: 'https://site.example', TRUST_PROXY_HOPS: '0', MFA_ENCRYPTION_KEY: key }),
    ).toBe('');
  });

  it.each(['*', 'site.example', 'https://site.example/', 'https://site.example/app'])('refuses %s as an origin', (value) => {
    expect(problems({ APP_URL: 'http://localhost:5173', CORS_ORIGINS: value })).toContain('with no path');
  });

  it('reads a list', () => {
    expect(corsOrigins({ CORS_ORIGINS: 'https://a.example, https://b.example' })).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
  });
});
