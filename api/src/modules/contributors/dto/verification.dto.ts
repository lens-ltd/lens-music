import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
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

export class VerificationQueueQueryDto extends PaginationQueryDto {
  @IsOptional() @IsIn(Object.values(VerificationRequestStatus)) status?: VerificationRequestStatus;
}
