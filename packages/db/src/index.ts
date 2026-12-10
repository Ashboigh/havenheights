/**
 * Database package surface.
 *
 * - `createDbClient` returns a typed Prisma client (ADR-013).
 * - SQL migrations live in `packages/db/migrations`; run them with
 *   `pnpm db:migrate` from the repository root.
 */

export { createDbClient } from './client';
export type { PrismaClient } from './client';
