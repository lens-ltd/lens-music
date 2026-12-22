import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests drive a client and an API that are already running
 * against a local database: they create real records and upload two small
 * files to the configured storage account. Never point them at production.
 *
 *   E2E_BASE_URL=http://localhost:5173 E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  outputDir: '.screenshots/e2e-results',
});
