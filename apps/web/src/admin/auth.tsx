import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createRequester, expectShape, type Requester } from './api';
import { userSchema, type AuthUser } from './types';
import { z } from 'zod';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  status: Status;
  user: AuthUser | null;
  api: Requester;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const userEnvelope = z.object({ user: userSchema });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  // If the server ever says the session is over, the screens react at once
  const api = useMemo(
    () =>
      createRequester(() => {
        setUser(null);
        setStatus('signedOut');
      }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    api('GET', '/auth/me')
      .then((data) => {
        if (cancelled) return;
        setUser(expectShape(userEnvelope, data).user);
        setStatus('signedIn');
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
        setStatus('signedOut');
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      api,
      async signIn(email, password) {
        const data = await api('POST', '/auth/login', { email, password });
        setUser(expectShape(userEnvelope, data).user);
        setStatus('signedIn');
      },
      async signOut() {
        try {
          await api('POST', '/auth/logout');
        } catch {
          // We still leave the admin area. If the server could not be reached, the session simply expires on its own.
        }
        setUser(null);
        setStatus('signedOut');
      },
    }),
    [status, user, api],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}