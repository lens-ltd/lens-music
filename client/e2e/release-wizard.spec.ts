import { expect, Page, test } from '@playwright/test';
import { deflateSync } from 'node:zlib';

const { E2E_EMAIL, E2E_PASSWORD } = process.env;

/** Two seconds of a sine wave as a 44.1 kHz, 16-bit stereo WAV. */
const wav = (frequency: number): Buffer => {
  const rate = 44100;
  const frames = rate * 2;
  const data = Buffer.alloc(frames * 4);
  for (let index = 0; index < frames; index += 1) {
    const sample = Math.round(8000 * Math.sin((2 * Math.PI * frequency * index) / rate));
    data.writeInt16LE(sample, index * 4);
    data.writeInt16LE(sample, index * 4 + 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
};

/** A flat-colour square PNG of the smallest size a cover may be. */
const png = (size: number): Buffer => {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buffer: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, body: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    const typed = Buffer.concat([Buffer.from(type), body]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(typed));
    return Buffer.concat([length, typed, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, 0x3c)]);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

const signIn = async (page: Page) => {
  await page.goto('/auth/login');
  await page.locator('input[name="email"]').fill(E2E_EMAIL!);
  await page.locator('input[name="password"]').fill(E2E_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('**/dashboard');
};

/** Picks the first option of a searchable select. */
const chooseFirst = async (page: Page, name: string) => {
  await page.getByRole('combobox', { name }).click();
  await page.getByRole('option').first().click();
};

test.describe('release wizard', () => {
  test.skip(!E2E_EMAIL || !E2E_PASSWORD, 'Set E2E_EMAIL and E2E_PASSWORD to run.');

  test('a single with two files reaches review without opening Setup', async ({ page }) => {
    const title = `Night bus ${Date.now()}`;
    await signIn(page);

    // Create release opens the Music step directly: no form first.
    await page.goto('/releases');
    await page.getByRole('button', { name: 'Create release' }).click();
    await page.waitForURL('**/wizard**');
    await expect(page.getByRole('button', { name: /Drop audio files here/ })).toBeVisible();

    // 1. Music: two files and a cover.
    await page.locator('[data-field="tracks"] input[type="file"]').setInputFiles([
      { name: '01 - Night_bus.wav', mimeType: 'audio/wav', buffer: wav(440) },
      { name: '02 - Last stop.wav', mimeType: 'audio/wav', buffer: wav(660) },
    ]);
    await page.locator('[data-field="coverArt"] input[type="file"]').setInputFiles({
      name: 'cover.png',
      mimeType: 'image/png',
      buffer: png(3000),
    });
    // One track per file, titled from the file name, in drop order.
    const rows = page.locator('[data-field^="tracks."][data-field$=".audio"]');
    await expect(rows).toHaveCount(2, { timeout: 60_000 });
    await expect(rows.nth(0)).toContainText('Night bus');
    await expect(rows.nth(1)).toContainText('Last stop');
    // The server has read both files.
    await expect(rows.filter({ hasText: '44.1 kHz · 16-bit' })).toHaveCount(2, { timeout: 60_000 });
    await expect(page.getByText('3000 × 3000 pixels')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Continue' }).click();

    // 2. Details: the typed values and choices only the artist can give.
    await page.getByLabel('Title', { exact: true }).fill(title);
    const artist = page.locator('[data-field="mainArtist"]');
    if ((await artist.getByRole('listitem').count()) === 0) {
      await chooseFirst(page, 'Main artist');
    }
    await chooseFirst(page, 'Genre');
    await chooseFirst(page, 'Language');
    await expect(page.getByRole('radio', { name: /As soon as possible/ })).toBeChecked();
    await page.getByRole('button', { name: 'Main artist wrote every track' }).click();
    await expect(page.getByRole('button', { name: 'Written by the main artist' })).toHaveCount(0);
    await expect(page.getByText(/^Saved /).first()).toBeVisible();

    // Reloading mid-flow loses nothing.
    await page.reload();
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue(title);
    await page.getByRole('button', { name: 'Continue' }).click();

    // 3. Review: nothing is missing, and submitting needs the rights tick.
    await expect(page.getByText(/Fix these before you submit/)).toHaveCount(0);
    const submit = page.getByRole('button', { name: 'Submit for review' });
    await expect(submit).toBeDisabled();
    await page.getByRole('checkbox', { name: /I own or control the rights/ }).check();
    await submit.click();

    await page.waitForURL('**/submitted');
    await expect(page.getByRole('heading', { name: new RegExp(title) })).toBeVisible();

    // The submitted release is in review, worldwide, on every store.
    const id = page.url().match(/releases\/([0-9a-f-]{36})/)![1];
    // The access token is only in the page's memory, so it is read off a request.
    const [asked] = await Promise.all([page.waitForRequest('**/auth/me'), page.reload()]);
    const authorization = asked.headers().authorization;
    const response = await page.request.get(
      `${process.env.E2E_API_URL ?? 'http://localhost:8080/api'}/releases/${id}`,
      { headers: { authorization } },
    );
    const release = (await response.json()).data;
    expect(release.status).toBe('REVIEW');
    expect(release.territoryMode).toBe('WORLDWIDE');
    expect(release.territories).toEqual([]);
    expect(release.autoAddNewStores).toBe(true);
    expect(release.releaseStores.length).toBeGreaterThan(0);
    expect(release.rightsConfirmedAt).toBeTruthy();

    // And the wizard is closed to it.
    await page.goto(`/releases/${id}/wizard`);
    await page.waitForURL(`**/releases/${id}`);
  });
});
