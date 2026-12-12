/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createDbClient,
  ensureAppRole,
  loadRootEnv,
  migrate,
  seed,
  withTenant,
  type PrismaClient,
} from '@stayhub/db';

import { LedgerService } from './ledger.service';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const runtimeConnectionString = process.env.DATABASE_URL ?? adminConnectionString;
const databaseName = `stayhub_ledger_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const migrationsDir = resolve(__dirname, '../../../../../packages/db/migrations');

function cs(base: string, name: string) {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}

const adminTest = cs(adminConnectionString, databaseName);
const appTest = cs(runtimeConnectionString, databaseName);
const tenantId = '01900000-0000-7000-8000-000000000001';
const companyId = '01900000-0000-7000-8000-000000000002';

describe('Ledger (P2-21)', () => {
  let prisma: PrismaClient;
  let service: LedgerService;
  let cashId: string;
  let revenueId: string;

  beforeAll(async () => {
    await ensureAppRole({ connectionString: adminConnectionString });
    const admin = new Client({ connectionString: adminConnectionString });
    await admin.connect();
    try {
      await admin.query(`CREATE DATABASE "${databaseName}"`);
    } finally {
      await admin.end();
    }
    await migrate({ connectionString: adminTest, migrationsDir });
    const owner = createDbClient(adminTest);
    try {
      await seed(owner, { tenantId, adminPassword: 'SeedPassword!123' });
      cashId = randomUUID();
      revenueId = randomUUID();
      await owner.$executeRawUnsafe(
        `INSERT INTO ledger_accounts (id,tenant_id,company_id,code,name,type) VALUES ($1::uuid,$2::uuid,$3::uuid,'1000','Cash','asset'),($4::uuid,$2::uuid,$3::uuid,'4000','Revenue','revenue')`,
        cashId,
        tenantId,
        companyId,
        revenueId,
      );
    } finally {
      await owner.$disconnect();
    }
    prisma = createDbClient(appTest);
    service = new LedgerService(prisma);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('posts a balanced journal and rejects unbalanced/mutation', async () => {
    const posted = await service.postJournal(tenantId, companyId, {
      businessDate: '2026-12-12',
      lines: [
        { accountId: cashId, direction: 'D', amountMinor: 10000, currency: 'GHS', memo: 'cash' },
        { accountId: revenueId, direction: 'C', amountMinor: 10000, currency: 'GHS', memo: 'rev' },
      ],
    });
    expect(posted.lines).toBe(2);

    await expect(
      service.postJournal(tenantId, companyId, {
        businessDate: '2026-12-12',
        lines: [
          { accountId: cashId, direction: 'D', amountMinor: 10000, currency: 'GHS' },
          { accountId: revenueId, direction: 'C', amountMinor: 9000, currency: 'GHS' },
        ],
      }),
    ).rejects.toThrow();

    const id = await withTenant(prisma, tenantId, async (tx) => {
      const rows = (await (tx as any).$queryRawUnsafe(
        `SELECT id FROM ledger_entries WHERE tenant_id=$1::uuid LIMIT 1`,
        tenantId,
      )) as any[];
      return rows[0].id as string;
    });
    await expect(
      withTenant(prisma, tenantId, async (tx) =>
        (tx as any).$executeRawUnsafe(`UPDATE ledger_entries SET memo='x' WHERE id=$1::uuid`, id),
      ),
    ).rejects.toThrow();
    await expect(
      withTenant(prisma, tenantId, async (tx) =>
        (tx as any).$executeRawUnsafe(`DELETE FROM ledger_entries WHERE id=$1::uuid`, id),
      ),
    ).rejects.toThrow();
  });
});
