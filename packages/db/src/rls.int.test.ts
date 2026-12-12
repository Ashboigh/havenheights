import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ensureAppRole } from './bootstrap';
import { createDbClient, withTenant, type PrismaClient } from './client';
import { loadRootEnv } from './load-env';
import { migrate } from './migrate';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
// The runtime connection must use the non-owner role; otherwise RLS is bypassed
// and this suite would pass for the wrong reason. The first test asserts that.
const runtimeConnectionString = process.env.DATABASE_URL ?? adminConnectionString;
const databaseName = `stayhub_rls_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const migrationsDir = resolve(process.cwd(), 'packages/db/migrations');

function connectionStringFor(base: string, name: string): string {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}

const adminTestConnectionString = connectionStringFor(adminConnectionString, databaseName);
const appTestConnectionString = connectionStringFor(runtimeConnectionString, databaseName);

const tenantA = randomUUID();
const tenantB = randomUUID();
const userA = randomUUID();
const userB = randomUUID();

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

  await migrate({ connectionString: adminTestConnectionString, migrationsDir });

  const seed = new Client({ connectionString: adminTestConnectionString });
  await seed.connect();
  try {
    await seed.query(`INSERT INTO tenants (id, name) VALUES ($1, 'Tenant A'), ($2, 'Tenant B')`, [
      tenantA,
      tenantB,
    ]);
    await seed.query(
      `INSERT INTO users (id, tenant_id, email, name, kind)
       VALUES ($1, $2, 'a@example.test', 'User A', 'staff'),
              ($3, $4, 'b@example.test', 'User B', 'staff')`,
      [userA, tenantA, userB, tenantB],
    );
  } finally {
    await seed.end();
  }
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

/**
 * Run a query as the application role with the tenant setting applied inside a
 * transaction, exactly like the API does.
 */
async function asTenant<T>(
  tenantId: string | null,
  run: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({ connectionString: appTestConnectionString });
  await client.connect();

  try {
    await client.query('BEGIN');
    if (tenantId !== null) {
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    }
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

describe('tenant isolation (RLS)', () => {
  it('connects as a non-owner role that cannot bypass RLS', async () => {
    const identity = await asTenant(null, (client) =>
      client.query<{ current_user: string; rolsuper: boolean; rolbypassrls: boolean }>(
        `SELECT current_user, rolsuper, rolbypassrls
           FROM pg_roles
          WHERE rolname = current_user`,
      ),
    );

    const row = identity.rows[0];
    expect(row?.current_user).toBe('stayhub_app');
    expect(row?.rolsuper).toBe(false);
    expect(row?.rolbypassrls).toBe(false);
  });

  it('has a tenant policy on every Phase 0 tenant table', async () => {
    const { rows } = await asTenant(null, (client) =>
      client.query<{ tablename: string }>(
        `SELECT tablename FROM pg_policies WHERE policyname = 'tenant_isolation' ORDER BY tablename`,
      ),
    );

    expect(rows.map((row) => row.tablename)).toEqual([
      'audit_logs',
      'bookings',
      'cancellation_policies',
      'channel_conflicts',
      'channel_feeds',
      'companies',
      'disputes',
      'fees',
      'folio_items',
      'guest_consents',
      'guest_otps',
      'housekeeping_tasks',
      'guests',
      'idempotency_keys',
      'imported_events',
      'invoice_sequences',
      'invoices',
      'kpi_daily',
      'ledger_accounts',
      'ledger_entries',
      'night_audits',
      'notifications',
      'outbox',
      'payment_intents',
      'payment_schedules',
      'payments',
      'privacy_requests',
      'promo_codes',
      'properties',
      'rate_rules',
      'receipts',
      'refunds',
      'role_assignments',
      'roles',
      'sessions',
      'settings',
      'tax_rates',
      'tenants',
      'unit_blocks',
      'unit_photos',
      'units',
      'user_recovery_codes',
      'users',
      'work_orders',
    ]);
  });

  it('returns no rows when the tenant setting is missing', async () => {
    const result = await asTenant(null, async (client) => {
      const tenants = await client.query('SELECT id FROM tenants');
      const users = await client.query('SELECT id FROM users');
      return { tenants: tenants.rowCount, users: users.rowCount };
    });

    expect(result).toEqual({ tenants: 0, users: 0 });
  });

  it('shows tenant A only its own rows and tenant B only its own', async () => {
    const seenByA = await asTenant(tenantA, (client) =>
      client.query<{ id: string }>('SELECT id FROM users'),
    );
    const seenByB = await asTenant(tenantB, (client) =>
      client.query<{ id: string }>('SELECT id FROM users'),
    );

    expect(seenByA.rows.map((row) => row.id)).toEqual([userA]);
    expect(seenByB.rows.map((row) => row.id)).toEqual([userB]);

    const tenantsSeenByA = await asTenant(tenantA, (client) =>
      client.query<{ id: string }>('SELECT id FROM tenants'),
    );
    expect(tenantsSeenByA.rows.map((row) => row.id)).toEqual([tenantA]);
  });

  it('rejects an insert for another tenant', async () => {
    await asTenant(tenantA, async (client) => {
      await expect(
        client.query(
          `INSERT INTO users (id, tenant_id, email, name, kind)
           VALUES ($1, $2, 'intruder@example.test', 'Intruder', 'staff')`,
          [randomUUID(), tenantB],
        ),
      ).rejects.toMatchObject({ code: '42501' });
    });
  });

  it('cannot update or delete another tenant rows', async () => {
    const result = await asTenant(tenantA, async (client) => {
      const updated = await client.query('UPDATE users SET name = $1 WHERE id = $2', [
        'Hijacked',
        userB,
      ]);
      const deleted = await client.query('DELETE FROM users WHERE id = $1', [userB]);
      return { updated: updated.rowCount, deleted: deleted.rowCount };
    });

    expect(result).toEqual({ updated: 0, deleted: 0 });

    const check = new Client({ connectionString: adminTestConnectionString });
    await check.connect();
    try {
      const { rows } = await check.query<{ name: string }>('SELECT name FROM users WHERE id = $1', [
        userB,
      ]);
      expect(rows[0]?.name).toBe('User B');
    } finally {
      await check.end();
    }
  });

  it('keeps the audit trail append-only for the application role', async () => {
    await asTenant(tenantA, async (client) => {
      await expect(client.query('UPDATE audit_logs SET action = action')).rejects.toMatchObject({
        code: '42501',
      });
    });
  });
});

describe('withTenant', () => {
  it('scopes Prisma queries and writes to the tenant', async () => {
    prisma = createDbClient(appTestConnectionString);

    const seenByA = await withTenant(prisma, tenantA, (tx) =>
      tx.user.findMany({ select: { id: true } }),
    );
    const seenByB = await withTenant(prisma, tenantB, (tx) =>
      tx.user.findMany({ select: { id: true } }),
    );

    expect(seenByA.map((user) => user.id)).toEqual([userA]);
    expect(seenByB.map((user) => user.id)).toEqual([userB]);

    const company = await withTenant(prisma, tenantA, (tx) =>
      tx.company.create({
        data: { tenantId: tenantA, legalName: 'Tenant A Co' },
        select: { tenantId: true, legalName: true },
      }),
    );

    expect(company).toEqual({ tenantId: tenantA, legalName: 'Tenant A Co' });
  }, 30_000);

  it('rejects a malformed tenant id before touching the database', async () => {
    const client = createDbClient(appTestConnectionString);

    try {
      await expect(withTenant(client, 'not-a-uuid', async () => undefined)).rejects.toThrow(
        /Invalid tenant id/,
      );
    } finally {
      await client.$disconnect();
    }
  });
});
