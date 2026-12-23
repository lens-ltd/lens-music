import { API_URL } from '@/constants/environments.constants';
import type { User } from '@/types/models/user.types';

interface Session {
  token?: string;
  user?: User;
  workspaceId?: string;
}

interface SessionStore {
  read: () => Session;
  renewed: (session: { accessToken: string; user: User }) => void;
  /** The session is over: signed out elsewhere, ended, or not used for a month. */
  ended: () => void;
}

export type Renewal = 'renewed' | 'ended' | 'unreachable';

let store: SessionStore | undefined;
let renewing: Promise<Renewal> | undefined;

/** Called once, by the store. It cannot be imported here: it is made of what uses this file. */
export const connectSession = (connected: SessionStore) => {
  store = connected;
};

const askForSession = async (): Promise<Renewal> => {
  try {
    const response = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' });
    if (response.status === 401) {
      store?.ended();
      return 'ended';
    }
    if (!response.ok) return 'unreachable';
    const { data } = await response.json();
    store?.renewed(data);
    return 'renewed';
  } catch {
    return 'unreachable';
  }
};

/** Gets the next access token. Requests that need one at the same moment share the answer. */
export const renewSession = (): Promise<Renewal> => {
  renewing ??= askForSession().finally(() => {
    renewing = undefined;
  });
  return renewing;
};

/** Ends the session on the server. False when it could not be reached, and the session goes on. */
export const endSession = async (): Promise<boolean> => {
  // A refresh on its way would bring a new cookie after this one is gone.
  await renewing;
  try {
    const response = await fetch(`${API_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
    return response.ok;
  } catch {
    return false;
  }
};

const send = (request: Request, token?: string): Promise<Response> => {
  const attempt = new Request(request.clone(), { credentials: 'include' });
  if (token) attempt.headers.set('authorization', `Bearer ${token}`);
  // The workspace a list or a new record is for. It comes from this tab's
  // state: another tab switching must not move what this one is about to save.
  const workspaceId = store?.read().workspaceId;
  if (token && workspaceId) attempt.headers.set('x-workspace-id', workspaceId);
  return fetch(attempt);
};

/**
 * `fetch` for our API, signed in. When the access token has run out it gets
 * another and asks once more, so the caller never sees it.
 */
export const authorizedFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const request = new Request(input, init);
  const { token, user } = store?.read() ?? {};
  const response = await send(request, token);
  if (response.status !== 401 || !user) return response;

  // Another request may have renewed it while this one was on its way.
  const isRenewed = store?.read().token !== token || (await renewSession()) === 'renewed';
  const next = store?.read().token;
  return isRenewed && next ? send(request, next) : response;
};
