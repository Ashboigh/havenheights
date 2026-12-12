/* eslint-disable @typescript-eslint/no-explicit-any, boundaries/no-cross-module-deep-import */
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

import { AuditService } from '../audit/audit.service';
import { OutboxService } from '../outbox/outbox.service';
import { BookingsService } from './bookings.service';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const runtimeConnectionString = process.env.DATABASE_URL ?? adminConnectionString;
const databaseName = `stayhub_book_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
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

describe('Bookings (P1-20/21/22)', () => {
  let prisma: PrismaClient;
  let service: BookingsService;
  let unitId: string;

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
      const propId = randomUUID();
      unitId = randomUUID();
      await owner.$executeRawUnsafe(
        `INSERT INTO properties (id, tenant_id, company_id, name, timezone, check_in_time, check_out_time)
         VALUES ($1::uuid,$2::uuid,$3::uuid,'Test Property','Africa/Accra','14:00','11:00')`,
        propId,
        tenantId,
        companyId,
      );
      await owner.$executeRawUnsafe(
        `INSERT INTO units (id, tenant_id, property_id, name, unit_type, max_guests, included_guests, base_rate_minor, currency, booking_mode, status, amenities)
         VALUES ($1::uuid,$2::uuid,$3::uuid,'Unit A','apartment',4,2,10000,'GHS','instant','active','[]'::jsonb)`,
        unitId,
        tenantId,
        propId,
      );
    } finally {
      await owner.$disconnect();
    }
    prisma = createDbClient(appTest);
    service = new BookingsService(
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

  it('returns quote for a stay', async () => {
    const quote: any = await service.quote(tenantId, unitId, {
      checkIn: '2026-06-01',
      checkOut: '2026-06-03',
      adults: 2,
    });
    expect(quote.nights).toBe(2);
    expect(quote.totalMinor).toBe(20000);
    expect(quote.currency).toBe('GHS');
  });

  it('allows only one booking for same dates under concurrency (P1-22)', async () => {
    const attempts = 100;
    const results = await Promise.allSettled(
      Array.from({ length: attempts }, (_, i) =>
        service.createBooking(tenantId, actorId, {
          unitId,
          guestName: `Guest ${i}`,
          guestEmail: `guest${i}@example.com`,
          checkIn: '2026-07-01',
          checkOut: '2026-07-03',
          adults: 2,
        }),
      ),
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    const unexpected = rejected.filter(
      (r) =>
        !String((r as any).reason?.response?.code ?? (r as any).reason?.message).includes(
          'DATES_UNAVAILABLE',
        ),
    );
    expect(unexpected.map((r) => String((r as any).reason?.message ?? r.reason))).toEqual([]);
    expect(ok).toHaveLength(1);
    expect(rejected).toHaveLength(attempts - 1);
  }, 30_000);

  it('rejects overlapping but non-identical ranges and allows back-to-back', async () => {
    // existing booking: 2026-07-01 to 2026-07-03
    await expect(
      service.createBooking(tenantId, actorId, {
        unitId,
        guestName: 'Overlap',
        checkIn: '2026-07-02',
        checkOut: '2026-07-04',
        adults: 2,
      }),
    ).rejects.toThrow();

    const backToBack: any = await service.createBooking(tenantId, actorId, {
      unitId,
      guestName: 'BackToBack',
      checkIn: '2026-07-03',
      checkOut: '2026-07-04',
      adults: 2,
    });
    expect(backToBack.status).toBe('PENDING_PAYMENT');
  });

  it('creates and enforces manual block overlap (P1-28)', async () => {
    const block: any = await service.createManualBlock(tenantId, actorId, {
      unitId,
      checkIn: '2026-08-01',
      checkOut: '2026-08-03',
      kind: 'maintenance',
      note: 'Paint',
    });
    expect(block.kind).toBe('maintenance');
    await expect(
      service.createBooking(tenantId, actorId, {
        unitId,
        guestName: 'Blocked',
        checkIn: '2026-08-02',
        checkOut: '2026-08-04',
        adults: 1,
      }),
    ).rejects.toThrow();
  });

  it('cancels a booking and frees availability (P1-27)', async () => {
    const booking: any = await service.createBooking(tenantId, actorId, {
      unitId,
      guestName: 'Cancel Me',
      checkIn: '2026-09-01',
      checkOut: '2026-09-02',
      adults: 1,
    });
    const cancelled: any = await service.cancelBooking(
      tenantId,
      actorId,
      booking.id,
      'guest request',
    );
    expect(cancelled.status).toBe('CANCELLED');
    const rebook: any = await service.createBooking(tenantId, actorId, {
      unitId,
      guestName: 'Rebook',
      checkIn: '2026-09-01',
      checkOut: '2026-09-02',
      adults: 1,
    });
    expect(rebook.status).toBe('PENDING_PAYMENT');
  });

  it('confirm is idempotent and hold expiry frees slot (P1-22/P1-23)', async () => {
    const booking: any = await service.createBooking(tenantId, actorId, {
      unitId,
      guestName: 'Expire',
      checkIn: '2026-10-01',
      checkOut: '2026-10-02',
      adults: 1,
      holdMinutes: 0,
    });
    const c1: any = await service.confirmBooking(tenantId, actorId, booking.id);
    const c2: any = await service.confirmBooking(tenantId, actorId, booking.id);
    expect(c1.status).toBe('CONFIRMED');
    expect(c2.status).toBe('CONFIRMED');

    const expiring: any = await service.createBooking(tenantId, actorId, {
      unitId,
      guestName: 'Will Expire',
      checkIn: '2026-10-05',
      checkOut: '2026-10-06',
      adults: 1,
      holdMinutes: 0,
    });
    // force expiry by setting expires_at in past
    await (prisma as any).$executeRawUnsafe(
      `UPDATE unit_blocks SET expires_at = now() - interval '1 minute' WHERE booking_id = $1::uuid`,
      expiring.id,
    );
    const expired: any = await service.expireHolds(tenantId);
    expect(expired.expired).toBeGreaterThan(0);
    const rebook: any = await service.createBooking(tenantId, actorId, {
      unitId,
      guestName: 'After Expire',
      checkIn: '2026-10-05',
      checkOut: '2026-10-06',
      adults: 1,
    });
    expect(rebook.status).toBe('PENDING_PAYMENT');
  });
});
