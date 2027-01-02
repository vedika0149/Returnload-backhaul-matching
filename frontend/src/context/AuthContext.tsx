import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import * as authApi from '../api/authApi';
import { User, UserRole } from '../types/api';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (input: authApi.LoginInput) => Promise<User>;
  signup: (input: authApi.SignupInput) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getHomeRouteForRole(role: UserRole): string {
  switch (role) {
    case 'DRIVER':
      return '/driver';
    case 'BUSINESS':
      return '/business';
    case 'ADMIN':
      return '/admin';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authApi
      .fetchCurrentUser()
      .then((currentUser) => setUser(currentUser))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (input: authApi.LoginInput) => {
    const loggedIn = await authApi.login(input);
    setUser(loggedIn);
    return loggedIn;
  }, []);

  const signup = useCallback(async (input: authApi.SignupInput) => {
    const created = await authApi.signup(input);
    setUser(created);
    return created;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
