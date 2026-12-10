import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

/**
 * Field-level encryption for TOTP secrets (P0-31, docs/09: AES-256-GCM).
 *
 * The key comes from validated config (in production it is injected from the
 * secrets manager / a KMS-derived key). The output is iv + tag + ciphertext so
 * it can be stored in a single bytea column.
 */
export function encryptSecret(plaintext: Uint8Array, key: Buffer): Buffer {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return Buffer.concat([iv, tag, ciphertext]);
}

export function decryptSecret(payload: Uint8Array, key: Buffer): Buffer {
  const data = Buffer.from(payload);

  if (data.length < IV_BYTES + 16) {
    throw new Error('Encrypted secret is malformed.');
  }

  const iv = data.subarray(0, IV_BYTES);
  const tag = data.subarray(IV_BYTES, IV_BYTES + 16);
  const ciphertext = data.subarray(IV_BYTES + 16);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/** SHA-256 hex digest for high-entropy recovery codes (same pattern as refresh tokens). */
export function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(normaliseRecoveryCode(code)).digest('hex');
}

export function normaliseRecoveryCode(code: string): string {
  return code
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}
