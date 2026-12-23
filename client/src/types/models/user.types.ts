import { Label } from './label.types';
import { Release } from './release.types';
import type { Person } from './person.types';
import { UserStatus } from './contributor.types';

export interface User extends Person {
  password?: string;
  /** The roles the user holds. */
  roles?: UserRoleSummary[];
  /** Everything those roles allow, as the API reads it now. */
  permissions?: string[];
  /** For each permission, the names of the roles that grant it (user details only). */
  permissionSources?: Record<string, string[]>;
  labels: Label[];
  releases: Release[];
  status: UserStatus;
  avatarUrl?: string;
  /** False until a user who signed up themselves confirms their address. */
  emailVerified?: boolean;
  /** True until someone given a password chooses their own. */
  mustChangePassword?: boolean;
  /** True once the time to set up two-step sign-in is over. */
  mustSetUpMfa?: boolean;
  /** Their own two-step sign-in (signed-in user only). */
  mfa?: TwoStepStatus;
  /** Whether they sign in with a code (user details only). */
  usesTwoSteps?: boolean;
  /** What is left of a deleted account: a placeholder. */
  isDeleted?: boolean;
}

export interface TwoStepStatus {
  isOn: boolean;
  /** Something they may do needs it. */
  isRequired: boolean;
  /** Until when they can put it off. */
  dueAt: string | null;
}

export interface UserRoleSummary {
  id: string;
  name: string;
  description?: string | null;
  isSystem?: boolean;
}

/** One browser the account is signed in with. */
export interface UserSession {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  userAgent: string | null;
  ip: string | null;
  /** The browser that asked. */
  isCurrent: boolean;
}
