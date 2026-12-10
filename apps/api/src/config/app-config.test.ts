import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from './app-config';

const validEnv = {
  NODE_ENV: 'test',
  PORT: '3001',
  DATABASE_URL: 'postgresql://stayhub:stayhub@localhost:5432/stayhub',
  REDIS_URL: 'redis://localhost:6379',
  SMTP_HOST: 'localhost',
  SMTP_PORT: '1025',
  SMTP_FROM: 'bookings@stayhub.local',
  PAYSTACK_BASE_URL: 'http://localhost:4000',
  PAYSTACK_SECRET_KEY: 'sk_test_mock',
  SMS_BASE_URL: 'http://localhost:4001',
  SMS_SENDER_ID: 'Stayhub',
  JWT_SECRET: 'local-development-secret-at-least-32-chars',
  DATA_ENCRYPTION_KEY: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
};

describe('loadConfig', () => {
  it('parses a valid environment and coerces numbers', () => {
    const config = loadConfig(validEnv);

    expect(config.NODE_ENV).toBe('test');
    expect(config.PORT).toBe(3001);
    expect(config.PAYSTACK_BASE_URL).toBe('http://localhost:4000');
  });

  it('applies defaults for optional values', () => {
    const config = loadConfig({
      DATABASE_URL: validEnv.DATABASE_URL,
      REDIS_URL: validEnv.REDIS_URL,
      PAYSTACK_BASE_URL: validEnv.PAYSTACK_BASE_URL,
      PAYSTACK_SECRET_KEY: validEnv.PAYSTACK_SECRET_KEY,
      SMS_BASE_URL: validEnv.SMS_BASE_URL,
      JWT_SECRET: validEnv.JWT_SECRET,
      DATA_ENCRYPTION_KEY: validEnv.DATA_ENCRYPTION_KEY,
    });

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(3001);
    expect(config.SMTP_PORT).toBe(1025);
    expect(config.SMS_SENDER_ID).toBe('Stayhub');
    expect(config.ACCESS_TOKEN_TTL_SECONDS).toBe(900);
    expect(config.REFRESH_TOKEN_TTL_SECONDS).toBe(2_592_000);
    expect(config.AUTH_SIGNUP_ENABLED).toBe(false);
    expect(config.AUTH_2FA_ENFORCE).toBe(false);
    expect(config.dataEncryptionKey).toHaveLength(32);
    expect(config.OUTBOX_ENABLED).toBe(true);
    expect(config.OUTBOX_POLL_MS).toBe(1000);
    expect(config.outboxDatabaseUrl).toBe(validEnv.DATABASE_URL);
    expect(config.corsOrigins).toEqual(['http://localhost:3001', 'http://localhost:3002']);
  });

  it('parses auth toggles and rejects invalid secrets/keys', () => {
    const config = loadConfig({
      ...validEnv,
      AUTH_SIGNUP_ENABLED: 'true',
      AUTH_2FA_ENFORCE: 'true',
    });
    expect(config.AUTH_SIGNUP_ENABLED).toBe(true);
    expect(config.AUTH_2FA_ENFORCE).toBe(true);

    expect(() => loadConfig({ ...validEnv, JWT_SECRET: 'too-short' })).toThrowError(
      /JWT_SECRET must be at least 32 characters/,
    );
    expect(() => loadConfig({ ...validEnv, DATA_ENCRYPTION_KEY: 'too-short' })).toThrowError(
      /must decode to 32 bytes/,
    );
  });

  it('refuses to boot without required provider config', () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
  });

  it('rejects a non-PostgreSQL DATABASE_URL', () => {
    expect(() =>
      loadConfig({ ...validEnv, DATABASE_URL: 'mysql://localhost/stayhub' }),
    ).toThrowError(/DATABASE_URL must be a PostgreSQL connection string/);
  });

  it('reports every invalid field in the error message', () => {
    let message = '';
    try {
      loadConfig({ ...validEnv, REDIS_URL: 'http://localhost:6379', PORT: '70000' });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain('REDIS_URL');
    expect(message).toContain('PORT');
  });
});
