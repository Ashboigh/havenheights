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
  type PrismaClient,
} from '@stayhub/db';

import { AuditService } from '../audit';
import { OutboxService } from '../outbox';
import { CatalogService } from './catalog.service';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const runtimeConnectionString = process.env.DATABASE_URL ?? adminConnectionString;
const databaseName = `stayhub_catalog_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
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
const actorId = '01900000-0000-7000-8000-000000000003';

describe('Catalog (P1-01)', () => {
  let prisma: PrismaClient;
  let service: CatalogService;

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
    } finally {
      await owner.$disconnect();
    }
    prisma = createDbClient(appTest);
    service = new CatalogService(
      prisma,
      new AuditService(prisma as any),
      new OutboxService(prisma as any),
    );
  }, 60_000);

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

  it('creates, lists, gets and updates a property', async () => {
    const created: any = await service.createProperty(tenantId, actorId, {
      companyId,
      name: 'Airport View',
      city: 'Accra',
      country: 'GH',
      timezone: 'Africa/Accra',
      checkInTime: '14:00',
      checkOutTime: '11:00',
      status: 'active',
    });
    expect(created.name).toBe('Airport View');
    expect(created.status).toBe('active');

    const list: any[] = await service.listProperties(tenantId);
    expect(list.some((p: any) => p.id === created.id)).toBe(true);

    const got: any = await service.getProperty(tenantId, created.id);
    expect(got.id).toBe(created.id);

    const updated: any = await service.updateProperty(tenantId, actorId, created.id, {
      name: 'Airport View Annex',
      status: 'inactive',
    });
    expect(updated.name).toBe('Airport View Annex');
    expect(updated.status).toBe('inactive');

    const owner = createDbClient(adminTest);
    try {
      const audits: any[] = await (owner as any).$queryRawUnsafe(
        'SELECT id FROM audit_logs WHERE tenant_id = $1::uuid AND entity = $2 AND entity_id = $3::uuid',
        tenantId,
        'property',
        created.id,
      );
      const outbox: any[] = await (owner as any).$queryRawUnsafe(
        "SELECT id FROM outbox WHERE tenant_id = $1::uuid AND type IN ('property.created','property.updated')",
        tenantId,
      );
      expect(audits.length).toBeGreaterThanOrEqual(2);
      expect(outbox.length).toBeGreaterThanOrEqual(2);
    } finally {
      await owner.$disconnect();
    }
  });

  it('creates, lists, gets and updates a unit', async () => {
    const property: any = await service.createProperty(tenantId, actorId, {
      companyId,
      name: 'East Legon House',
      status: 'active',
      checkInTime: '14:00',
      checkOutTime: '11:00',
      country: 'GH',
      timezone: 'Africa/Accra',
    });

    const created: any = await service.createUnit(tenantId, actorId, {
      propertyId: property.id,
      name: 'Unit A',
      unitType: 'apartment',
      maxGuests: 4,
      includedGuests: 2,
      bedrooms: 2,
      bathrooms: 1.5,
      amenities: ['wifi', 'ac'],
      baseRateMinor: 25000,
      currency: 'GHS',
      bookingMode: 'instant',
      status: 'active',
    });
    expect(created.name).toBe('Unit A');
    expect(created.baseRateMinor).toBe(25000);
    expect(created.bookingMode).toBe('instant');

    const list: any[] = await service.listUnits(tenantId, property.id);
    expect(list).toHaveLength(1);

    const updated: any = await service.updateUnit(tenantId, actorId, created.id, {
      status: 'out_of_service',
      bookingMode: 'request',
    });
    expect(updated.status).toBe('out_of_service');
    expect(updated.bookingMode).toBe('request');
  });
});
