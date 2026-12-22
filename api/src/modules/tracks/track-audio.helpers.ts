import { AudioFileType } from '../../entities/audio-file.entity';

/** `01 - Night_bus (final).wav` becomes `Night bus (final)`. */
export function titleFromFilename(filename: string): string {
  const base = filename
    .replace(/^.*[\\/]/, '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    // A leading track number: `01 `, or a number with a separator (`3_`, `2. `, `4 - `).
    // A bare `24 Hours` keeps its number.
    .replace(/^\s*(?:\d{1,3}\s*[-.)_]\s*|0\d{1,2}\s+)(?=\S)/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return base || filename.trim();
}

/**
 * True when the URL is an asset of our own Cloudinary account. The server
 * downloads what it is given here, so nothing else may be registered.
 */
export function isOwnCloudinaryUrl(url: string, cloudName?: string): boolean {
  if (!cloudName) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'res.cloudinary.com' &&
      parsed.pathname.startsWith(`/${cloudName}/`)
    );
  } catch {
    return false;
  }
}

/** The stored file type for what the probe found inside the file. */
export function audioTypeFromContainer(
  container?: string,
  codec?: string,
): AudioFileType {
  const name = `${container ?? ''} ${codec ?? ''}`.toUpperCase();
  if (name.includes('FLAC')) return AudioFileType.FLAC;
  if (name.includes('WAVE') || name.includes('WAV') || name.includes('PCM')) {
    return AudioFileType.WAV;
  }
  if (name.includes('AAC') || name.includes('MP4') || name.includes('M4A')) {
    return AudioFileType.AAC;
  }
  // After AAC: an AAC codec is named `MPEG-4/AAC`.
  if (name.includes('MPEG') || name.includes('MP3')) return AudioFileType.MP3_320;
  if (name.includes('OGG') || name.includes('VORBIS') || name.includes('OPUS')) {
    return AudioFileType.OGG;
  }
  return AudioFileType.ORIGINAL;
}
