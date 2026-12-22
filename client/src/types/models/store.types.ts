import { AbstractEntity } from './index.types';

export interface Store extends AbstractEntity {
  name: string;
  slug: string;
  isActive: boolean;
  sortOrder: number;
}

/** How a store is reached lives on its route to a partner, not on the store. */
export interface UpdateStorePayload {
  isActive?: boolean;
}
