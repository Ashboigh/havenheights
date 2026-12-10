/**
 * Auth types shared by the controller, guard and service (P0-30).
 */

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

/** Populated on the request by `JwtAuthGuard` after token and session checks. */
export interface AuthContext {
  userId: string;
  tenantId: string;
  sessionId: string;
  twoFactorVerified: boolean;
}

/** Minimal request shape we need; avoids depending on Express types directly. */
export interface RequestWithAuth {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
  auth?: AuthContext;
}

export interface PublicUser {
  id: string;
  tenantId: string;
  email: string | null;
  name: string;
  kind: string;
  status: string;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshExpiresAt: Date;
  sessionId: string;
  user: PublicUser;
}

export interface SessionSummary {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: Date;
  expiresAt: Date;
  current: boolean;
}
