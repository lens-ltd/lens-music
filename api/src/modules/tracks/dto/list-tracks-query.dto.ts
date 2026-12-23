import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { UUID } from '../../../types/common.types';

export class ListTracksQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  releaseId?: UUID;
}
