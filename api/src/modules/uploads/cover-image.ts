import { BadRequestException } from '@nestjs/common';
import { createHash } from 'crypto';
import sharp from 'sharp';
import { imageTypeOf } from './file-type';

export const MIN_COVER_PIXELS = 3000;
export const MAX_COVER_PIXELS = 6000;

export interface CoverFacts {
  width: number;
  height: number;
  bytes: number;
  checksumSha256: string;
  checksumMd5: string;
}

/** `code` lets the site show the message in the reader's language. */
const refuse = (code: string, message: string, details: object = {}) =>
  new BadRequestException({ message, code: `cover.${code}`, ...details });

/**
 * Reads the cover itself, before it is stored anywhere (MEDIA-1). The size is
 * checked from the header first, so a small file cannot unpack into an image
 * that fills the memory.
 */
export async function measureCover(file: Buffer): Promise<CoverFacts> {
  if (!imageTypeOf(file)) throw refuse('format', 'The cover must be a JPEG or PNG image.');

  const unreadable = () => refuse('unreadable', 'This image could not be read. It may be damaged; export it again.');
  const header = await sharp(file, { limitInputPixels: false }).metadata().catch(() => null);
  if (!header?.width || !header.height) throw unreadable();
  const { width, height } = header;
  const size = { width, height, min: MIN_COVER_PIXELS, max: MAX_COVER_PIXELS };

  if (width !== height) {
    throw refuse('square', `The cover must be square. This image is ${width} × ${height} pixels.`, size);
  }
  if (width < MIN_COVER_PIXELS) {
    throw refuse('size', `The cover must be at least ${MIN_COVER_PIXELS} × ${MIN_COVER_PIXELS} pixels. This image is ${width} × ${height}.`, size);
  }
  if (width > MAX_COVER_PIXELS) {
    throw refuse('tooBig', `The cover must be at most ${MAX_COVER_PIXELS} × ${MAX_COVER_PIXELS} pixels. This image is ${width} × ${height}.`, size);
  }
  if (!['srgb', 'rgb', 'rgb16'].includes(header.space ?? '')) {
    throw refuse('color', 'The cover must use RGB colours, not CMYK or greyscale.');
  }
  // Unpacks all of it, so a file that is cut short is found here and not at a store.
  await sharp(file, { limitInputPixels: MAX_COVER_PIXELS ** 2, failOn: 'error' })
    .resize(32)
    .toBuffer()
    .catch(() => {
      throw unreadable();
    });

  return {
    width,
    height,
    bytes: file.length,
    checksumSha256: createHash('sha256').update(new Uint8Array(file)).digest('hex'),
    checksumMd5: createHash('md5').update(new Uint8Array(file)).digest('hex'),
  };
}
