import { Transform } from 'class-transformer';
import { CATALOG_PATTERN, MAX_CATALOG_PATTERN } from '../../../helpers/catalogue-number';
import { IsEmail, IsInt, Matches, Max, Min, ValidateIf, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateLabelDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  ddexPartyId?: string;

  /** How the label numbers its releases, e.g. KGL-YYYY-###. Empty uses the Lens number. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @MaxLength(MAX_CATALOG_PATTERN)
  @ValidateIf(({ catalogPattern }) => Boolean(catalogPattern))
  @Matches(CATALOG_PATTERN, {
    message: 'Write the catalogue number with two to six # for the number, for example KGL-YYYY-###',
  })
  catalogPattern?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999_999)
  catalogNextNumber?: number;
}
