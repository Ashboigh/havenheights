import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDbClient, type PrismaClient } from './client';
import { getMigrationStatus, migrate } from './migrate';

const rootEnv = resolve(process.cwd(), '.env');
if (!globalThis.process.env.DATABASE_URL && existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const adminConnectionString =
  process.env.DATABASE_URL ?? 'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const databaseName = `stayhub_test_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const migrationsDir = resolve(process.cwd(), 'packages/db/migrations');

function connectionStringFor(name: string): string {
  const url = new URL(adminConnectionString);
  url.pathname = `/${name}`;
  return url.toString();
}

const testConnectionString = connectionStringFor(databaseName);

let prisma: PrismaClient | undefined;

beforeAll(async () => {
  const admin = new Client({ connectionString: adminConnectionString });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await admin.end();
  }

  await migrate({ connectionString: testConnectionString, migrationsDir });
}, 30_000);

afterAll(async () => {
  await prisma?.$disconnect();

  const admin = new Client({ connectionString: adminConnectionString });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  } finally {
    await admin.end();
  }
}, 30_000);

async function withClient(run: (client: Client) => Promise<void>): Promise<void> {
  const client = new Client({ connectionString: testConnectionString });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
}

async function tableColumns(client: Client, table: string): Promise<Map<string, string>> {
  const { rows } = await client.query<{
    column_name: string;
    data_type: string;
    udt_name: string;
  }>(
    `SELECT column_name, data_type, udt_name
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  );

  return new Map(
    rows.map((row) => {
      const type =
        row.data_type === 'USER-DEFINED' || row.data_type === 'ARRAY'
          ? row.udt_name
          : row.data_type;
      return [row.column_name, type];
    }),
  );
}

describe('migrations', () => {
  it('apply on an empty database and re-running is a no-op', async () => {
    const appliedAgain = await migrate({
      connectionString: testConnectionString,
      migrationsDir,
    });
    expect(appliedAgain).toEqual([]);

    const status = await getMigrationStatus({
      connectionString: testConnectionString,
      migrationsDir,
    });
    expect(status.applied.map((migration) => migration.version)).toEqual(['0001']);
    expect(status.pending).toEqual([]);
  }, 30_000);

  it('create the Phase 0 tables from docs/04', async () => {
    await withClient(async (client) => {
      const { rows } = await client.query<{ table_name: string }>(
        `SELECT table_name
           FROM information_schema.tables
          WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
      );
      const tables = rows.map((row) => row.table_name);

      expect(tables).toEqual(
        expect.arrayContaining([
          'tenants',
          'companies',
          'users',
          'roles',
          'role_assignments',
          'sessions',
          'audit_logs',
          'outbox',
          'idempotency_keys',
          'settings',
          'schema_migrations',
        ]),
      );
    });
  });

  it('match the documented column shapes', async () => {
    await withClient(async (client) => {
      const tenants = await tableColumns(client, 'tenants');
      expect(tenants.get('id')).toBe('uuid');
      expect(tenants.get('name')).toBe('text');
      expect(tenants.get('created_at')).toBe('timestamp with time zone');

      const users = await tableColumns(client, 'users');
      expect(users.get('email')).toBe('citext');
      expect(users.get('kind')).toBe('text');
      expect(users.get('totp_secret_enc')).toBe('bytea');
      expect(users.get('last_login_at')).toBe('timestamp with time zone');

      const roles = await tableColumns(client, 'roles');
      expect(roles.get('permissions')).toBe('_text');
      expect(roles.get('max_discount_pct')).toBe('numeric');
      expect(roles.get('max_refund_minor')).toBe('bigint');

      const sessions = await tableColumns(client, 'sessions');
      expect(sessions.get('ip')).toBe('inet');
      expect(sessions.get('refresh_hash')).toBe('text');

      const idempotency = await tableColumns(client, 'idempotency_keys');
      expect(idempotency.get('response')).toBe('jsonb');
      expect(idempotency.get('status_code')).toBe('integer');

      const settings = await tableColumns(client, 'settings');
      expect(settings.get('value')).toBe('jsonb');
    });
  });

  it('install the required PostgreSQL extensions', async () => {
    await withClient(async (client) => {
      const { rows } = await client.query<{ extname: string }>('SELECT extname FROM pg_extension');
      const extensions = rows.map((row) => row.extname);

      expect(extensions).toEqual(expect.arrayContaining(['btree_gist', 'pgcrypto', 'citext']));
    });
  });

  it('enforce tenant uniqueness and primary keys', async () => {
    await withClient(async (client) => {
      const tenantId = randomUUID();
      await client.query('INSERT INTO tenants (id, name) VALUES ($1, $2)', [
        tenantId,
        'Test tenant',
      ]);

      await client.query(
        `INSERT INTO users (id, tenant_id, email, name, kind)
         VALUES ($1, $2, $3, $4, 'staff')`,
        [randomUUID(), tenantId, 'manager@example.test', 'Manager'],
      );

      await expect(
        client.query(
          `INSERT INTO users (id, tenant_id, email, name, kind)
           VALUES ($1, $2, $3, $4, 'staff')`,
          [randomUUID(), tenantId, 'MANAGER@example.test', 'Duplicate email'],
        ),
      ).rejects.toMatchObject({ code: '23505' });

      await client.query(
        `INSERT INTO idempotency_keys (tenant_id, key, request_hash)
         VALUES ($1, 'booking-create-1', 'hash')`,
        [tenantId],
      );

      await expect(
        client.query(
          `INSERT INTO idempotency_keys (tenant_id, key, request_hash)
           VALUES ($1, 'booking-create-1', 'other-hash')`,
          [tenantId],
        ),
      ).rejects.toMatchObject({ code: '23505' });
    });
  });

  it('refuses to run when an applied migration was edited', async () => {
    const tamperedDir = await mkdtemp(join(tmpdir(), 'stayhub-migrations-'));

    try {
      await writeFile(join(tamperedDir, '0001_base.sql'), 'SELECT 1;', 'utf8');

      await expect(
        migrate({ connectionString: testConnectionString, migrationsDir: tamperedDir }),
      ).rejects.toThrow(/was modified after it was applied/);
    } finally {
      await rm(tamperedDir, { recursive: true, force: true });
    }
  }, 30_000);
});

describe('Prisma client', () => {
  it('reads and writes the SQL schema with typed models', async () => {
    prisma = createDbClient(testConnectionString);

    const tenant = await prisma.tenant.create({
      data: {
        name: 'Prisma tenant',
        companies: { create: { legalName: 'Prisma Co' } },
      },
      include: { companies: true },
    });

    expect(tenant.id).toHaveLength(36);
    expect(tenant.id.charAt(14)).toBe('7');
    expect(tenant.companies).toHaveLength(1);

    const company = await prisma.company.findUniqueOrThrow({
      where: { id: tenant.companies[0]!.id },
    });
    expect(company.legalName).toBe('Prisma Co');
    expect(company.baseCurrency).toBe('GHS');

    await prisma.company.deleteMany({ where: { tenantId: tenant.id } });
    await prisma.tenant.delete({ where: { id: tenant.id } });
  }, 30_000);
});
