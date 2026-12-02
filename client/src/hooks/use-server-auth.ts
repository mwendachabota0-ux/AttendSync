import { useState, useCallback, useEffect } from 'react';

interface AuthToken {
  token: string;
  expiresAt: number;
}

interface User {
  id: string;
  username: string;
}

const TOKEN_KEY = 'attend_sync_auth_token';
const USER_KEY = 'attend_sync_user';

export function useServerAuth() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Load token from sessionStorage on mount
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(TOKEN_KEY);
      const storedUser = sessionStorage.getItem(USER_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        if (data.expiresAt > Date.now()) {
          setToken(data.token);
          setIsAuthenticated(true);
          if (storedUser) setUser(JSON.parse(storedUser));
        } else {
          sessionStorage.removeItem(TOKEN_KEY);
          sessionStorage.removeItem(USER_KEY);
          setIsAuthenticated(false);
        }
      }
    } catch {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Login failed' }));
        throw new Error(errorData.error || 'Login failed');
      }

      const data = await response.json();
      const authData: AuthToken = {
        token: data.token,
        expiresAt: Date.now() + 2 * 60 * 60 * 1000 // 2 hours
      };

      sessionStorage.setItem(TOKEN_KEY, JSON.stringify(authData));
      sessionStorage.setItem(USER_KEY, JSON.stringify({ id: data.id, username: data.username }));

      setToken(authData.token);
      setIsAuthenticated(true);
      setUser({ id: data.id, username: data.username });
      console.log('✅ Login successful, isAuthenticated set to true');
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (username: string, password: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Registration failed' }));
        throw new Error(errorData.error || 'Registration failed');
      }

      return await response.json();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
  }, []);

  const getAuthHeader = useCallback(() => {
    if (!token) return {};
    return { 'Authorization': `Bearer ${token}` };
  }, [token]);

  return {
    token,
    user,
    isAuthenticated,
    isLoading,
    error,
    login,
    register,
    logout,
    getAuthHeader
  };
}
