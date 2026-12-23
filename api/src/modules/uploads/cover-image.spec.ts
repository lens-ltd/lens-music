import sharp from 'sharp';
import { measureCover } from './cover-image';

const image = (width: number, height = width) =>
  sharp({ create: { width, height, channels: 3, background: '#336699' } });
const problem = async (file: Buffer) =>
  measureCover(file).then(
    () => 'accepted',
    (error) => (error.getResponse() as { code: string }).code,
  );

describe('measureCover', () => {
  it('accepts JPEG and PNG from 3000 to 6000 pixels, and measures them', async () => {
    const jpeg = await image(3000).jpeg().toBuffer();
    expect(await measureCover(jpeg)).toMatchObject({ width: 3000, height: 3000, bytes: jpeg.length });
    expect(await problem(await image(6000).png().toBuffer())).toBe('accepted');
  }, 20_000);

  it('says what is wrong', async () => {
    expect(await problem(await image(3000).webp().toBuffer())).toBe('cover.format');
    expect(await problem(await image(3000, 2800).jpeg().toBuffer())).toBe('cover.square');
    expect(await problem(await image(1400).jpeg().toBuffer())).toBe('cover.size');
    expect(await problem(await image(7000).png().toBuffer())).toBe('cover.tooBig');
    expect(await problem(await image(3000).toColourspace('cmyk').jpeg().toBuffer())).toBe('cover.color');
    expect(await problem(await image(3000).toColourspace('b-w').png().toBuffer())).toBe('cover.color');
  }, 20_000);

  it('refuses a file that is cut short', async () => {
    const noisy = await sharp({ create: { width: 3000, height: 3000, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 128, sigma: 30 } } })
      .jpeg()
      .toBuffer();
    expect(await problem(noisy.subarray(0, noisy.length / 2))).toBe('cover.unreadable');
    expect(await problem(noisy.subarray(0, 12))).toBe('cover.unreadable');
  }, 20_000);
});
