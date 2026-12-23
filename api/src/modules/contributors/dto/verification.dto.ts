import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { VerificationRequestStatus } from '../../../constants/contributor.constants';

export class RequestVerificationDto {
  /** The artist's official store and social profiles. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }, { each: true })
  @MaxLength(500, { each: true })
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
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) size?: number;
  @IsOptional() @IsIn(Object.values(VerificationRequestStatus)) status?: VerificationRequestStatus;
}
