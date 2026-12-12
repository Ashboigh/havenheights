import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import { Body, Controller, Global, Module, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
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
  type PrismaClient,
} from '@stayhub/db';

import type { AppConfig } from '../../config/app-config';
import { APP_CONFIG } from '../../config/app-config.module';
import { DatabaseModule, DATABASE_CLIENT } from '../database';
import { IdempotencyInterceptor, IdempotencyModule, Idempotent } from './index';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const runtimeConnectionString = process.env.DATABASE_URL ?? adminConnectionString;
const databaseName = `stayhub_idem_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const migrationsDir = resolve(__dirname, '../../../../../packages/db/migrations');

function connectionStringFor(base: string, name: string): string {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}

const adminTestConnectionString = connectionStringFor(adminConnectionString, databaseName);
const appTestConnectionString = connectionStringFor(runtimeConnectionString, databaseName);
const tenantId = '01900000-0000-7000-8000-000000000001';
const userId = '01900000-0000-7000-8000-000000000099';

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

class FakeAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ auth?: unknown }>();
    req.auth = { userId, tenantId, sessionId: 'sess-1', twoFactorVerified: true };
    return true;
  }
}

@Controller('test-idempotency')
@UseGuards(FakeAuthGuard)
@UseInterceptors(IdempotencyInterceptor)
class TestIdempotencyController {
  calls = 0;

  @Post()
  @Idempotent()
  create(@Body() body: { marker: string }) {
    this.calls += 1;
    return { ok: true, marker: body.marker, call: this.calls };
  }
}

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useValue: testConfig() }],
  exports: [APP_CONFIG],
})
class TestConfigModule {}

@Module({
  imports: [TestConfigModule, DatabaseModule, IdempotencyModule],
  controllers: [TestIdempotencyController],
})
class TestModule {}

describe('idempotency (P0-34)', () => {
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
    await ownerDb.tenant.create({ data: { id: tenantId, name: 'Idempotency Tenant' } });

    const moduleRef = await Test.createTestingModule({
      imports: [TestModule],
    })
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

  it('returns the stored response for the same key and body', async () => {
    const key = `k-${randomUUID()}`;

    const first = await request(app.getHttpServer())
      .post('/v1/test-idempotency')
      .set('Idempotency-Key', key)
      .send({ marker: 'same' });

    const second = await request(app.getHttpServer())
      .post('/v1/test-idempotency')
      .set('Idempotency-Key', key)
      .send({ marker: 'same' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(first.body).toEqual({ ok: true, marker: 'same', call: 1 });
    expect(second.body).toEqual(first.body);

    const count = await ownerDb.idempotencyKey.count({ where: { tenantId, key } });
    expect(count).toBe(1);
  });

  it('returns 422 when the same key is reused with a different body', async () => {
    const key = `k-${randomUUID()}`;

    const first = await request(app.getHttpServer())
      .post('/v1/test-idempotency')
      .set('Idempotency-Key', key)
      .send({ marker: 'original' });

    const second = await request(app.getHttpServer())
      .post('/v1/test-idempotency')
      .set('Idempotency-Key', key)
      .send({ marker: 'different' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(422);
    expect(second.body.message ?? second.body.error?.message).toMatch(/different request body/i);
  });
});
