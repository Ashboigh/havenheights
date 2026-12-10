import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Opaque refresh tokens (P0-30).
 *
 * Format: `v1.<tenant_id>.<session_id>.<secret>`. The tenant and session ids
 * let the API open the right RLS-scoped transaction and find the session, while
 * the random secret is the actual credential. Only its SHA-256 hash is stored
 * (docs/09), so a database leak does not expose usable refresh tokens.
 *
 * Rotating the secret on every refresh means an old token no longer matches
 * `sessions.refresh_hash`; presenting one is treated as reuse and revokes the
 * whole session.
 */

const VERSION = 'v1';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface RefreshTokenParts {
  tenantId: string;
  sessionId: string;
  secret: string;
}

export function generateRefreshSecret(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

export function formatRefreshToken(parts: RefreshTokenParts): string {
  return `${VERSION}.${parts.tenantId}.${parts.sessionId}.${parts.secret}`;
}

export function parseRefreshToken(token: string): RefreshTokenParts | null {
  const segments = token.split('.');
  if (segments.length !== 4) {
    return null;
  }

  const [version, tenantId, sessionId, secret] = segments;

  if (
    version !== VERSION ||
    !tenantId ||
    !sessionId ||
    !secret ||
    !UUID_PATTERN.test(tenantId) ||
    !UUID_PATTERN.test(sessionId) ||
    !SECRET_PATTERN.test(secret)
  ) {
    return null;
  }

  return { tenantId, sessionId, secret };
}

/** Constant-time comparison of two stored hashes. */
export function refreshHashesMatch(stored: string, presented: string): boolean {
  const expected = Buffer.from(stored, 'utf8');
  const actual = Buffer.from(presented, 'utf8');

  if (expected.length !== actual.length) {
    return false;
  }

  return timingSafeEqual(expected, actual);
}
