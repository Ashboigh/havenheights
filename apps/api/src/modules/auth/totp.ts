import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Minimal TOTP (RFC 6238) for staff 2FA (P0-31).
 *
 * Defaults: 20-byte secret, SHA-1, 6 digits, 30-second step. SHA-1 is the
 * widest-compatible TOTP default and is acceptable here because the secret is
 * random and server-side (not a password hash).
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const DEFAULT_STEP_SECONDS = 30;
const DEFAULT_DIGITS = 6;
const DEFAULT_WINDOW = 1; // accept previous/current/next step

export interface TotpSecret {
  secret: Buffer;
  base32: string;
  otpauthUrl: string;
}

export function generateTotpSecret(accountName: string, issuer = 'Stayhub'): TotpSecret {
  const secret = randomBytes(20);
  const base32 = encodeBase32(secret);
  const label = encodeURIComponent(`${issuer}:${accountName}`);
  const params = new URLSearchParams({
    secret: base32,
    issuer,
    algorithm: 'SHA1',
    digits: String(DEFAULT_DIGITS),
    period: String(DEFAULT_STEP_SECONDS),
  });

  return {
    secret,
    base32,
    otpauthUrl: `otpauth://totp/${label}?${params.toString()}`,
  };
}

export function verifyTotpCode(
  secret: Buffer,
  code: string,
  now = Date.now(),
  window = DEFAULT_WINDOW,
): boolean {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return false;
  }

  const counter = Math.floor(now / 1000 / DEFAULT_STEP_SECONDS);

  for (let offset = -window; offset <= window; offset += 1) {
    const expected = hotp(secret, counter + offset, DEFAULT_DIGITS);
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))) {
      return true;
    }
  }

  return false;
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    // 40 bits of entropy, rendered as 8 base32 chars in two groups.
    const raw = encodeBase32(randomBytes(5)).slice(0, 8).toLowerCase();
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

function hotp(secret: Buffer, counter: number, digits: number): string {
  const buffer = Buffer.alloc(8);
  // Write counter as big-endian 64-bit integer.
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  buffer.writeUInt32BE(high, 0);
  buffer.writeUInt32BE(low, 4);

  const hmac = createHmac('sha1', secret).update(buffer).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const binary =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);

  const value = binary % 10 ** digits;
  return value.toString().padStart(digits, '0');
}

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31] ?? '';
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31] ?? '';
  }

  return output;
}

export function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(out);
}
