import type { AbstractEntity } from './index.types';

/** A role as the list returns it. */
export interface Role extends AbstractEntity {
  name: string;
  description?: string | null;
  /** A role Lens ships with: its name and permissions are fixed. */
  isSystem?: boolean;
  /** Names of the permissions it grants (role list only). */
  permissions?: string[];
  permissionCount?: number;
  userCount?: number;
}

export interface RoleHolder {
  id: string;
  name: string;
  email: string;
  status: string;
}

/** A role with the permission names it grants and the users who hold it. */
export interface RoleDetails extends Omit<Role, 'permissions' | 'permissionCount' | 'userCount'> {
  permissions: string[];
  users: RoleHolder[];
}

export interface PermissionArea {
  area: string;
  permissions: string[];
}
