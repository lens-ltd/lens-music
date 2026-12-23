import type { PermissionArea } from '@/types/models/role.types';

/** `SYNC_LYRICS` becomes "Sync lyrics": the label for a name with no translation. */
export const humanizePermission = (name: string): string => {
  const words = name.toLowerCase().split('_').join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/**
 * The areas that hold at least one of these permissions, each cut down to
 * them. A permission the API's list does not know yet lands under "Other",
 * so nothing granted is ever hidden.
 */
export const areasOf = (areas: PermissionArea[], names: string[]): PermissionArea[] => {
  const wanted = new Set(names);
  const known = new Set(areas.flatMap((area) => area.permissions));
  const result = areas
    .map((area) => ({
      area: area.area,
      permissions: area.permissions.filter((name) => wanted.has(name)),
    }))
    .filter((area) => area.permissions.length > 0);
  const unknown = names.filter((name) => !known.has(name));
  return unknown.length > 0 ? [...result, { area: 'OTHER', permissions: unknown }] : result;
};
