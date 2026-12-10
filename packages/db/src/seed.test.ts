import { describe, expect, it } from 'vitest';

import { resolveSeedConfig } from './seed';
import { SEED_DEFAULTS } from './seed-data';

describe('resolveSeedConfig', () => {
  it('uses local defaults when nothing is configured', () => {
    const config = resolveSeedConfig({});

    expect(config.tenantId).toBe(SEED_DEFAULTS.tenantId);
    expect(config.adminEmail).toBe(SEED_DEFAULTS.adminEmail);
    expect(config.adminPassword).toBe(SEED_DEFAULTS.adminPassword);
  });

  it('reads overrides from the environment', () => {
    const config = resolveSeedConfig({
      SEED_TENANT_ID: '01900000-0000-7000-8000-0000000000aa',
      SEED_ADMIN_EMAIL: 'ops@example.test',
      SEED_ADMIN_PASSWORD: 'a-long-local-password',
    });

    expect(config.tenantId).toBe('01900000-0000-7000-8000-0000000000aa');
    expect(config.adminEmail).toBe('ops@example.test');
  });

  it('rejects malformed ids and short passwords', () => {
    expect(() => resolveSeedConfig({ SEED_TENANT_ID: 'not-a-uuid' })).toThrow(/must be a UUID/);
    expect(() => resolveSeedConfig({ SEED_ADMIN_PASSWORD: 'short' })).toThrow(/at least 12/);
  });

  it('refuses to seed production without an explicit opt-in and password', () => {
    expect(() => resolveSeedConfig({ NODE_ENV: 'production' })).toThrow(/Refusing to seed/);

    expect(() =>
      resolveSeedConfig({ NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: 'true' }),
    ).toThrow(/SEED_ADMIN_PASSWORD/);
  });
});
