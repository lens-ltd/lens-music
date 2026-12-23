import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { HttpUrl } from '../../../common/validation/fields';
import { VerificationRequestStatus } from '../../../constants/contributor.constants';

export class RequestVerificationDto {
  /** The artist's official store and social profiles. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @HttpUrl({ each: true })
  links?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class DecideVerificationDto {
  @IsIn([
    VerificationRequestStatus.APPROVED,
    VerificationRequestStatus.REJECTED,
    VerificationRequestStatus.NEEDS_INFO,
  ])
  decision!:
    | VerificationRequestStatus.APPROVED
    | VerificationRequestStatus.REJECTED
    | VerificationRequestStatus.NEEDS_INFO;

  @IsString()
  @MaxLength(60)
  reasonCode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class VerificationQueueQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) size?: number;
  @IsOptional() @IsIn(Object.values(VerificationRequestStatus)) status?: VerificationRequestStatus;
}
