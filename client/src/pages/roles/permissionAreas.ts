import { PERMISSIONS } from '@/constants/permission.constants';
import type { Role } from '@/types/models/role.types';

/** The areas permissions are shown under, in display order. */
export const PERMISSION_AREAS = [
  'users',
  'invitations',
  'roles',
  'releases',
  'tracks',
  'lyrics',
  'contributors',
  'stores',
  'genres',
  'delivery',
  'other',
] as const;

export type PermissionArea = (typeof PERMISSION_AREAS)[number];

/**
 * A permission is named VERB_SUBJECT, so its last word says what it acts on:
 * `ASSIGN_RELEASE_STORE` is about stores, `UPDATE_OWN_PROFILE` about users.
 */
const AREA_BY_SUBJECT: Record<string, PermissionArea> = {
  USER: 'users',
  PROFILE: 'users',
  INVITATION: 'invitations',
  ROLE: 'roles',
  RELEASE: 'releases',
  RELEASES: 'releases',
  TRACK: 'tracks',
  LYRICS: 'lyrics',
  CONTRIBUTOR: 'contributors',
  MANAGER: 'contributors',
  STORE: 'stores',
  GENRE: 'genres',
  DDEX: 'delivery',
};

export const getPermissionArea = (name: string): PermissionArea =>
  AREA_BY_SUBJECT[name.split('_').pop() ?? ''] ?? 'other';

export const ALL_PERMISSIONS: string[] = Object.values(PERMISSIONS);

export interface PermissionGroup {
  area: PermissionArea;
  permissions: string[];
}

/** Groups permission names by area, in display order, leaving out empty areas. */
export const groupPermissions = (names: string[]): PermissionGroup[] => {
  const byArea = new Map<PermissionArea, string[]>();
  for (const name of new Set(names)) {
    const area = getPermissionArea(name);
    byArea.set(area, [...(byArea.get(area) ?? []), name]);
  }
  const order = (name: string) => {
    const index = ALL_PERMISSIONS.indexOf(name);
    return index === -1 ? ALL_PERMISSIONS.length : index;
  };
  return PERMISSION_AREAS.filter((area) => byArea.has(area)).map((area) => ({
    area,
    permissions: (byArea.get(area) ?? []).sort((a, b) => order(a) - order(b)),
  }));
};

/** `SYNC_LYRICS` becomes "Sync lyrics": the label for a name with no translation. */
export const humanizePermission = (name: string): string => {
  const words = name.toLowerCase().split('_').join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The permission names a role holds, read from its `permissions` relation. */
export const rolePermissionNames = (role?: Role): string[] =>
  (role?.permissions ?? [])
    .map((rolePermission) => rolePermission.permission?.name)
    .filter((name): name is string => Boolean(name));
