import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ensureAppRole } from './bootstrap';
import { createDbClient, type PrismaClient } from './client';
import { loadRootEnv } from './load-env';
import { migrate } from './migrate';
import { verifyPassword } from './password';
import { seed } from './seed';
import { SEED_ROLES } from './seed-data';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const databaseName = `stayhub_seed_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const migrationsDir = resolve(process.cwd(), 'packages/db/migrations');
const adminPassword = 'SeedPassword!123';

function connectionStringFor(name: string): string {
  const url = new URL(adminConnectionString);
  url.pathname = `/${name}`;
  return url.toString();
}

const testConnectionString = connectionStringFor(databaseName);

let prisma: PrismaClient | undefined;

beforeAll(async () => {
  await ensureAppRole({ connectionString: adminConnectionString });

  const admin = new Client({ connectionString: adminConnectionString });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await admin.end();
  }

  await migrate({ connectionString: testConnectionString, migrationsDir });
  prisma = createDbClient(testConnectionString);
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

async function withOwner(run: (client: Client) => Promise<void>): Promise<void> {
  const client = new Client({ connectionString: testConnectionString });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
}

describe('seed', () => {
  it('creates the tenant, company, roles and admin on an empty database', async () => {
    const result = await seed(prisma!, { adminPassword });

    expect(result.tenantName).toBe('Stayhub');
    expect(result.adminEmail).toBe('admin@stayhub.local');
    expect(result.roles).toBe(SEED_ROLES.length);

    await withOwner(async (client) => {
      const counts = await client.query<{
        tenants: string;
        companies: string;
        users: string;
        roles: string;
        assignments: string;
      }>(
        `SELECT
           (SELECT count(*) FROM tenants)::text AS tenants,
           (SELECT count(*) FROM companies)::text AS companies,
           (SELECT count(*) FROM users)::text AS users,
           (SELECT count(*) FROM roles)::text AS roles,
           (SELECT count(*) FROM role_assignments)::text AS assignments`,
      );

      expect(counts.rows[0]).toEqual({
        tenants: '1',
        companies: '1',
        users: '1',
        roles: String(SEED_ROLES.length),
        assignments: '1',
      });
    });
  }, 30_000);

  it('stores an Argon2id hash that verifies the configured password', async () => {
    await withOwner(async (client) => {
      const { rows } = await client.query<{ password_hash: string; kind: string }>(
        'SELECT password_hash, kind FROM users WHERE id = $1',
        ['01900000-0000-7000-8000-000000000003'],
      );

      expect(rows[0]?.kind).toBe('staff');
      expect(rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
      await expect(verifyPassword(rows[0]!.password_hash, adminPassword)).resolves.toBe(true);
      await expect(verifyPassword(rows[0]!.password_hash, 'wrong-password')).resolves.toBe(false);
    });
  });

  it('creates the documented roles and assigns Super Admin to the admin user', async () => {
    await withOwner(async (client) => {
      const { rows } = await client.query<{ name: string; permissions: string[] }>(
        'SELECT name, permissions FROM roles ORDER BY name',
      );

      expect(rows.map((row) => row.name)).toEqual(SEED_ROLES.map((role) => role.name).sort());
      expect(rows.find((row) => row.name === 'Super Admin')?.permissions).toEqual(
        expect.arrayContaining(['booking:create', 'ledger:adjust', 'user:manage', 'audit:read']),
      );
      expect(rows.find((row) => row.name === 'Auditor')?.permissions).toEqual(
        expect.not.arrayContaining(['booking:create']),
      );

      const assignment = await client.query<{
        role: string;
        scope_type: string;
        scope_id: string | null;
      }>(
        `SELECT r.name AS role, ra.scope_type, ra.scope_id
           FROM role_assignments ra
           JOIN roles r ON r.id = ra.role_id
          WHERE ra.user_id = $1`,
        ['01900000-0000-7000-8000-000000000003'],
      );

      expect(assignment.rows).toEqual([{ role: 'Super Admin', scope_type: 'all', scope_id: null }]);
    });
  });

  it('is idempotent: re-running does not duplicate rows or reset the password', async () => {
    let firstHash = '';

    await withOwner(async (client) => {
      const { rows } = await client.query<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE id = $1',
        ['01900000-0000-7000-8000-000000000003'],
      );
      firstHash = rows[0]!.password_hash;
    });

    const first = await seed(prisma!, { adminPassword });
    const second = await seed(prisma!, { adminPassword });

    expect(first).toEqual(second);

    await withOwner(async (client) => {
      const counts = await client.query<{ tenants: string; roles: string; assignments: string }>(
        `SELECT
           (SELECT count(*) FROM tenants)::text AS tenants,
           (SELECT count(*) FROM roles)::text AS roles,
           (SELECT count(*) FROM role_assignments)::text AS assignments`,
      );
      expect(counts.rows[0]).toEqual({
        tenants: '1',
        roles: String(SEED_ROLES.length),
        assignments: '1',
      });

      const { rows } = await client.query<{ password_hash: string }>(
        'SELECT password_hash FROM users WHERE id = $1',
        ['01900000-0000-7000-8000-000000000003'],
      );
      expect(rows[0]?.password_hash).toBe(firstHash);
    });
  }, 30_000);
});
