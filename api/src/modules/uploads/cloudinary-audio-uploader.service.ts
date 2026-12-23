import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { AudioLocation, parseAudioUrl, storedAudioUrl } from './audio-location';
import { audioTypeOf, readHead } from './file-type';

export interface UploadAudioInput {
  file: Express.Multer.File;
  folder?: string;
}

export interface UploadedAudioResult {
  /** The address to keep, without its signature. */
  location: string;
  publicId: string;
  originalName: string;
  bytes: number;
  format?: string;
  durationMs?: number;
  resourceType: string;
}

export interface UploadSignatureResult {
  signature: string;
  cloudName: string;
  apiKey: string;
  /** Every signed field. The browser sends them all, exactly as given. */
  params: { public_id: string } & Record<string, string>;
}

@Injectable()
export class CloudinaryAudioUploaderService {
  private readonly logger = new Logger(CloudinaryAudioUploaderService.name);
  private readonly cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  private readonly apiKey = process.env.CLOUDINARY_API_KEY;
  private readonly apiSecret = process.env.CLOUDINARY_API_SECRET;

  /**
   * Removes an asset from Cloudinary. Swallows errors so callers can continue
   * (e.g. after a successful replacement upload).
   */
  async destroyAudio(publicId: string): Promise<void> {
    const trimmed = publicId?.trim();
    if (!trimmed) {
      return;
    }

    try {
      await this.removeAudio(trimmed);
    } catch (error) {
      this.logger.warn(
        `Cloudinary destroy failed for public_id=${trimmed}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Removes an asset, or throws so a queued job can try again. */
  async removeAudio(publicId: string): Promise<void> {
    this.validateConfiguration();
    cloudinary.config({
      cloud_name: this.cloudName,
      api_key: this.apiKey,
      api_secret: this.apiSecret,
    });
    // Files from before private storage are still public until they are moved.
    for (const type of ['authenticated', 'upload'] as const) {
      await cloudinary.uploader.destroy(publicId, { resource_type: 'video', type, invalidate: true });
    }
  }

  /**
   * Moves a public file into private storage, and clears the copies its old
   * address left in caches. Safe to repeat: a file already moved is found there.
   */
  async makePrivate(publicId: string): Promise<AudioLocation> {
    this.validateConfiguration();
    cloudinary.config({
      cloud_name: this.cloudName,
      api_key: this.apiKey,
      api_secret: this.apiSecret,
    });
    const moved = await cloudinary.uploader
      .rename(publicId, publicId, {
        resource_type: 'video',
        type: 'upload',
        to_type: 'authenticated',
        invalidate: true,
      })
      .catch((error: { http_code?: number }) => {
        if (error?.http_code !== 404) throw error;
        return cloudinary.api.resource(publicId, { resource_type: 'video', type: 'authenticated' });
      });
    const location = parseAudioUrl(moved.secure_url, this.cloudName);
    if (location?.type !== 'authenticated' || location.publicId !== publicId) {
      throw new Error('Storage did not confirm the move');
    }
    return location;
  }

  /**
   * Lets a browser upload one WAV or FLAC file to exactly this place, once:
   * storage refuses other formats and never replaces what is there. The
   * signature is good for an hour.
   */
  signUpload(publicId: string): UploadSignatureResult {
    this.validateConfiguration();
    const params = {
      allowed_formats: 'wav,flac',
      overwrite: 'false',
      public_id: publicId,
      timestamp: String(Math.round(Date.now() / 1000)),
      type: 'authenticated',
    };
    return {
      signature: cloudinary.utils.api_sign_request(params, this.apiSecret!),
      cloudName: this.cloudName!,
      apiKey: this.apiKey!,
      params,
    };
  }

  /** Stores a file the API received itself. `file.path` is the temporary copy. */
  async uploadAudio({ file, folder }: UploadAudioInput): Promise<UploadedAudioResult> {
    this.validateConfiguration();
    await this.validateFile(file);

    cloudinary.config({
      cloud_name: this.cloudName,
      api_key: this.apiKey,
      api_secret: this.apiSecret,
    });

    try {
      const result = await cloudinary.uploader.upload(file.path, {
        folder,
        resource_type: 'video',
        type: 'authenticated',
      });

      const location = parseAudioUrl(result.secure_url, this.cloudName);
      if (!location) throw new Error('Storage gave no address for the file');

      return {
        location: storedAudioUrl(location, this.cloudName!),
        publicId: result.public_id,
        originalName: file.originalname,
        bytes: result.bytes,
        format: result.format,
        durationMs: result.duration ? Math.round(result.duration * 1000) : undefined,
        resourceType: result.resource_type,
      };
    } catch (error) {
      throw new InternalServerErrorException('Failed to upload audio file');
    }
  }

  private validateConfiguration() {
    if (!this.cloudName || !this.apiKey || !this.apiSecret) {
      throw new InternalServerErrorException('Cloudinary is not configured');
    }
  }

  private async validateFile(file: Express.Multer.File | undefined): Promise<void> {
    if (!file) {
      throw new BadRequestException('Audio file is required');
    }
    if (!audioTypeOf(await readHead(file.path))) {
      throw new BadRequestException('Only WAV and FLAC files are allowed');
    }
  }
}
