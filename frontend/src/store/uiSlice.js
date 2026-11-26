import { createSlice } from '@reduxjs/toolkit';

const stored = (() => {
  try {
    return localStorage.getItem('trackerhub.theme');
  } catch {
    return null;
  }
})();

const uiSlice = createSlice({
  name: 'ui',
  initialState: { themeMode: stored === 'dark' ? 'dark' : 'light' },
  reducers: {
    toggleThemeMode(state) {
      state.themeMode = state.themeMode === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('trackerhub.theme', state.themeMode);
      } catch {
        /* storage unavailable */
      }
    },
  },
});

export const { toggleThemeMode } = uiSlice.actions;
export default uiSlice.reducer;
