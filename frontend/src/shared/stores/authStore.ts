import { create } from 'zustand';
import { User } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  initialized: boolean;
  setAuth: (user: User, token: string, refreshToken: string) => void;
  logout: () => void;
  initAuth: () => void;
}

function readStoredAuth(): Pick<AuthState, 'user' | 'token' | 'refreshToken' | 'initialized'> {
  try {
    const userStr = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    const refreshToken = localStorage.getItem('refreshToken');
    if (userStr && token) {
      return { user: JSON.parse(userStr), token, refreshToken, initialized: true };
    }
  } catch {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
  }
  return { user: null, token: null, refreshToken: null, initialized: true };
}

function clearTabCaches() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (key?.startsWith('tab_cache_v1:')) sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  ...readStoredAuth(),
  setAuth: (user, token, refreshToken) => {
    clearTabCaches();
    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('token', token);
    localStorage.setItem('refreshToken', refreshToken);
    set({ user, token, refreshToken, initialized: true });
  },
  logout: () => {
    clearTabCaches();
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    set({ user: null, token: null, refreshToken: null, initialized: true });
  },
  initAuth: () => {
    set(readStoredAuth());
  },
}));
