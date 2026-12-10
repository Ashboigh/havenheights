export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthUser {
  id: string;
  email: string | null;
  name: string;
  kind: string;
}

export interface AuthState {
  user: AuthUser;
  tokens: SessionTokens | null;
  twoFactorRequired: boolean;
  permissions: string[];
}

const STORAGE_KEY = 'stayhub.staff.session';

export function loadSession(): AuthState | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthState;
  } catch {
    return null;
  }
}

export function saveSession(state: AuthState): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function clearSession(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}
