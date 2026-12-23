import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useGetMeQuery } from '@/state/api/apiQuerySlice';
import { clearSession, setAccess } from '@/state/features/authSlice';
import { setWorkspaces } from '@/state/features/workspaceSlice';
import { useOpenWorkspace } from '@/hooks/workspaces/useWorkspace';
import RequiredPasswordChange from '@/pages/authentication/RequiredPasswordChange';
import { useAppDispatch, useAppSelector } from '@/state/hooks';

/** How often an open session asks what the user may do. */
const ACCESS_REFRESH_MS = 60_000;

const AuthenticatedRoutes = () => {
  const { token, user } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const location = useLocation();
  const { list: workspaces, activeId } = useAppSelector((state) => state.workspace);
  const openWorkspace = useOpenWorkspace();
  const signedIn = Boolean(user?.id && token);

  // Permissions are read from the API, on load and every minute after, so a
  // role change or a deactivation reaches an open session.
  const { data, error, refetch } = useGetMeQuery(undefined, {
    skip: !signedIn,
    pollingInterval: ACCESS_REFRESH_MS,
    refetchOnMountOrArgChange: true,
  });

  useEffect(() => {
    if (!data?.data) return;
    dispatch(setAccess(data.data));
    dispatch(setWorkspaces(data.data.workspaces));
  }, [data, dispatch]);

  // Removed from the workspace that is open: go back to their own.
  useEffect(() => {
    const personal = workspaces.find((workspace) => workspace.isPersonal);
    if (personal && activeId && !workspaces.some((workspace) => workspace.id === activeId)) {
      openWorkspace(personal.id);
    }
  }, [workspaces, activeId, openWorkspace]);

  useEffect(() => {
    if ((error as { status?: number } | undefined)?.status === 401) {
      dispatch(clearSession());
    }
  }, [error, dispatch]);

  if (!signedIn) {
    return <Navigate to="/auth/login" replace state={{ from: location }} />;
  }

  if (user.mustChangePassword) {
    return <RequiredPasswordChange onChanged={() => void refetch()} />;
  }

  return <Outlet />;
};

export default AuthenticatedRoutes;
