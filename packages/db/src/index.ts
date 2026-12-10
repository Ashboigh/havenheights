/**
 * Database package surface.
 *
 * - `createDbClient` returns a typed Prisma client (ADR-013).
 * - `withTenant` scopes a transaction to a tenant for Row Level Security (P0-21).
 * - `seed` loads the Phase 0 tenant, company, roles and admin (P0-22).
 * - SQL migrations live in `packages/db/migrations`; run them with
 *   `pnpm db:migrate` from the repository root.
 */

export { createDbClient, withTenant } from './client';
export type { DbTransaction, PrismaClient } from './client';
export { ensureAppRole } from './bootstrap';
export { loadMigrations, migrate } from './migrate';
export type { MigrateOptions } from './migrate';
export { loadRootEnv } from './load-env';
export { hashPassword, verifyPassword } from './password';
export { resolveSeedConfig, seed } from './seed';
export type { SeedOptions, SeedResult } from './seed';
export { ALL_PERMISSIONS, PERMISSIONS, SEED_DEFAULTS, SEED_ROLES } from './seed-data';
export type { SeedRole } from './seed-data';
