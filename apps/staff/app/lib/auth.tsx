'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { ApiRequestError, apiRequest } from './api';
import { clearSession, loadSession, saveSession } from './session';
import type { AuthState, AuthUser, SessionTokens } from './session';

interface LoginResponse {
  access_token: string;
  refresh_token: string;
  user: { id: string; email: string | null; name: string; kind: string; tenant_id: string };
}

interface MeResponse {
  user: { id: string; email: string | null; name: string; kind: string; tenant_id: string };
  two_factor: { enrolled: boolean; enforced: boolean; verified: boolean };
  permissions?: string[];
}

interface AuthContextValue {
  state: AuthState | null;
  loading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  verifyTwoFactor: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toUser(user: LoginResponse['user']): AuthUser {
  return { id: user.id, email: user.email, name: user.name, kind: user.kind };
}

function tokensFromLogin(res: LoginResponse): SessionTokens {
  return { accessToken: res.access_token, refreshToken: res.refresh_token };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshMe = useCallback(async () => {
    const current = loadSession();
    if (!current?.tokens) {
      setState(null);
      setLoading(false);
      return;
    }

    try {
      const me = await apiRequest<MeResponse>('/auth/me', { token: current.tokens.accessToken });
      const next: AuthState = {
        user: toUser(me.user),
        tokens: current.tokens,
        twoFactorRequired: me.two_factor.enforced && !me.two_factor.verified,
        permissions: me.permissions ?? [],
      };
      saveSession(next);
      setState(next);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        clearSession();
        setState(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (email: string, password: string) => {
    setError(null);
    const tenantId = process.env.NEXT_PUBLIC_TENANT_ID ?? '01900000-0000-7000-8000-000000000001';
    const res = await apiRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { tenant_id: tenantId, email, password },
    });
    const tokens = tokensFromLogin(res);
    const me = await apiRequest<MeResponse>('/auth/me', { token: tokens.accessToken });
    const next: AuthState = {
      user: toUser(res.user),
      tokens,
      twoFactorRequired: me.two_factor.enforced && !me.two_factor.verified,
      permissions: me.permissions ?? [],
    };
    saveSession(next);
    setState(next);
  }, []);

  const verifyTwoFactor = useCallback(async (code: string) => {
    setError(null);
    const current = loadSession();
    if (!current?.tokens) throw new Error('No active session.');
    await apiRequest('/auth/2fa/verify', {
      method: 'POST',
      token: current.tokens.accessToken,
      body: code.includes('-') ? { recoveryCode: code } : { code },
    });
    const me = await apiRequest<MeResponse>('/auth/me', { token: current.tokens.accessToken });
    const next: AuthState = {
      user: toUser(me.user),
      tokens: current.tokens,
      twoFactorRequired: me.two_factor.enforced && !me.two_factor.verified,
      permissions: me.permissions ?? [],
    };
    saveSession(next);
    setState(next);
  }, []);

  const logout = useCallback(async () => {
    const current = loadSession();
    if (current?.tokens) {
      try {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: { refreshToken: current.tokens.refreshToken },
        });
      } catch {
        // local logout still proceeds
      }
    }
    clearSession();
    setState(null);
  }, []);

  const value = useMemo(
    () => ({ state, loading, error, login, verifyTwoFactor, logout, refreshMe }),
    [state, loading, error, login, verifyTwoFactor, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
