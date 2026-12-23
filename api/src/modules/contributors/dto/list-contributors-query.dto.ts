import { IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto, SearchQueryDto } from '../../../common/dto/pagination-query.dto';
import { ContributorType } from '../../../constants/contributor.constants';
import { UUID } from '../../../types/common.types';

export class ListContributorsQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsEnum(ContributorType)
  type?: ContributorType;

  /** An older name of `searchKey`. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  searchName?: string;

  /** One status or several, separated by commas. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  verificationStatus?: string;

  /** Also verified contributors of other workspaces. */
  @IsOptional()
  @IsIn(['true', 'false'])
  includeShared?: string;
}

export class ListMembershipsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  parentContributorId?: UUID;

  @IsOptional()
  @IsUUID()
  memberContributorId?: UUID;
}
