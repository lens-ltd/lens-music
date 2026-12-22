import { IsBoolean, IsOptional } from 'class-validator';

/**
 * What an admin may change on a store. How a store is reached lives on its
 * routes (`StoreRoute`), not on the store.
 */
export class UpdateStoreDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
