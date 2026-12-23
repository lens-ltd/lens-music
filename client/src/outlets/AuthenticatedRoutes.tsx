import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useGetMeQuery } from '@/state/api/apiQuerySlice';
import { clearSession, setAccess } from '@/state/features/authSlice';
import { setWorkspaces } from '@/state/features/workspaceSlice';
import { useOpenWorkspace } from '@/hooks/workspaces/useWorkspace';
import RequiredTwoStepSetup from '@/pages/authentication/RequiredTwoStepSetup';
import RequiredPasswordChange from '@/pages/authentication/RequiredPasswordChange';
import Button from '@/components/inputs/Button';
import Loader from '@/components/inputs/Loader';
import AuthLayout from '@/components/layout/AuthLayout';
import { useI18n } from '@/i18n/i18n';
import { restoreSession } from '@/state/session';
import { useAppDispatch, useAppSelector } from '@/state/hooks';

/** How often an open session asks what the user may do. */
const ACCESS_REFRESH_MS = 60_000;

const AuthenticatedRoutes = () => {
  const { token, user, status } = useAppSelector((state) => state.auth);
  const { t } = useI18n();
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

  // The recovery codes stay on the screen until they are saved, though the
  // next answer already says that everything is open again.
  const [inSetup, setInSetup] = useState(false);
  const mustSetUpMfa = Boolean(user?.mustSetUpMfa);
  useEffect(() => {
    if (mustSetUpMfa) setInSetup(true);
  }, [mustSetUpMfa]);

  const finishSetup = async () => {
    const answer = await refetch();
    if (answer.data) dispatch(setAccess(answer.data.data));
    setInSetup(false);
  };

  if (status === 'restoring') {
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status" aria-label={t('common.loading')}>
        <Loader size="medium" className="text-(--muted)" />
      </div>
    );
  }

  if (status === 'unreachable') {
    return (
      <AuthLayout>
        <h1 className="type-page-title">{t('auth.unreachable.title')}</h1>
        <p className="mt-2 mb-6 type-body text-(--muted)">{t('auth.unreachable.help')}</p>
        <Button primary size="lg" className="w-full" onClick={() => void restoreSession()}>
          {t('common.tryAgain')}
        </Button>
      </AuthLayout>
    );
  }

  if (!signedIn) {
    return <Navigate to="/auth/login" replace state={{ from: location }} />;
  }

  if (user.mustChangePassword) {
    return <RequiredPasswordChange onChanged={() => void refetch()} />;
  }

  if (user.mustSetUpMfa || inSetup) {
    return <RequiredTwoStepSetup onDone={() => void finishSetup()} />;
  }

  return <Outlet />;
};

export default AuthenticatedRoutes;
