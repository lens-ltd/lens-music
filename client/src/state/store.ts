import { configureStore } from '@reduxjs/toolkit';
import apiMutationSlice from './api/apiMutationSlice';
import authSlice from './features/authSlice';
import userSlice from './features/userSlice';
import labelSlice from './features/labelSlice';
import sidebarSlice from './features/sidebarSlice';
import apiQuerySlice from './api/apiQuerySlice';
import releaseSlice from './features/releaseSlice';
import trackSlice from './features/trackSlice';
import lyricSlice from './features/lyricSlice';
import contributorSlice from './features/contributorSlice';
import contributorMembershipSlice from './features/contributorMembershipSlice';
import userInvitationSlice from './features/userInvitationSlice';
import workspaceSlice from './features/workspaceSlice';
import roleSlice from './features/roleSlice';

export const store = configureStore({
  reducer: {
    [apiMutationSlice.reducerPath]: apiMutationSlice.reducer,
    [apiQuerySlice.reducerPath]: apiQuerySlice.reducer,
    auth: authSlice,
    user: userSlice,
    label: labelSlice,
    sidebar: sidebarSlice,
    release: releaseSlice,
    track: trackSlice,
    lyric: lyricSlice,
    contributor: contributorSlice,
    contributorMembership: contributorMembershipSlice,
    userInvitation: userInvitationSlice,
    role: roleSlice,
    workspace: workspaceSlice,
  },
  middleware: (getDefaultMiddleware) => {
    return getDefaultMiddleware().concat(
      apiMutationSlice.middleware,
      apiQuerySlice.middleware
    );
  },
});

export type RootState = ReturnType<typeof store.getState>;

export type AppDispatch = typeof store.dispatch;
