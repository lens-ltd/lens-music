import store from 'store';
import { createSlice } from '@reduxjs/toolkit';

// Access tokens used to be kept here, where any script on the page can read them.
store.remove('token');

/** Says that this browser was signed in, and as whom. It opens nothing by itself. */
const lastUser = store.get('user');

export const authSlice = createSlice({
  name: 'auth',
  initialState: {
    /** Lives in memory only. After a reload the refresh cookie brings another. */
    token: undefined as string | undefined,
    user: lastUser?.id ? lastUser : undefined,
    /** Whether the session is still being picked up after a reload. */
    status: (lastUser?.id ? 'restoring' : 'ready') as 'restoring' | 'unreachable' | 'ready',
  },
  reducers: {
    setSession: (state, action) => {
      state.token = action.payload.accessToken;
      state.user = action.payload.user;
      state.status = 'ready';
      store.set('user', action.payload.user);
    },
    /** The profile as saved. The session it was saved in goes on. */
    setUser: (state, action) => {
      state.user = action.payload;
      store.set('user', action.payload);
    },
    /**
     * What `GET /auth/me` says the user is and may do now. Replaces what the
     * session was opened with, so a role change shows without signing in again.
     */
    setAccess: (state, action) => {
      if (!state.token) return;
      state.user = {
        ...state.user,
        ...action.payload.user,
        roles: action.payload.roles,
        permissions: action.payload.permissions,
      };
      store.set('user', state.user);
    },
    setSessionStatus: (state, action: { payload: 'restoring' | 'unreachable' }) => {
      if (!state.token) state.status = action.payload;
    },
    clearSession: (state) => {
      state.token = undefined;
      state.user = undefined;
      state.status = 'ready';
      store.remove('user');
    },
  },
});

export default authSlice.reducer;

export const { setSession, setUser, setAccess, setSessionStatus, clearSession } = authSlice.actions;
