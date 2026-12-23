import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { UUID } from '../../../types/common.types';

export const MAX_LYRICS_LINES = 500;
export const MAX_LYRICS_LINE_LENGTH = 500;

export class LyricsLineDto {
  /** Seconds from the start of the track; absent on lyrics that are not timed. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(24 * 60 * 60)
  time?: number;

  /** Empty between verses. */
  @IsString()
  @MaxLength(MAX_LYRICS_LINE_LENGTH)
  text!: string;
}

export class CreateLyricsDto {
  @IsUUID()
  trackId!: UUID;

  @IsArray()
  @ArrayMaxSize(MAX_LYRICS_LINES)
  @ValidateNested({ each: true })
  @Type(() => LyricsLineDto)
  content!: LyricsLineDto[];

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  language?: string;
}

/** The track and the author of lyrics do not change after they are created. */
export class UpdateLyricsDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LYRICS_LINES)
  @ValidateNested({ each: true })
  @Type(() => LyricsLineDto)
  content?: LyricsLineDto[];

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  language?: string;
}
