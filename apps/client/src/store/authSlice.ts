import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { SessionUser } from '@ems/shared';

interface AuthState {
  /** `checking` until the first refresh attempt finishes on page load. */
  status: 'checking' | 'authenticated' | 'anonymous';
  user: SessionUser | null;
}

const initialState: AuthState = { status: 'checking', user: null };

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    signedIn(state, action: PayloadAction<SessionUser>) {
      state.status = 'authenticated';
      state.user = action.payload;
    },
    signedOut(state) {
      state.status = 'anonymous';
      state.user = null;
    },
  },
});

export const { signedIn, signedOut } = authSlice.actions;
export default authSlice.reducer;
