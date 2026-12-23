import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsDefined,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_YEAR } from '../../../common/validation/fields';
import {
  ReleaseParentalAdvisory,
  ReleaseType,
} from '../../../constants/release.constants';

class ReleaseRightsLineDto {
  @Type(() => Number)
  @IsDefined()
  @IsInt()
  @Min(1)
  @Max(MAX_YEAR)
  year!: number;

  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  owner!: string;
}

export class UpdateReleaseOverviewDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title!: string;

  @IsEnum(ReleaseType)
  type!: ReleaseType;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  titleVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  version?: string;

  @IsOptional()
  @IsString()
  @MaxLength(14)
  upc?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_YEAR)
  productionYear!: number;

  @IsDateString()
  originalReleaseDate!: string;

  @IsDateString()
  digitalReleaseDate!: string;

  @IsOptional()
  @IsDateString()
  preorderDate?: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => ReleaseRightsLineDto)
  cLine!: ReleaseRightsLineDto;

  @IsDefined()
  @ValidateNested()
  @Type(() => ReleaseRightsLineDto)
  pLine!: ReleaseRightsLineDto;

  @IsEnum(ReleaseParentalAdvisory)
  parentalAdvisory!: ReleaseParentalAdvisory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5)
  primaryLanguage!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5)
  metadataLanguage?: string;

  @IsOptional()
  @IsString()
  @MaxLength(18)
  grid?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(100)
  @MaxLength(100, { each: true })
  keywords?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  marketingComment?: string;
}
