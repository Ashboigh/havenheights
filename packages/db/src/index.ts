/**
 * Database package surface.
 *
 * - `createDbClient` returns a typed Prisma client (ADR-013).
 * - `withTenant` scopes a transaction to a tenant for Row Level Security (P0-21).
 * - SQL migrations live in `packages/db/migrations`; run them with
 *   `pnpm db:migrate` from the repository root.
 */

export { createDbClient, withTenant } from './client';
export type { DbTransaction, PrismaClient } from './client';
