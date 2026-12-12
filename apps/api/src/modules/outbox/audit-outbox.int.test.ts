import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import { Body, Controller, Global, Inject, Module, Post } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createDbClient,
  ensureAppRole,
  loadRootEnv,
  migrate,
  withTenant,
  type PrismaClient,
} from '@stayhub/db';

import type { AppConfig } from '../../config/app-config';
import { APP_CONFIG } from '../../config/app-config.module';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { AuditModule, AuditService } from '../audit';
import { DatabaseModule, DATABASE_CLIENT } from '../database';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { OutboxModule, OutboxService } from '../outbox';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const runtimeConnectionString = process.env.DATABASE_URL ?? adminConnectionString;
const databaseName = `stayhub_audit_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const migrationsDir = resolve(__dirname, '../../../../../packages/db/migrations');

function connectionStringFor(base: string, name: string): string {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}

const adminTestConnectionString = connectionStringFor(adminConnectionString, databaseName);
const appTestConnectionString = connectionStringFor(runtimeConnectionString, databaseName);
const tenantId = '01900000-0000-7000-8000-000000000001';

function testConfig(): AppConfig {
  return {
    NODE_ENV: 'test',
    PORT: 0,
    DATABASE_URL: appTestConnectionString,
    REDIS_URL: 'redis://localhost:6379',
    SMTP_HOST: 'localhost',
    SMTP_PORT: 1025,
    SMTP_FROM: 'bookings@stayhub.local',
    PAYSTACK_BASE_URL: 'http://localhost:4000',
    PAYSTACK_SECRET_KEY: 'sk_test',
    SMS_BASE_URL: 'http://localhost:4001',
    SMS_SENDER_ID: 'Stayhub',
    JWT_SECRET: 'integration-test-secret-at-least-32-chars',
    JWT_ISSUER: 'stayhub-test',
    JWT_AUDIENCE: 'stayhub-api-test',
    ACCESS_TOKEN_TTL_SECONDS: 900,
    REFRESH_TOKEN_TTL_SECONDS: 2_592_000,
    AUTH_SIGNUP_ENABLED: true,
    AUTH_2FA_ENFORCE: false,
    DATA_ENCRYPTION_KEY: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
    dataEncryptionKey: Buffer.from('0123456789abcdef0123456789abcdef'),
    OUTBOX_DATABASE_URL: adminTestConnectionString,
    OUTBOX_ENABLED: false,
    OUTBOX_POLL_MS: 1000,
    STORAGE_DRIVER: 'local',
    outboxDatabaseUrl: adminTestConnectionString,
    CORS_ORIGINS: 'http://localhost:3002',
    corsOrigins: ['http://localhost:3002'],
  };
}

@Controller('test-audit-outbox')
class TestAuditOutboxController {
  constructor(
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
  ) {}

  @Post('atomic')
  async atomic(@Body() body: { fail?: boolean; marker: string }) {
    try {
      await withTenant(this.db, tenantId, async (tx) => {
        await tx.setting.upsert({
          where: { tenantId_key: { tenantId, key: 'test.marker' } },
          update: { value: { marker: body.marker } },
          create: { tenantId, key: 'test.marker', value: { marker: body.marker } },
        });

        await this.audit.record(tx, {
          tenantId,
          action: 'test.atomic_write',
          entity: 'setting',
          entityId: tenantId,
          after: { marker: body.marker },
        });

        await this.outbox.enqueue(tx, {
          tenantId,
          type: 'test.atomic_write',
          payload: { marker: body.marker },
        });

        if (body.fail) {
          throw new Error('boom');
        }
      });

      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
}

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useValue: testConfig() }],
  exports: [APP_CONFIG],
})
class TestConfigModule {}

@Module({
  imports: [TestConfigModule, DatabaseModule, AuditModule, OutboxModule],
  controllers: [TestAuditOutboxController],
})
class TestModule {}

describe('audit + outbox (P0-33)', () => {
  let app: INestApplication;
  let ownerDb: PrismaClient;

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

    ownerDb = createDbClient(adminTestConnectionString);
    await ownerDb.tenant.create({ data: { id: tenantId, name: 'Audit Tenant' } });

    const moduleRef = await Test.createTestingModule({
      imports: [TestModule],
    })
      .overrideProvider(APP_CONFIG)
      .useValue(testConfig())
      .overrideProvider(DATABASE_CLIENT)
      .useValue(createDbClient(appTestConnectionString))
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await ownerDb?.$disconnect();

    const admin = new Client({ connectionString: adminConnectionString });
    await admin.connect();
    try {
      await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    } finally {
      await admin.end();
    }
  }, 30_000);

  it('writes audit and outbox rows atomically with the state change', async () => {
    const marker = `ok-${randomUUID()}`;
    const res = await request(app.getHttpServer())
      .post('/v1/test-audit-outbox/atomic')
      .send({ marker });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true });

    const setting = await ownerDb.setting.findUnique({
      where: { tenantId_key: { tenantId, key: 'test.marker' } },
    });
    const audits = await ownerDb.auditLog.findMany({
      where: { tenantId, action: 'test.atomic_write' },
    });
    const outbox = await ownerDb.outboxEvent.findMany({
      where: { tenantId, type: 'test.atomic_write' },
    });

    expect(setting?.value).toEqual({ marker });
    expect(audits).toHaveLength(1);
    expect(audits[0]?.entity).toBe('setting');
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.payload).toEqual({ marker });
    expect(outbox[0]?.publishedAt).toBeNull();
  });

  it('rolls back audit and outbox rows when the transaction fails', async () => {
    const marker = `fail-${randomUUID()}`;
    const beforeAudits = await ownerDb.auditLog.count({ where: { tenantId } });
    const beforeOutbox = await ownerDb.outboxEvent.count({ where: { tenantId } });

    const res = await request(app.getHttpServer())
      .post('/v1/test-audit-outbox/atomic')
      .send({ marker, fail: true });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(false);

    const setting = await ownerDb.setting.findUnique({
      where: { tenantId_key: { tenantId, key: 'test.marker' } },
    });
    const afterAudits = await ownerDb.auditLog.count({ where: { tenantId } });
    const afterOutbox = await ownerDb.outboxEvent.count({ where: { tenantId } });

    // State change rolled back (previous marker remains from the success test).
    expect((setting?.value as { marker?: string } | null)?.marker).not.toBe(marker);
    expect(afterAudits).toBe(beforeAudits);
    expect(afterOutbox).toBe(beforeOutbox);
  });
});
