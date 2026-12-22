import { createSlice } from '@reduxjs/toolkit';
import { Release } from '@/types/models/release.types';

const initialState: {
  releasesList: Release[];
  release?: Release;
  selectedRelease?: Release;
  deleteReleaseModal: boolean;
  approveReleaseModal: boolean;
  rejectReleaseModal: boolean;
} = {
  releasesList: [],
  release: undefined,
  selectedRelease: undefined,
  deleteReleaseModal: false,
  approveReleaseModal: false,
  rejectReleaseModal: false,
};

const releaseSlice = createSlice({
  name: 'release',
  initialState,
  reducers: {
    setReleasesList: (state, action) => {
      state.releasesList = action.payload;
    },
    setRelease: (state, action) => {
      state.release = action.payload;
    },
    resetRelease: (state) => {
      state.release = undefined;
    },
    setSelectedRelease: (state, action) => {
      state.selectedRelease = action.payload;
    },
    setDeleteReleaseModal: (state, action) => {
      state.deleteReleaseModal = action.payload;
    },
    setApproveReleaseModal: (state, action) => {
      state.approveReleaseModal = action.payload;
    },
    setRejectReleaseModal: (state, action) => {
      state.rejectReleaseModal = action.payload;
    },
  },
});

export const {
  setReleasesList,
  setRelease,
  resetRelease,
  setSelectedRelease,
  setDeleteReleaseModal,
  setApproveReleaseModal,
  setRejectReleaseModal,
} = releaseSlice.actions;

export default releaseSlice.reducer;
