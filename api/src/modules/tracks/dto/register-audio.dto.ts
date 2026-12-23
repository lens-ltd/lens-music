import { IsInt, IsNotEmpty, IsOptional, IsString, IsUrl, Max, Min } from 'class-validator';
import { MAX_MASTER_BYTES } from '../../uploads/upload-limits';

export class RegisterAudioDto {
  @IsUrl()
  @IsNotEmpty()
  secureUrl!: string;

  @IsString()
  @IsNotEmpty()
  publicId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_MASTER_BYTES, { message: 'The audio file is larger than 2 GB' })
  bytes!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationMs?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  sampleRate?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  bitDepth?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  channels?: number;

  @IsOptional()
  @IsString()
  checksumSha256?: string;

  @IsOptional()
  @IsString()
  format?: string;

  @IsString()
  @IsNotEmpty()
  originalName!: string;
}
