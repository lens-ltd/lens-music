import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';
import { UUID } from '../../../types/common.types';

export class SetUserRolesDto {
  /** The full list of roles the user should hold; an empty list removes them all. */
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  roleIds!: UUID[];
}
