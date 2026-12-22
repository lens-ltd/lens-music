import { useCallback } from 'react';
import { useAppSelector } from '@/state/hooks';

/** True when the list is empty or the user holds at least one of the names. */
export function hasAnyPermission(
  held: string[] | undefined,
  required?: string[],
): boolean {
  if (!required?.length) return true;
  const set = new Set(held ?? []);
  return required.some((permission) => set.has(permission));
}

/**
 * Permission check for showing or hiding controls. The API enforces the same
 * permissions; this only keeps the interface from offering what would fail.
 */
export function useCan() {
  const permissions = useAppSelector((state) => state.auth.user?.permissions);
  return useCallback(
    (...required: string[]) => hasAnyPermission(permissions, required),
    [permissions],
  );
}
