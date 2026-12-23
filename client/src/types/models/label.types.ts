import { AbstractEntity } from './index.types';
import { User } from './user.types';
import { Release } from './release.types';

export interface Label extends AbstractEntity {
  name: string;
  email?: string;
  description?: string;
  userId: string;
  country: string;
  ddexPartyId?: string;
  /** How the label numbers its releases, e.g. KGL-YYYY-###. */
  catalogPattern?: string | null;
  catalogNextNumber?: number;
  user: User;
  releases: Release[];
}

export interface LabelPayload {
  name: string;
  email?: string;
  description?: string;
  country?: string;
  ddexPartyId?: string;
  /** How the label numbers its releases, e.g. KGL-YYYY-###. */
  catalogPattern?: string | null;
  catalogNextNumber?: number;
}
