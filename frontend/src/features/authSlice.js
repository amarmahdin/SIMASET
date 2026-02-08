import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { loginAPI, logoutAPI, meAPI } from './authAPI';

const initialState = {
  user: null,
  token: null,
  isAuthenticated: false,
  role: null,
  permissions: [],
  loading: false,
  error: null,
};

export const login = createAsyncThunk(
  'auth/login',
  async ({ email, password }, { rejectWithValue }) => {
    try {
      await loginAPI(email, password);
      // The backend login response does not include permissions, so fetch user data after login
      const userData = await meAPI();
      return userData;
    } catch (error) {
      return rejectWithValue(error.response?.data?.msg || 'Login failed');
    }
  }
);

export const logout = createAsyncThunk(
  'auth/logout',
  async (_, { rejectWithValue }) => {
    try {
      await logoutAPI();
      return null;
    } catch {
      return rejectWithValue('Logout failed');
    }
  }
);

export const checkAuth = createAsyncThunk(
  'auth/checkAuth',
  async (_, { rejectWithValue }) => {
    try {
      const response = await meAPI();
      return response;
    } catch (error) {
      // Silently handle 401 errors - expected when user is not logged in
      // Don't log to console to avoid noise in browser console
      if (error.response?.status === 401) {
        return rejectWithValue('Not authenticated');
      }
      // For other errors, still reject but don't log
      return rejectWithValue('Not authenticated');
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(login.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload;
        state.isAuthenticated = true;
        state.role = action.payload.role;
        state.permissions = action.payload.permissions || [];
        
        // Store user data in localStorage for WebSocket
        localStorage.setItem('userRole', action.payload.role);
        localStorage.setItem('userId', action.payload.uuid);
        
        console.log('Login fulfilled - Role:', action.payload.role, 'Permissions received:', action.payload.permissions);
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
        state.role = null;
        state.permissions = [];
        
        // Clear localStorage on logout
        localStorage.removeItem('userRole');
        localStorage.removeItem('userId');
      })
      .addCase(checkAuth.fulfilled, (state, action) => {
        // console.log("checkAuth fulfilled payload:", action.payload);
        state.user = action.payload;
        state.isAuthenticated = true;
        state.role = action.payload.role;
        state.permissions = action.payload.permissions || [];
        
        // Store user data in localStorage for WebSocket
        localStorage.setItem('userRole', action.payload.role);
        localStorage.setItem('userId', action.payload.uuid);
      })
      .addCase(checkAuth.rejected, (state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.role = null;
        state.permissions = [];
        
        // Clear localStorage on auth failure
        localStorage.removeItem('userRole');
        localStorage.removeItem('userId');
      });
  },
});

export const { clearError } = authSlice.actions;
export default authSlice.reducer;
