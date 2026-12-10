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
    });

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(3001);
    expect(config.SMTP_PORT).toBe(1025);
    expect(config.SMS_SENDER_ID).toBe('Stayhub');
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
