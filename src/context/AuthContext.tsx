import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../api/client.ts';
import { BootstrapResponse, User } from '../types.ts';
import { getCurrentMonthStr, getLocalTodayStr } from '../utils/format.ts';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  theme: 'light' | 'dark';
  restoring: boolean;
  initialBootstrap: BootstrapResponse | null;
  clearInitialBootstrap: () => void;
  login: (credentials: { email?: string; mobile?: string; password: string }) => Promise<void>;
  register: (name: string, email: string, password: string, mobile?: string) => Promise<void>;
  logout: () => Promise<void>;
  toggleTheme: () => void;
  updateProfile: (patch: { name?: string; mobile?: string; theme?: 'light' | 'dark' }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [initialBootstrap, setInitialBootstrap] = useState<BootstrapResponse | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const root = document.documentElement;
    root.removeAttribute('data-theme');
    root.removeAttribute('data-bg-theme');
    try {
      localStorage.removeItem('spendmate_app_theme');
      localStorage.removeItem('spendmate_bg_theme');
    } catch {
      // ignore storage errors
    }
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Restore session + initial dashboard/expenses/categories/budgets in ONE request on page refresh.
  useEffect(() => {
    let active = true;
    const today = getLocalTodayStr();
    const month = getCurrentMonthStr();
    apiRequest<BootstrapResponse>(
      `/bootstrap?date=${today}&month=${month}&today=${today}`
    )
      .then((data) => {
        if (!active || !data?.user) return;
        setInitialBootstrap(data);
        setUser(data.user);
        if (data.user.theme === 'dark' || data.user.theme === 'light') {
          setTheme(data.user.theme);
        }
      })
      .catch(() => {
        // No active session cookie — show sign-in screen.
      })
      .finally(() => {
        if (active) setRestoring(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const clearInitialBootstrap = useCallback(() => {
    setInitialBootstrap(null);
  }, []);

  const applySession = useCallback((nextToken: string, nextUser: User) => {
    setInitialBootstrap(null);
    setAuthToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    if (nextUser.theme === 'dark' || nextUser.theme === 'light') {
      setTheme(nextUser.theme);
    }
  }, []);

  const login = useCallback(
    async (credentials: { email?: string; mobile?: string; password: string }) => {
      const body: { email?: string; mobile?: string; password: string } = {
        password: credentials.password,
      };
      if (credentials.email?.trim()) body.email = credentials.email.trim();
      if (credentials.mobile?.trim()) body.mobile = credentials.mobile.trim();
      const data = await apiRequest<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      applySession(data.token, data.user);
    },
    [applySession]
  );

  const register = useCallback(
    async (name: string, email: string, password: string, mobile?: string) => {
      const data = await apiRequest<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, mobile: mobile?.trim() || '', password }),
      });
      applySession(data.token, data.user);
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // clear local session regardless
    }
    setInitialBootstrap(null);
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async (patch: { name?: string; mobile?: string; theme?: 'light' | 'dark' }) => {
      const data = await apiRequest<{ user: User }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setUser(data.user);
      if (patch.theme) {
        setTheme(patch.theme);
      }
    },
    []
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (user) {
        apiRequest('/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ theme: next }),
        }).catch(() => {});
      }
      return next;
    });
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        theme,
        restoring,
        initialBootstrap,
        clearInitialBootstrap,
        login,
        register,
        logout,
        toggleTheme,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
