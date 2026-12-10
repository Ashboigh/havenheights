import { describe, expect, it } from 'vitest';

import { migrationChecksum, parseMigrationFilename } from './migrate';

describe('parseMigrationFilename', () => {
  it('parses the version and name', () => {
    expect(parseMigrationFilename('0001_base.sql')).toEqual({ version: '0001', name: 'base' });
    expect(parseMigrationFilename('0012_add_tenant_flags.sql')).toEqual({
      version: '0012',
      name: 'add_tenant_flags',
    });
  });

  it('rejects names that do not follow the convention', () => {
    expect(() => parseMigrationFilename('base.sql')).toThrow(/Invalid migration filename/);
    expect(() => parseMigrationFilename('0001_base.txt')).toThrow(/Invalid migration filename/);
    expect(() => parseMigrationFilename('0001-Base.sql')).toThrow(/Invalid migration filename/);
  });
});

describe('migrationChecksum', () => {
  it('is stable for the same SQL', () => {
    expect(migrationChecksum('SELECT 1;')).toBe(migrationChecksum('SELECT 1;'));
  });

  it('changes when the SQL changes', () => {
    expect(migrationChecksum('SELECT 1;')).not.toBe(migrationChecksum('SELECT 2;'));
  });
});
