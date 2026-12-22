// Captures pages at the two widths every UI task is checked at (375 and 1440).
//
//   BASE_URL=http://localhost:5173 EMAIL=... PASSWORD=... \
//     node scripts/screenshots.mjs <label> /dashboard /releases ...
//
// Output goes to client/.screenshots/<label>/, which is git-ignored. Run it
// against a local API and database, never against production.
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [label = 'run', ...routes] = process.argv.slice(2);
const { BASE_URL = 'http://localhost:5173', EMAIL, PASSWORD } = process.env;
const WIDTHS = [375, 1440];
const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.screenshots', label);

const slug = (route) => route.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-') || 'home';

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
const failures = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  page.on('pageerror', (error) => failures.push(`${width}px: ${error.message}`));

  if (EMAIL && PASSWORD) {
    await page.goto(`${BASE_URL}/auth/login`);
    await page.locator('input[name="email"]').fill(EMAIL);
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('**/dashboard');
  }

  for (const route of routes) {
    await page.goto(`${BASE_URL}${route}`);
    await page.waitForLoadState('networkidle');
    const file = path.join(outDir, `${slug(route)}-${width}.png`);
    await page.screenshot({ path: file, fullPage: true });
    const notFound = await page.getByText('404').count();
    console.log(`${width}px ${route} -> ${page.url().replace(BASE_URL, '')}${notFound ? '  (404 text on page)' : ''}`);
  }
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`Page errors:\n${failures.join('\n')}`);
  process.exit(1);
}
