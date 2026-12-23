import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { Readable } from 'stream';

const CHUNK_BYTES = 20 * 1024 * 1024;
const LINK_SECONDS = 10 * 60;

/** Files no address opens without our key: delivery packages and identity papers. */
@Injectable()
export class PrivateFilesService {
  private readonly place = { resource_type: 'raw', type: 'authenticated' } as const;

  constructor(private readonly config: ConfigService) {}

  private connect() {
    cloudinary.config({
      cloud_name: this.config.getOrThrow<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: this.config.getOrThrow<string>('CLOUDINARY_API_KEY'),
      api_secret: this.config.getOrThrow<string>('CLOUDINARY_API_SECRET'),
    });
    return cloudinary;
  }

  /** Stores the file at `path` under `key`. */
  async save(key: string, path: string): Promise<void> {
    const { uploader } = this.connect();
    await new Promise<void>((resolve, reject) => {
      uploader.upload_large(path, { ...this.place, public_id: key, overwrite: true, chunk_size: CHUNK_BYTES }, (error, result) =>
        error || !result ? reject(new Error(error?.message ?? 'The file was not stored')) : resolve(),
      );
    });
  }

  /** The stored file, or null when it is no longer kept. */
  async open(key: string): Promise<{ stream: Readable; sizeBytes: number | null } | null> {
    const url = this.connect().utils.private_download_url(key, '', {
      ...this.place,
      expires_at: Math.floor(Date.now() / 1000) + LINK_SECONDS,
    });
    const response = await fetch(url, { headers: { 'accept-encoding': 'identity' } });
    if (response.status === 404) return null;
    if (!response.ok || !response.body) throw new Error(`Could not read the file (HTTP ${response.status})`);
    const size = Number(response.headers.get('content-length'));
    return { stream: Readable.fromWeb(response.body as never), sizeBytes: size > 0 ? size : null };
  }

  async remove(key: string): Promise<void> {
    await this.connect().uploader.destroy(key, { ...this.place, invalidate: true });
  }
}
