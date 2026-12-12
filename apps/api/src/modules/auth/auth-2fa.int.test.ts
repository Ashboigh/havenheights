import { createHmac, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createDbClient,
  ensureAppRole,
  loadMigrations,
  loadRootEnv,
  migrate,
  seed,
  type PrismaClient,
} from '@stayhub/db';

import { AppModule } from '../../app.module';
import type { AppConfig } from '../../config/app-config';
import { APP_CONFIG } from '../../config/app-config.module';
import { DATABASE_CLIENT } from '../database';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const runtimeConnectionString = process.env.DATABASE_URL ?? adminConnectionString;
const databaseName = `stayhub_2fa_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const migrationsDir = resolve(__dirname, '../../../../../packages/db/migrations');

function connectionStringFor(base: string, name: string): string {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}

const adminTestConnectionString = connectionStringFor(adminConnectionString, databaseName);
const appTestConnectionString = connectionStringFor(runtimeConnectionString, databaseName);

const tenantId = '01900000-0000-7000-8000-000000000001';
const adminPassword = 'SeedPassword!123';

function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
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
    AUTH_2FA_ENFORCE: true,
    DATA_ENCRYPTION_KEY: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
    dataEncryptionKey: Buffer.from('0123456789abcdef0123456789abcdef'),
    OUTBOX_DATABASE_URL: adminTestConnectionString,
    OUTBOX_ENABLED: false,
    OUTBOX_POLL_MS: 1000,
    STORAGE_DRIVER: 'local',
    outboxDatabaseUrl: adminTestConnectionString,
    CORS_ORIGINS: 'http://localhost:3002',
    corsOrigins: ['http://localhost:3002'],
    ...overrides,
  };
}

function totpCode(base32Secret: string, now = Date.now()): string {
  const secret = decodeBase32(base32Secret);
  const counter = Math.floor(now / 1000 / 30);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac('sha1', secret).update(buffer).digest();
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const binary =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);
  return (binary % 10 ** 6).toString().padStart(6, '0');
}

function decodeBase32(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of cleaned) {
    const idx = alphabet.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

describe('auth 2FA (P0-31)', () => {
  let app: INestApplication;
  let server: Parameters<typeof request>[0];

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
    const migrations = await loadMigrations(migrationsDir);
    if (migrations.length === 0) {
      throw new Error(`No migrations found in ${migrationsDir}`);
    }

    const prisma: PrismaClient = createDbClient(adminTestConnectionString);
    try {
      await seed(prisma, { tenantId, adminPassword });
    } finally {
      await prisma.$disconnect();
    }

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(APP_CONFIG)
      .useValue(testConfig())
      .overrideProvider(DATABASE_CLIENT)
      .useValue(createDbClient(appTestConnectionString))
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
    server = app.getHttpServer() as Parameters<typeof request>[0];
  }, 60_000);

  afterAll(async () => {
    await app?.close();

    const admin = new Client({ connectionString: adminConnectionString });
    await admin.connect();
    try {
      await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    } finally {
      await admin.end();
    }
  }, 30_000);

  it('blocks staff API access until 2FA is enrolled and verified when enforced (AC)', async () => {
    const login = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email: 'admin@stayhub.local',
      password: adminPassword,
    });

    expect(login.status).toBe(200);
    const accessToken = login.body.access_token as string;

    // Logged in but not 2FA-verified: protected endpoints are blocked.
    const blocked = await request(server)
      .get('/v1/auth/sessions')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(blocked.status).toBe(403);
    expect(blocked.body.message ?? blocked.body.error?.message).toMatch(
      /Two-factor authentication/i,
    );

    // The user can still see their own status and enroll.
    const me = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.two_factor).toEqual({ enrolled: false, enforced: true, verified: false });

    const enroll = await request(server)
      .post('/v1/auth/2fa/enroll')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(enroll.status).toBe(201);
    expect(enroll.body.otpauth_url).toContain('otpauth://totp/');
    expect(enroll.body.secret).toMatch(/^[A-Z2-7]+$/);

    const code = totpCode(enroll.body.secret as string);
    const confirm = await request(server)
      .post('/v1/auth/2fa/confirm')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code });

    expect(confirm.status).toBe(201);
    expect(confirm.body.recovery_codes).toHaveLength(8);
    expect(confirm.body.two_factor).toEqual({ enrolled: true, enforced: true, verified: true });

    // After confirmation the same session is verified and can access protected routes.
    const sessions = await request(server)
      .get('/v1/auth/sessions')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(sessions.status).toBe(200);
    expect(Array.isArray(sessions.body.data)).toBe(true);
  });

  it('requires 2FA verification on login for an enrolled staff user and accepts recovery codes', async () => {
    // Create a fresh enrolled user via signup + enrol + confirm.
    const email = `staff-${randomUUID().slice(0, 8)}@stayhub.local`;
    const password = 'A-very-secure-password-123';
    const signup = await request(server).post('/v1/auth/signup').send({
      tenant_id: tenantId,
      email,
      name: '2FA Staff',
      password,
    });
    expect(signup.status).toBe(201);
    const signupToken = signup.body.access_token as string;

    // Signup session is pending 2FA when enforcement is on.
    const blockedSignup = await request(server)
      .get('/v1/auth/sessions')
      .set('Authorization', `Bearer ${signupToken}`);
    expect(blockedSignup.status).toBe(403);

    const enroll = await request(server)
      .post('/v1/auth/2fa/enroll')
      .set('Authorization', `Bearer ${signupToken}`);
    expect(enroll.status).toBe(201);
    const secret = enroll.body.secret as string;

    const confirm = await request(server)
      .post('/v1/auth/2fa/confirm')
      .set('Authorization', `Bearer ${signupToken}`)
      .send({ code: totpCode(secret) });
    expect(confirm.status).toBe(201);
    const recoveryCodes = confirm.body.recovery_codes as string[];
    expect(recoveryCodes).toHaveLength(8);

    // New login: enrolled user gets a pending session until 2FA is verified.
    const login = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email,
      password,
    });
    expect(login.status).toBe(200);
    const loginToken = login.body.access_token as string;

    const blocked = await request(server)
      .get('/v1/auth/sessions')
      .set('Authorization', `Bearer ${loginToken}`);
    expect(blocked.status).toBe(403);

    const bad = await request(server)
      .post('/v1/auth/2fa/verify')
      .set('Authorization', `Bearer ${loginToken}`)
      .send({ code: '000000', method: 'totp' });
    expect(bad.status).toBe(400);

    const verified = await request(server)
      .post('/v1/auth/2fa/verify')
      .set('Authorization', `Bearer ${loginToken}`)
      .send({ code: totpCode(secret), method: 'totp' });
    expect(verified.status).toBe(200);
    expect(verified.body).toEqual({ enrolled: true, enforced: true, verified: true });

    const ok = await request(server)
      .get('/v1/auth/sessions')
      .set('Authorization', `Bearer ${loginToken}`);
    expect(ok.status).toBe(200);

    // Recovery code works once, then is rejected.
    const login2 = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email,
      password,
    });
    expect(login2.status).toBe(200);
    const token2 = login2.body.access_token as string;

    const recovery = await request(server)
      .post('/v1/auth/2fa/verify')
      .set('Authorization', `Bearer ${token2}`)
      .send({ code: recoveryCodes[0], method: 'recovery_code' });
    expect(recovery.status).toBe(200);

    const login3 = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email,
      password,
    });
    const token3 = login3.body.access_token as string;
    const reused = await request(server)
      .post('/v1/auth/2fa/verify')
      .set('Authorization', `Bearer ${token3}`)
      .send({ code: recoveryCodes[0], method: 'recovery_code' });
    expect(reused.status).toBe(400);
  });
});
