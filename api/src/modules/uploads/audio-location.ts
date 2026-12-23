import { v2 as cloudinary } from 'cloudinary';

export type StorageType = 'upload' | 'authenticated';

export interface AudioLocation {
  /** `upload` opens for anyone with the address; `authenticated` needs our signature. */
  type: StorageType;
  version?: string;
  publicId: string;
  format: string;
}

const PATH = /^\/([^/]+)\/video\/(upload|authenticated)\/(?:s--[\w-]+--\/)?(?:v(\d+)\/)?(.+)\.([a-z0-9]{2,5})$/i;

/** Reads the address of an audio file in our own storage, or null when it is not one. */
export function parseAudioUrl(url: string, cloudName?: string): AudioLocation | null {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    const match = PATH.exec(decodeURIComponent(pathname));
    if (protocol !== 'https:' || hostname !== 'res.cloudinary.com' || !cloudName || match?.[1] !== cloudName) return null;
    return { type: match[2] as StorageType, version: match[3], publicId: match[4], format: match[5] };
  } catch {
    return null;
  }
}

/**
 * The address kept with an audio file. A private one is kept without its
 * signature, so the database alone opens nothing.
 */
export function storedAudioUrl(location: AudioLocation, cloudName: string): string {
  const { type, version, publicId, format } = location;
  const path = [version && `v${version}`, publicId.split('/').map(encodeURIComponent).join('/')].filter(Boolean).join('/');
  return `https://res.cloudinary.com/${cloudName}/video/${type}/${path}.${format}`;
}

/**
 * The address the server itself reads a file from. The signature in it does
 * not expire, so it must never be sent to a browser or written to a log.
 */
export function audioReadUrl(storagePath: string): string {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const location = parseAudioUrl(storagePath, cloudName);
  if (location?.type !== 'authenticated') return storagePath;
  return cloudinary.url(location.publicId, {
    cloud_name: cloudName,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    resource_type: 'video',
    type: 'authenticated',
    sign_url: true,
    secure: true,
    version: location.version,
    force_version: false,
    format: location.format,
    urlAnalytics: false,
  });
}
