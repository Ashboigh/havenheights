import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient, type Prisma } from './generated/prisma/client';

export type { PrismaClient } from './generated/prisma/client';
export type DbTransaction = Prisma.TransactionClient;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

/**
 * Run `fn` in a transaction scoped to one tenant (P0-21).
 *
 * The value is applied with `set_config(..., true)`, so it is local to the
 * transaction and pooled connections cannot leak it into another request. The
 * database role must be the non-owner application role; otherwise Row Level
 * Security is bypassed.
 */
export async function withTenant<T>(
  client: PrismaClient,
  tenantId: string,
  fn: (tx: DbTransaction) => Promise<T>,
): Promise<T> {
  if (!UUID_PATTERN.test(tenantId)) {
    throw new Error(`Invalid tenant id: expected a UUID, received "${tenantId}".`);
  }

  return client.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
  });
}
