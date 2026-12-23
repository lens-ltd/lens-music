import { open } from 'fs/promises';

const ascii = (bytes: Buffer, start: number, end: number) => bytes.toString('latin1', start, end);

/** What the first bytes of a file say it is. A name or a declared type proves nothing. */
export const audioTypeOf = (head: Buffer): 'wav' | 'flac' | null => {
  // RF64 and BW64 are WAV files that may be larger than 4 GB.
  if (['RIFF', 'RF64', 'BW64'].includes(ascii(head, 0, 4)) && ascii(head, 8, 12) === 'WAVE') return 'wav';
  if (ascii(head, 0, 4) === 'fLaC') return 'flac';
  return null;
};

export const imageTypeOf = (head: Buffer): 'jpeg' | 'png' | null => {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
  if (head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  return null;
};

/** Documents taken as evidence, and how they are named and served. */
export const DOCUMENT_TYPES = {
  pdf: { type: 'application/pdf', extension: 'pdf' },
  jpeg: { type: 'image/jpeg', extension: 'jpg' },
  png: { type: 'image/png', extension: 'png' },
} as const;

export const documentTypeOf = (head: Buffer): keyof typeof DOCUMENT_TYPES | null =>
  ascii(head, 0, 5) === '%PDF-' ? 'pdf' : imageTypeOf(head);

export const readHead = async (path: string, length = 16): Promise<Buffer> => {
  const file = await open(path, 'r');
  try {
    const { bytesRead, buffer } = await file.read(Buffer.alloc(length), 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
};
