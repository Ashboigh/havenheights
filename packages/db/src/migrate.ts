import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { Client } from 'pg';

/**
 * Forward-only SQL migration runner (ADR-013).
 *
 * - Migrations live in packages/db/migrations as `<version>_<name>.sql`.
 * - Each migration runs in its own transaction and is recorded in
 *   `schema_migrations` together with a SHA-256 checksum.
 * - Applying is serialised with a PostgreSQL advisory lock.
 * - Re-running is a no-op; editing an applied migration is an error.
 */

const MIGRATION_LOCK_ID = '737817233';
const MIGRATION_FILENAME = /^(\d+)_([a-z0-9]+(?:[-_][a-z0-9]+)*)\.sql$/i;

export interface Migration {
  version: string;
  name: string;
  filename: string;
  sql: string;
  checksum: string;
}

export interface AppliedMigration {
  version: string;
  name: string;
  checksum: string;
  appliedAt: Date;
}

export interface MigrationStatus {
  applied: AppliedMigration[];
  pending: Migration[];
}

export interface MigrateOptions {
  connectionString: string;
  migrationsDir: string;
  logger?: (message: string) => void;
}

export function parseMigrationFilename(filename: string): { version: string; name: string } {
  const match = MIGRATION_FILENAME.exec(filename);
  const version = match?.[1];
  const name = match?.[2];

  if (!version || !name) {
    throw new Error(
      `Invalid migration filename "${filename}". Expected <version>_<name>.sql, for example 0001_base.sql.`,
    );
  }

  return { version, name };
}

export function migrationChecksum(sql: string): string {
  return createHash('sha256').update(sql, 'utf8').digest('hex');
}

export async function loadMigrations(migrationsDir: string): Promise<Migration[]> {
  if (!existsSync(migrationsDir)) {
    throw new Error(`Migrations directory not found: ${migrationsDir}`);
  }

  const entries = await readdir(migrationsDir, { withFileTypes: true });
  const filenames = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort();

  const seen = new Map<string, string>();
  const migrations: Migration[] = [];

  for (const filename of filenames) {
    const { version, name } = parseMigrationFilename(filename);
    const duplicate = seen.get(version);

    if (duplicate) {
      throw new Error(`Duplicate migration version ${version}: ${duplicate} and ${filename}`);
    }
    seen.set(version, filename);

    const sql = await readFile(resolve(migrationsDir, filename), 'utf8');
    migrations.push({ version, name, filename, sql, checksum: migrationChecksum(sql) });
  }

  return migrations.sort((a, b) => compareVersions(a.version, b.version));
}

function compareVersions(a: string, b: string): number {
  return Number.parseInt(a, 10) - Number.parseInt(b, 10);
}

const CREATE_SCHEMA_MIGRATIONS = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version text PRIMARY KEY,
    name text NOT NULL,
    checksum text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  )
`;

interface AppliedRow {
  version: string;
  name: string;
  checksum: string;
  applied_at: Date;
}

async function readAppliedMigrations(client: Client): Promise<AppliedMigration[]> {
  const { rows } = await client.query<AppliedRow>(
    'SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version',
  );

  return rows.map((row) => ({
    version: row.version,
    name: row.name,
    checksum: row.checksum,
    appliedAt: row.applied_at,
  }));
}

export async function migrate(options: MigrateOptions): Promise<string[]> {
  const migrations = await loadMigrations(options.migrationsDir);
  const log = options.logger ?? (() => undefined);
  const client = new Client({ connectionString: options.connectionString });
  const appliedNow: string[] = [];

  await client.connect();

  try {
    await client.query('SELECT pg_advisory_lock($1::bigint)', [MIGRATION_LOCK_ID]);
    await client.query(CREATE_SCHEMA_MIGRATIONS);

    const applied = new Map(
      (await readAppliedMigrations(client)).map((migration) => [migration.version, migration]),
    );

    const available = new Set(migrations.map((migration) => migration.version));
    for (const recorded of applied.values()) {
      if (!available.has(recorded.version)) {
        throw new Error(
          `Database has migration ${recorded.version}_${recorded.name} but the file is missing from ${options.migrationsDir}.`,
        );
      }
    }

    for (const migration of migrations) {
      const recorded = applied.get(migration.version);

      if (recorded) {
        if (recorded.checksum !== migration.checksum) {
          throw new Error(
            `Migration ${migration.filename} was modified after it was applied. Restore the file or add a new migration.`,
          );
        }
        continue;
      }

      const newerApplied = [...applied.keys()].find(
        (version) => compareVersions(version, migration.version) > 0,
      );
      if (newerApplied) {
        throw new Error(
          `Migration ${migration.filename} is missing but ${newerApplied} is already applied. Migrations are forward-only.`,
        );
      }

      log(`applying ${migration.filename}`);
      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query(
          'INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
          [migration.version, migration.name, migration.checksum],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`Migration ${migration.filename} failed: ${reason}`, { cause: error });
      }

      applied.set(migration.version, {
        version: migration.version,
        name: migration.name,
        checksum: migration.checksum,
        appliedAt: new Date(),
      });
      appliedNow.push(migration.version);
    }

    return appliedNow;
  } finally {
    await client
      .query('SELECT pg_advisory_unlock($1::bigint)', [MIGRATION_LOCK_ID])
      .catch(() => undefined);
    await client.end();
  }
}

export async function getMigrationStatus(options: {
  connectionString: string;
  migrationsDir: string;
}): Promise<MigrationStatus> {
  const migrations = await loadMigrations(options.migrationsDir);
  const client = new Client({ connectionString: options.connectionString });

  await client.connect();

  try {
    const { rows } = await client.query<{ name: string | null }>(
      "SELECT to_regclass('public.schema_migrations')::text AS name",
    );
    const applied = rows[0]?.name ? await readAppliedMigrations(client) : [];
    const appliedVersions = new Set(applied.map((migration) => migration.version));

    return {
      applied,
      pending: migrations.filter((migration) => !appliedVersions.has(migration.version)),
    };
  } finally {
    await client.end();
  }
}

function loadRootEnv(): void {
  const candidates = [resolve(__dirname, '../../../.env'), resolve(process.cwd(), '.env')];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
  }
}

async function main(): Promise<void> {
  loadRootEnv();

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error(
      '[db] DATABASE_URL is not set. Copy .env.example to .env and start the local stack.',
    );
    process.exitCode = 1;
    return;
  }

  const migrationsDir = resolve(__dirname, '../migrations');

  if (process.argv.includes('--status')) {
    const status = await getMigrationStatus({ connectionString, migrationsDir });

    console.log(`[db] applied: ${status.applied.length}`);
    for (const migration of status.applied) {
      console.log(
        `  ${migration.version}_${migration.name} (${migration.appliedAt.toISOString()})`,
      );
    }
    console.log(`[db] pending: ${status.pending.length}`);
    for (const migration of status.pending) {
      console.log(`  ${migration.filename}`);
    }
    return;
  }

  const applied = await migrate({
    connectionString,
    migrationsDir,
    logger: (message) => console.log(`[db] ${message}`),
  });

  console.log(
    applied.length === 0
      ? '[db] already up to date'
      : `[db] applied ${applied.length} migration(s)`,
  );
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(`[db] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
