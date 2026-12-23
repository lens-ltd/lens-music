import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_URL_LENGTH } from '../../../common/validation/fields';
import { MAX_MASTER_BYTES } from '../../uploads/upload-limits';

const TOO_LARGE = 'The audio file is larger than 2 GB';

export class UploadedAudioDto {
  @IsUrl()
  @MaxLength(MAX_URL_LENGTH)
  secureUrl!: string;

  @IsString() @IsNotEmpty() @MaxLength(512)
  publicId!: string;

  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_MASTER_BYTES, { message: TOO_LARGE })
  bytes!: number;

  /** The name of the file on the uploader's computer; the track title comes from it. */
  @IsString() @IsNotEmpty() @MaxLength(512)
  originalFilename!: string;

  @IsOptional() @IsString() @MaxLength(500)
  title?: string;
}

/** Files already uploaded to storage, in the order they should appear. */
export class BulkCreateTracksDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => UploadedAudioDto)
  files!: UploadedAudioDto[];
}
