import { hash, verify } from '@node-rs/argon2';
import type { Algorithm } from '@node-rs/argon2';

/**
 * Password hashing for the platform (docs/09: Argon2id).
 *
 * Parameters follow the OWASP minimum for Argon2id: 19 MiB, 2 iterations and
 * one lane. `@node-rs/argon2` is a N-API binding, so it works on the Node
 * versions we support without a compiler on deploy.
 */
const ARGON2ID = 2 as Algorithm;

const ARGON2_OPTIONS = {
  algorithm: ARGON2ID,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password, ARGON2_OPTIONS);
}
