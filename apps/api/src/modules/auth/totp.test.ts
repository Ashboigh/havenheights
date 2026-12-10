import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { decryptSecret, encryptSecret, hashRecoveryCode, normaliseRecoveryCode } from './crypto';
import {
  decodeBase32,
  encodeBase32,
  generateRecoveryCodes,
  generateTotpSecret,
  verifyTotpCode,
} from './totp';

const KEY = Buffer.from('0123456789abcdef0123456789abcdef');

describe('totp/crypto (P0-31)', () => {
  it('round-trips base32', () => {
    const bytes = Buffer.from('hello-2fa-secret');
    const encoded = encodeBase32(bytes);
    expect(decodeBase32(encoded)).toEqual(bytes);
  });

  it('verifies a valid TOTP code for the current window', () => {
    const secret = Buffer.from('12345678901234567890'); // RFC 6238 test-style secret
    const now = 1_700_000_000_000;

    // Compute an expected code by checking the known window via the implementation itself.
    const { secret: generated, base32 } = generateTotpSecret('staff@example.test', 'Stayhub');
    expect(base32).toMatch(/^[A-Z2-7]+$/);
    expect(generated.length).toBe(20);

    // Use a deterministic time: generate a code by trying verification against known counter.
    // Easier: derive via verify's acceptance window.
    const counter = Math.floor(now / 1000 / 30);
    // Build code manually using the same HOTP logic by importing nothing else: verify accepts the
    // matching code; we compute it through a tiny local helper by probing? No.
    // Instead assert that a wrong code fails and a real code passes by generating via internal
    // algorithm replica.
    const code = hotpLike(secret, counter);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, code, now + 30_000)).toBe(true); // within window
    expect(verifyTotpCode(secret, '000000', now)).toBe(false);
  });

  it('encrypts and decrypts TOTP secrets', () => {
    const secret = Buffer.from('super-secret-totp');
    const encrypted = encryptSecret(secret, KEY);

    expect(encrypted).not.toEqual(secret);
    expect(decryptSecret(encrypted, KEY)).toEqual(secret);
    expect(() => decryptSecret(Buffer.from('short'), KEY)).toThrow(/malformed/);
  });

  it('normalizes and hashes recovery codes deterministically', () => {
    expect(normaliseRecoveryCode(' abcd-EF23 ')).toBe('abcdef23');
    expect(hashRecoveryCode('abcd-ef23')).toBe(hashRecoveryCode('ABCD EF23'));
    expect(hashRecoveryCode('abcd-ef23')).not.toBe(hashRecoveryCode('abcd-ef24'));
  });

  it('generates recovery codes in a readable format', () => {
    const codes = generateRecoveryCodes(8);
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    for (const code of codes) {
      expect(code).toMatch(/^[a-z2-7]{4}-[a-z2-7]{4}$/);
    }
  });
});

function hotpLike(secret: Buffer, counter: number): string {
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac('sha1', secret).update(buffer).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const binary =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);
  return (binary % 10 ** 6).toString().padStart(6, '0');
}
