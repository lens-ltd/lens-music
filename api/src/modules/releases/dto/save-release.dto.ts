import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_YEAR } from '../../../common/validation/fields';
import {
  ReleaseParentalAdvisory,
  ReleaseTerritoryMode,
  ReleaseType,
} from '../../../constants/release.constants';

class RightsLineDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_YEAR)
  year!: number;

  @IsString()
  @MaxLength(255)
  owner!: string;
}

const nullable = (_: unknown, value: unknown) => value !== null;

/**
 * One save for everything the wizard edits (WIZ-31). Every field is optional:
 * a field that is absent is left alone, and `null` clears one that can be empty.
 */
export class SaveReleaseDto {
  @IsOptional() @IsString() @MaxLength(500)
  title?: string;

  @IsOptional() @IsEnum(ReleaseType)
  type?: ReleaseType;

  @IsOptional() @ValidateIf(nullable) @IsString() @MaxLength(255)
  titleVersion?: string | null;

  @IsOptional() @ValidateIf(nullable) @IsString() @MaxLength(5)
  primaryLanguage?: string | null;

  @IsOptional() @IsEnum(ReleaseParentalAdvisory)
  parentalAdvisory?: ReleaseParentalAdvisory;

  /** True for "as soon as possible"; a date sent with it is ignored. */
  @IsOptional() @IsBoolean()
  releaseAsap?: boolean;

  @IsOptional() @ValidateIf(nullable) @IsDateString()
  digitalReleaseDate?: string | null;

  @IsOptional() @ValidateIf(nullable) @IsDateString()
  originalReleaseDate?: string | null;

  @IsOptional() @ValidateIf(nullable) @IsDateString()
  preorderDate?: string | null;

  @IsOptional() @ValidateIf(nullable) @ValidateNested() @Type(() => RightsLineDto)
  cLine?: RightsLineDto | null;

  @IsOptional() @ValidateIf(nullable) @ValidateNested() @Type(() => RightsLineDto)
  pLine?: RightsLineDto | null;

  /** The artist's own code; validated. `null` hands the choice back to Lens. */
  @IsOptional() @ValidateIf(nullable) @IsString() @MaxLength(20)
  upc?: string | null;

  @IsOptional() @ValidateIf(nullable) @IsString() @MaxLength(18)
  grid?: string | null;

  @IsOptional() @ValidateIf(nullable) @IsString()
  @MaxLength(5000)
  description?: string | null;

  @IsOptional() @IsArray() @IsString({ each: true }) @ArrayMaxSize(100)
  @MaxLength(100, { each: true })
  keywords?: string[];

  @IsOptional() @ValidateIf(nullable) @IsString()
  @MaxLength(5000)
  marketingComment?: string | null;

  /** Contributor ids of the main artists, in display order. */
  @IsOptional() @IsArray() @IsUUID('all', { each: true }) @ArrayMaxSize(20)
  mainArtistIds?: string[];

  @IsOptional() @ValidateIf(nullable) @IsUUID()
  primaryGenreId?: string | null;

  @IsOptional() @ValidateIf(nullable) @IsUUID()
  secondaryGenreId?: string | null;

  @IsOptional() @IsEnum(ReleaseTerritoryMode)
  territoryMode?: ReleaseTerritoryMode;

  @IsOptional() @IsArray() @IsString({ each: true }) @ArrayMaxSize(260)
  @MaxLength(20, { each: true })
  territories?: string[];

  /** True sends the release to every store, including ones added later. */
  @IsOptional() @IsBoolean()
  autoAddNewStores?: boolean;

  /** The chosen stores; read only when `autoAddNewStores` is false. */
  @IsOptional() @IsArray() @IsUUID('all', { each: true }) @ArrayMaxSize(500)
  storeIds?: string[];

  /** The release's label; `null` for none (the artist is shown as the label). */
  @IsOptional() @ValidateIf(nullable) @IsUUID()
  primaryLabelId?: string | null;
}

/** `POST /releases` may send nothing: the draft is made with defaults. */
export class CreateDraftReleaseDto {
  /** Who the release is for. Without it, the workspace's last main artist is used. */
  @IsOptional() @IsUUID()
  mainArtistId?: string;

  @IsOptional() @IsString() @MaxLength(500)
  title?: string;

  @IsOptional() @IsEnum(ReleaseType)
  type?: ReleaseType;
}

export class SubmitReleaseDto {
  /** The submitter's tick that they hold the rights. Must be true. */
  @IsOptional() @IsBoolean()
  rightsConfirmed?: boolean;
}
