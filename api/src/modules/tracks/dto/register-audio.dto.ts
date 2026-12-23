import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DAY_MS, MAX_URL_LENGTH } from '../../../common/validation/fields';
import { MAX_MASTER_BYTES } from '../../uploads/upload-limits';

export class RegisterAudioDto {
  @IsUrl()
  @IsNotEmpty()
  @MaxLength(MAX_URL_LENGTH)
  secureUrl!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  publicId!: string;

  @IsInt()
  @Min(1)
  @Max(MAX_MASTER_BYTES, { message: 'The audio file is larger than 2 GB' })
  bytes!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAY_MS)
  durationMs?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  sampleRate?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(64)
  bitDepth?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(64)
  channels?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  checksumSha256?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  format?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  originalName!: string;
}
