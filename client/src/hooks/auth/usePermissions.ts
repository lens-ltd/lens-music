import { useMemo } from 'react';
import { PERMISSIONS as P } from '@/constants/permission.constants';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';
import { useAppSelector } from '@/state/hooks';

/** What makes a new record in the active workspace. */
const CREATES: string[] = [P.CREATE_RELEASE, P.CREATE_CONTRIBUTOR, P.MANAGE_LABEL];

/** What changes a record the active workspace owns. */
const EDITS: string[] = [
  P.UPDATE_RELEASE, P.DELETE_RELEASE, P.ASSIGN_RELEASE_STORE, P.REQUEST_TAKEDOWN,
  P.CREATE_TRACK, P.UPDATE_TRACK, P.DELETE_TRACK,
  P.CREATE_LYRICS, P.UPDATE_LYRICS, P.DELETE_LYRICS, P.SYNC_LYRICS,
  P.UPDATE_CONTRIBUTOR, P.DELETE_CONTRIBUTOR,
];

/**
 * The user's permissions as they stand in the active workspace: a viewer
 * there is not offered what the API would refuse. Someone who manages every
 * release edits whatever their role.
 */
export const permissionsInWorkspace = (
  permissions: string[] | undefined,
  role: string | undefined,
): string[] | undefined => {
  if (role !== 'VIEWER' || !permissions) return permissions;
  const managesAll = permissions.includes(P.MANAGE_ALL_RELEASES);
  return permissions.filter(
    (name) => !CREATES.includes(name) && (managesAll || !EDITS.includes(name)),
  );
};

export const usePermissions = (): string[] | undefined => {
  const held = useAppSelector((state) => state.auth.user?.permissions);
  const { active } = useWorkspace();
  return useMemo(() => permissionsInWorkspace(held, active?.role), [held, active?.role]);
};
