import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsISO8601,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SplitShareDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(255)
  email!: string;

  /** Hundredths of a percent: 2500 is 25%. */
  @IsInt()
  @Min(1)
  @Max(10_000)
  basisPoints!: number;
}

export class ProposeSplitDto {
  /** Sales from this day on. */
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'effectiveFrom must be a date' })
  effectiveFrom!: string;

  /** What the workspace that owns the release keeps. */
  @IsInt()
  @Min(0)
  @Max(10_000)
  ownerBasisPoints!: number;

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SplitShareDto)
  shares!: SplitShareDto[];
}

export class AnswerSplitDto {
  @IsBoolean()
  accept!: boolean;
}
