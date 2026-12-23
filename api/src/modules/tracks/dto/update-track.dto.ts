import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { DAY_MS, DecimalText, MAX_YEAR } from "../../../common/validation/fields";
import { ReleaseParentalAdvisory } from "../../../constants/release.constants";
import { SoundRecordingType } from "../../../constants/ddex.constants";

export class UpdateTrackDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  titleVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  isrc?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  iswc?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999)
  discNumber?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9999)
  trackNumber?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAY_MS)
  durationMs?: number;

  @IsOptional()
  @IsString()
  @DecimalText(4, 2)
  bpm?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  musicalKey?: string;

  @IsOptional()
  @IsEnum(ReleaseParentalAdvisory)
  parentalAdvisory?: ReleaseParentalAdvisory;

  @IsOptional()
  @IsString()
  @MaxLength(5)
  primaryLanguage?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAY_MS)
  previewStartMs?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(DAY_MS)
  previewDurationMs?: number;

  @IsOptional()
  @IsBoolean()
  isBonusTrack?: boolean;

  @IsOptional()
  @IsBoolean()
  isHiddenTrack?: boolean;

  @IsOptional()
  @IsBoolean()
  isInstrumental?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(5)
  audioLanguage?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_YEAR)
  cLineYear?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  cLineOwner?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_YEAR)
  pLineYear?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  pLineOwner?: string;

  @IsOptional()
  @IsEnum(SoundRecordingType)
  soundRecordingType?: SoundRecordingType;
}
