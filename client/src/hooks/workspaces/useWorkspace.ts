import { useCallback, useEffect } from 'react';
import { rememberWorkspace, setActiveWorkspace } from '@/state/features/workspaceSlice';
import { useAppDispatch, useAppSelector } from '@/state/hooks';

/** The active workspace, the user's role in it, and the artist they act as. */
export const useWorkspace = () => {
  const { list, activeId, actingAs } = useAppSelector((state) => state.workspace);
  const active = list.find((item) => item.id === activeId) ?? list.find((item) => item.isPersonal);
  return {
    workspaces: list,
    active,
    isOwner: active?.role === 'OWNER',
    isLabel: active?.type === 'LABEL',
    actingAs: active?.type === 'LABEL' ? actingAs : undefined,
  };
};

/**
 * Opens a workspace. The page is loaded afresh, so nothing of the one before
 * is left in a list, a form or the cache.
 */
export const useOpenWorkspace = () => {
  return useCallback((id: string, path = '/dashboard') => {
    rememberWorkspace(id);
    window.location.assign(path);
  }, []);
};

/**
 * A link can open a record of another workspace the user is in. This makes
 * that workspace the active one, so what is added on the page belongs to it.
 */
export const useFollowWorkspace = (workspaceId?: string) => {
  const dispatch = useAppDispatch();
  const { workspaces, active } = useWorkspace();
  const isMember = workspaces.some((item) => item.id === workspaceId);
  useEffect(() => {
    if (workspaceId && isMember && active && active.id !== workspaceId) {
      dispatch(setActiveWorkspace(workspaceId));
    }
  }, [active, dispatch, isMember, workspaceId]);
};
