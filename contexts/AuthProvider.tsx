import React, { useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { AuthContext } from './AuthContext';
import type { AuthUser } from '../types';

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  // Keep signed session token strictly in memory (never in localStorage or sessionStorage)
  const authTokenRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    // Remove any legacy localStorage session from older versions
    try {
      localStorage.removeItem('bhamini_session');
    } catch {
      // Ignore storage access restrictions
    }

    const restoreSession = async () => {
      try {
        const res = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          if (data?.authenticated && data?.user) {
            authTokenRef.current = typeof data.token === 'string' ? data.token : null;
            setUser(data.user as AuthUser);
          } else {
            authTokenRef.current = null;
            setUser(null);
          }
        }
      } catch (err) {
        console.error('Session verification failed:', err);
      } finally {
        if (active) setLoading(false);
      }
    };

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (usernameInput: string, passwordInput: string): Promise<boolean> => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput.trim(),
        }),
      });

      if (!response.ok) {
        return false;
      }

      const data = await response.json();
      if (data?.success && data?.user) {
        authTokenRef.current = typeof data.token === 'string' ? data.token : null;
        setUser(data.user as AuthUser);
        return true;
      }

      return false;
    } catch (err) {
      console.error('Auth connection error:', err);
      return false;
    }
  }, []);

  const logout = useCallback(() => {
    authTokenRef.current = null;
    setUser(null);
    try {
      localStorage.removeItem('bhamini_session');
    } catch {
      // Ignore
    }
    fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
    }).catch(() => {
      // Ignore network errors on logout cleanup
    });
  }, []);

  const registerUser = useCallback(async (): Promise<boolean> => {
    return false;
  }, []);

  const getAllUsers = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (authTokenRef.current) {
        headers['Authorization'] = `Bearer ${authTokenRef.current}`;
      }
      const response = await fetch('/api/auth/users', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers,
      });
      if (!response.ok) return [];
      const data = await response.json();
      if (data?.success && Array.isArray(data.users)) {
        return data.users.map((u: any) => ({
          username: String(u.username || ''),
          role: String(u.role || 'field').toLowerCase().trim(),
        }));
      }
      return [];
    } catch {
      return [];
    }
  }, []);

  const getAuthToken = useCallback(() => authTokenRef.current, []);

  const value = { user, login, logout, getAllUsers, registerUser, getAuthToken };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
