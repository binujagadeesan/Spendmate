import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../api/client.ts';
import { BootstrapResponse, User } from '../types.ts';
import {
  BackgroundThemeId,
  readStoredBgTheme,
  writeStoredBgTheme,
} from '../utils/backgroundThemes.ts';
import { getCurrentMonthStr, getLocalTodayStr } from '../utils/format.ts';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  theme: 'light' | 'dark';
  bgTheme: BackgroundThemeId;
  setBgTheme: (id: BackgroundThemeId) => void;
  restoring: boolean;
  initialBootstrap: BootstrapResponse | null;
  clearInitialBootstrap: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  toggleTheme: () => void;
  updateProfile: (patch: { name?: string; theme?: 'light' | 'dark' }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [initialBootstrap, setInitialBootstrap] = useState<BootstrapResponse | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [bgTheme, setBgThemeState] = useState<BackgroundThemeId>(readStoredBgTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-bg-theme', bgTheme);
    writeStoredBgTheme(bgTheme);
  }, [bgTheme]);

  const setBgTheme = useCallback((id: BackgroundThemeId) => {
    setBgThemeState(id);
  }, []);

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
    async (email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      applySession(data.token, data.user);
    },
    [applySession]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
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
    async (patch: { name?: string; theme?: 'light' | 'dark' }) => {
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
        bgTheme,
        setBgTheme,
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
