import { connectSession, renewSession } from './api/authorizedFetch';
import { clearSession, setSession, setSessionStatus } from './features/authSlice';
import { store } from './store';

connectSession({
  read: () => {
    const { auth, workspace } = store.getState();
    return { token: auth.token, user: auth.user, workspaceId: workspace.activeId };
  },
  renewed: (session) => {
    const { user, token } = store.getState().auth;
    // Another tab signed in as someone else. Nothing on this page is theirs.
    if (user && user.id !== session.user.id) {
      store.dispatch(clearSession());
      store.dispatch(setSession(session));
      if (token) window.location.assign('/dashboard');
      return;
    }
    store.dispatch(setSession(session));
  },
  ended: () => store.dispatch(clearSession()),
});

/** Picks the session up again after a reload, if there was one. */
export const restoreSession = async () => {
  if (!store.getState().auth.user) return;
  store.dispatch(setSessionStatus('restoring'));
  if ((await renewSession()) === 'unreachable') store.dispatch(setSessionStatus('unreachable'));
};
