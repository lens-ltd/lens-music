import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto, SearchQueryDto } from '../../../common/dto/pagination-query.dto';
import { ReleaseStatus } from '../../../constants/release.constants';

/** `searchKey` matches the release title or UPC. */
export class ListReleasesQueryDto extends SearchQueryDto {
  @IsOptional()
  @IsUUID()
  createdById?: string;

  /** Only releases with this primary artist. */
  @IsOptional()
  @IsUUID()
  artistId?: string;

  @IsOptional()
  @IsEnum(ReleaseStatus)
  status?: ReleaseStatus;

  @IsOptional()
  @IsDateString()
  digitalReleaseDateFrom?: string;

  @IsOptional()
  @IsDateString()
  digitalReleaseDateTo?: string;
}

export class ReviewQueueQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ReleaseStatus)
  status?: ReleaseStatus;
}
