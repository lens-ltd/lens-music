import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';
import { UUID } from '../../../types/common.types';

export class AssignReleaseStoresDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  @ArrayMaxSize(500)
  storeIds!: UUID[];
}
