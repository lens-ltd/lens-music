import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { audioTypeOf, readHead } from './file-type';

export interface UploadAudioInput {
  file: Express.Multer.File;
  folder?: string;
}

export interface UploadedAudioResult {
  secureUrl: string;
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
    await cloudinary.uploader.destroy(publicId, { resource_type: 'video' });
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
      });

      return {
        secureUrl: result.secure_url,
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
