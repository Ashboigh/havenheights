import { Client } from 'pg';

import { loadRootEnv } from './load-env';

/**
 * Cluster-level bootstrap for the runtime database role (P0-21).
 *
 * The application connects as `stayhub_app`, a non-owner role, so Row Level
 * Security cannot be bypassed. This role is cluster-wide, which is why it is
 * created here rather than in a database migration: migrations are per
 * database, roles are not.
 *
 * Run with `pnpm db:bootstrap` using the schema owner/migrator connection
 * (`MIGRATION_DATABASE_URL`). The command is idempotent.
 */

export const APP_ROLE = 'stayhub_app';
export const DEFAULT_APP_PASSWORD = 'stayhub_app';

export interface EnsureAppRoleOptions {
  connectionString: string;
  role?: string;
  password?: string;
  logger?: (message: string) => void;
}

export async function ensureAppRole(options: EnsureAppRoleOptions): Promise<void> {
  const role = options.role ?? APP_ROLE;
  const password = options.password ?? DEFAULT_APP_PASSWORD;
  const log = options.logger ?? (() => undefined);
  const client = new Client({ connectionString: options.connectionString });

  await client.connect();

  try {
    // Serialize bootstrap across processes/tests on the same cluster.
    await client.query("SELECT pg_advisory_lock(hashtext('stayhub:bootstrap_app_role'))");
    const { rows } = await client.query<{ exists: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS exists',
      [role],
    );

    const identifier = client.escapeIdentifier(role);

    if (!rows[0]?.exists) {
      try {
        await client.query(
          `CREATE ROLE ${identifier} LOGIN PASSWORD ${client.escapeLiteral(password)} NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`,
        );
        log(`created role ${role}`);
      } catch (error) {
        // Two processes may bootstrap the same cluster at once.
        if ((error as { code?: string }).code !== '42710') {
          throw error;
        }
      }
    }

    // Never silently leave the runtime role able to bypass RLS.
    await client.query(`ALTER ROLE ${identifier} NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`);
    log(`role ${role} ready`);
  } finally {
    await client
      .query("SELECT pg_advisory_unlock(hashtext('stayhub:bootstrap_app_role'))")
      .catch(() => undefined);
    await client.end();
  }
}

async function main(): Promise<void> {
  loadRootEnv();

  const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    console.error(
      '[db] MIGRATION_DATABASE_URL (or DATABASE_URL) is not set. Copy .env.example to .env and start the local stack.',
    );
    process.exitCode = 1;
    return;
  }

  await ensureAppRole({
    connectionString,
    password: process.env.APP_DATABASE_PASSWORD ?? DEFAULT_APP_PASSWORD,
    logger: (message) => console.log(`[db] ${message}`),
  });

  console.log('[db] bootstrap complete');
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(`[db] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
