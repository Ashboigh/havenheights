import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from './generated/prisma/client';

export type { PrismaClient } from './generated/prisma/client';

/**
 * Create one Prisma client for a connection string. Callers own the lifecycle
 * and must call `$disconnect()` when the process or test is done.
 *
 * Prisma 7 is Rust-free and talks to Postgres through a driver adapter
 * (node-postgres here), which also keeps one connection method across the API
 * and the migration runner.
 */
export function createDbClient(databaseUrl: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString: databaseUrl });
  return new PrismaClient({ adapter });
}
