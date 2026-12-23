import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useGetMeQuery } from '@/state/api/apiQuerySlice';
import { clearSession, setAccess } from '@/state/features/authSlice';
import { useAppDispatch, useAppSelector } from '@/state/hooks';

/** How often an open session asks what the user may do. */
const ACCESS_REFRESH_MS = 60_000;

const AuthenticatedRoutes = () => {
  const { token, user } = useAppSelector((state) => state.auth);
  const dispatch = useAppDispatch();
  const location = useLocation();
  const signedIn = Boolean(user?.id && token);

  // Permissions are read from the API, on load and every minute after, so a
  // role change or a deactivation reaches an open session.
  const { data, error } = useGetMeQuery(undefined, {
    skip: !signedIn,
    pollingInterval: ACCESS_REFRESH_MS,
    refetchOnMountOrArgChange: true,
  });

  useEffect(() => {
    if (data?.data) dispatch(setAccess(data.data));
  }, [data, dispatch]);

  useEffect(() => {
    if ((error as { status?: number } | undefined)?.status === 401) {
      dispatch(clearSession());
    }
  }, [error, dispatch]);

  if (!signedIn) {
    return <Navigate to="/auth/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
};

export default AuthenticatedRoutes;
