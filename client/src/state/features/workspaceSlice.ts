import store from 'store';
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { WorkspaceSummary } from '@/types/models/workspace.types';
import { clearSession } from './authSlice';

export interface ActingArtist {
  id: string;
  name: string;
}

interface WorkspaceState {
  list: WorkspaceSummary[];
  /** Undefined until one is chosen: the API then uses the user's own. */
  activeId?: string;
  /** The artist the lists are narrowed to. A filter, not a permission. */
  actingAs?: ActingArtist;
}

const ACTIVE_KEY = 'workspaceId';
const ACTING_KEY = 'actingAs';

/** What the next page load opens with. For a move that reloads the page. */
export const rememberWorkspace = (id: string) => {
  store.set(ACTIVE_KEY, id);
  store.remove(ACTING_KEY);
};

const initialState: WorkspaceState = {
  list: [],
  activeId: store.get(ACTIVE_KEY),
  actingAs: store.get(ACTING_KEY),
};

export const workspaceSlice = createSlice({
  name: 'workspace',
  initialState,
  reducers: {
    setWorkspaces: (state, action: PayloadAction<WorkspaceSummary[]>) => {
      state.list = action.payload;
    },
    /** Which workspace requests are about from now on. */
    setActiveWorkspace: (state, action: PayloadAction<string>) => {
      if (state.activeId === action.payload) return;
      state.activeId = action.payload;
      state.actingAs = undefined;
      rememberWorkspace(action.payload);
    },
    setActingAs: (state, action: PayloadAction<ActingArtist | undefined>) => {
      state.actingAs = action.payload;
      if (action.payload) store.set(ACTING_KEY, action.payload);
      else store.remove(ACTING_KEY);
    },
  },
  extraReducers: (builder) => {
    builder.addCase(clearSession, (state) => {
      state.list = [];
      state.activeId = undefined;
      state.actingAs = undefined;
      store.remove(ACTIVE_KEY);
      store.remove(ACTING_KEY);
    });
  },
});

export const { setWorkspaces, setActiveWorkspace, setActingAs } = workspaceSlice.actions;

export default workspaceSlice.reducer;
