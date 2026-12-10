import { describe, expect, it } from 'vitest';

import {
  formatRefreshToken,
  generateRefreshSecret,
  hashRefreshSecret,
  parseRefreshToken,
  refreshHashesMatch,
} from './refresh-token';

const TENANT_ID = '01900000-0000-7000-8000-000000000001';
const SESSION_ID = '01900000-0000-7000-8000-000000000002';

describe('refresh tokens', () => {
  it('round-trips a formatted token', () => {
    const secret = generateRefreshSecret();
    const token = formatRefreshToken({ tenantId: TENANT_ID, sessionId: SESSION_ID, secret });
    const parsed = parseRefreshToken(token);

    expect(parsed).toEqual({ tenantId: TENANT_ID, sessionId: SESSION_ID, secret });
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('rejects malformed or tampered tokens', () => {
    const secret = generateRefreshSecret();
    const token = formatRefreshToken({ tenantId: TENANT_ID, sessionId: SESSION_ID, secret });

    expect(parseRefreshToken('')).toBeNull();
    expect(parseRefreshToken('garbage')).toBeNull();
    expect(parseRefreshToken(`v2.${TENANT_ID}.${SESSION_ID}.${secret}`)).toBeNull();
    expect(parseRefreshToken(`v1.not-a-uuid.${SESSION_ID}.${secret}`)).toBeNull();
    expect(parseRefreshToken(`v1.${TENANT_ID}.${SESSION_ID}.short`)).toBeNull();
    expect(parseRefreshToken(`${token}.extra`)).toBeNull();
  });

  it('hashes secrets and compares in constant shape', () => {
    const secret = generateRefreshSecret();
    const hash = hashRefreshSecret(secret);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashRefreshSecret(secret)).toBe(hash);
    expect(refreshHashesMatch(hash, hashRefreshSecret(secret))).toBe(true);
    expect(refreshHashesMatch(hash, hashRefreshSecret(generateRefreshSecret()))).toBe(false);
  });
});
