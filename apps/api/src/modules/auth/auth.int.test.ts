import { randomUUID } from 'node:crypto';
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
const databaseName = `stayhub_auth_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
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
    ...overrides,
  };
}

describe('auth (P0-30)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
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
    // Sanity: migrations exist (guards against wrong path).
    const migrations = await loadMigrations(migrationsDir);
    if (migrations.length === 0) {
      throw new Error(`No migrations found in ${migrationsDir}`);
    }

    prisma = createDbClient(adminTestConnectionString);
    await seed(prisma, { tenantId, adminPassword });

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

  it('logs in a seeded staff user and returns a usable access token', async () => {
    const login = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email: 'admin@stayhub.local',
      password: adminPassword,
    });

    expect(login.status).toBe(200);
    expect(login.body.access_token).toEqual(expect.any(String));
    expect(login.body.refresh_token).toEqual(expect.any(String));
    expect(login.body.token_type).toBe('Bearer');
    expect(login.body.expires_in).toBe(900);
    expect(login.body.user).toMatchObject({
      tenant_id: tenantId,
      email: 'admin@stayhub.local',
      kind: 'staff',
      status: 'active',
    });

    const me = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.access_token}`);

    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('admin@stayhub.local');
    expect(me.body.session.current).toBe(true);
  });

  it('rejects invalid credentials without leaking whether the user exists', async () => {
    const wrongPassword = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email: 'admin@stayhub.local',
      password: 'definitely-wrong-password',
    });
    const unknownUser = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email: 'nobody@stayhub.local',
      password: 'definitely-wrong-password',
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.body.message ?? wrongPassword.body.error?.message).toContain(
      'Email or password is incorrect',
    );
    expect(unknownUser.body.message ?? unknownUser.body.error?.message).toContain(
      'Email or password is incorrect',
    );
  });

  it('rotates refresh tokens and revokes the session on reuse (AC)', async () => {
    const login = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email: 'admin@stayhub.local',
      password: adminPassword,
    });
    expect(login.status).toBe(200);

    const refresh1 = login.body.refresh_token as string;
    const sessionId = login.body.session_id as string;

    const rotated = await request(server).post('/v1/auth/refresh').send({
      refresh_token: refresh1,
    });

    expect(rotated.status).toBe(200);
    expect(rotated.body.refresh_token).toEqual(expect.any(String));
    expect(rotated.body.refresh_token).not.toBe(refresh1);
    expect(rotated.body.session_id).toBe(sessionId);

    const refresh2 = rotated.body.refresh_token as string;

    // Presenting the rotated-out token is treated as theft/replay.
    const reused = await request(server).post('/v1/auth/refresh').send({
      refresh_token: refresh1,
    });

    expect(reused.status).toBe(401);
    expect(reused.body.message ?? reused.body.error?.message).toMatch(/reuse detected/i);

    // The legitimate rotated token is also dead because the whole session was revoked.
    const afterReuse = await request(server).post('/v1/auth/refresh').send({
      refresh_token: refresh2,
    });

    expect(afterReuse.status).toBe(401);

    // The access token is rejected too because the guard checks session state.
    const me = await request(server)
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${rotated.body.access_token}`);

    expect(me.status).toBe(401);
  });

  it('revokes a session explicitly and blocks further use', async () => {
    const login = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email: 'admin@stayhub.local',
      password: adminPassword,
    });
    expect(login.status).toBe(200);

    const token = login.body.access_token as string;
    const sessionId = login.body.session_id as string;

    const sessions = await request(server)
      .get('/v1/auth/sessions')
      .set('Authorization', `Bearer ${token}`);
    expect(sessions.status).toBe(200);
    expect(sessions.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: sessionId, current: true })]),
    );

    const revoked = await request(server)
      .delete(`/v1/auth/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(revoked.status).toBe(204);

    const me = await request(server).get('/v1/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(401);
  });

  it('signs up a staff user when signup is enabled', async () => {
    const email = `new-user-${randomUUID().slice(0, 8)}@stayhub.local`;
    const signup = await request(server).post('/v1/auth/signup').send({
      tenant_id: tenantId,
      email,
      name: 'New Staff',
      password: 'A-very-secure-password-123',
    });

    expect(signup.status).toBe(201);
    expect(signup.body.user).toMatchObject({
      tenant_id: tenantId,
      email,
      name: 'New Staff',
      kind: 'staff',
      status: 'active',
    });

    const login = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email,
      password: 'A-very-secure-password-123',
    });
    expect(login.status).toBe(200);
  });

  it('stores only a hash of the refresh token', async () => {
    const login = await request(server).post('/v1/auth/login').send({
      tenant_id: tenantId,
      email: 'admin@stayhub.local',
      password: adminPassword,
    });
    expect(login.status).toBe(200);

    const refreshToken = login.body.refresh_token as string;
    const sessionId = login.body.session_id as string;

    const row = await prisma.session.findUnique({
      where: { id: sessionId },
      select: { refreshHash: true },
    });

    expect(row?.refreshHash).toMatch(/^[a-f0-9]{64}$/);
    expect(row?.refreshHash).not.toContain(refreshToken);
    expect(refreshToken).toContain(sessionId);
  });

  it('rejects signup when disabled by config', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue(testConfig({ AUTH_SIGNUP_ENABLED: false }))
      .overrideProvider(DATABASE_CLIENT)
      .useValue(createDbClient(appTestConnectionString))
      .compile();

    const disabledApp = moduleRef.createNestApplication();
    disabledApp.setGlobalPrefix('v1');
    await disabledApp.init();

    try {
      const res = await request(disabledApp.getHttpServer())
        .post('/v1/auth/signup')
        .send({
          tenant_id: tenantId,
          email: `blocked-${randomUUID().slice(0, 8)}@stayhub.local`,
          name: 'Blocked',
          password: 'A-very-secure-password-123',
        });

      expect(res.status).toBe(403);
    } finally {
      await disabledApp.close();
    }
  });
});
