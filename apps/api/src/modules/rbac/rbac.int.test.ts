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
  SEED_ROLES,
  type PrismaClient,
} from '@stayhub/db';

import { hasPermission, propertyScopeFor, RbacService } from './rbac.service';

loadRootEnv();

const adminConnectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://stayhub:stayhub@localhost:5432/stayhub';
const runtimeConnectionString = process.env.DATABASE_URL ?? adminConnectionString;
const databaseName = `stayhub_rbac_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const migrationsDir = resolve(__dirname, '../../../../../packages/db/migrations');

function connectionStringFor(base: string, name: string): string {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}

const adminTestConnectionString = connectionStringFor(adminConnectionString, databaseName);
const appTestConnectionString = connectionStringFor(runtimeConnectionString, databaseName);

const tenantId = '01900000-0000-7000-8000-000000000001';
const ALL_PERMISSIONS = [...new Set(SEED_ROLES.flatMap((role) => role.permissions))];

describe('RBAC (P0-32)', () => {
  let prisma: PrismaClient;
  let rbac: RbacService;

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

    const owner = createDbClient(adminTestConnectionString);
    try {
      await seed(owner, { tenantId, adminPassword: 'SeedPassword!123' });
    } finally {
      await owner.$disconnect();
    }

    prisma = createDbClient(appTestConnectionString);
    rbac = new RbacService(prisma);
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

  for (const role of SEED_ROLES) {
    it(`resolves permissions for seeded role: ${role.name}`, async () => {
      const userId = randomUUID();

      const owner = createDbClient(adminTestConnectionString);
      try {
        await owner.user.create({
          data: {
            id: userId,
            tenantId,
            email: `${role.name.toLowerCase().replace(/[^a-z]+/g, '-')}-${userId.slice(0, 8)}@stayhub.local`,
            name: `${role.name} Test`,
            kind: 'staff',
            status: 'active',
          },
        });

        const dbRole = await owner.role.findFirstOrThrow({
          where: { tenantId, name: role.name },
          select: { id: true },
        });

        await owner.roleAssignment.create({
          data: {
            tenantId,
            userId,
            roleId: dbRole.id,
            scopeType: 'all',
            scopeId: null,
          },
        });
      } finally {
        await owner.$disconnect();
      }

      const access = await rbac.resolveAccess(tenantId, userId);

      expect(access.userId).toBe(userId);
      expect(access.assignments).toHaveLength(1);
      expect(access.assignments[0]?.roleName).toBe(role.name);

      for (const permission of role.permissions) {
        expect(hasPermission(access, permission)).toBe(true);
      }

      const denied = ALL_PERMISSIONS.filter((permission) => !role.permissions.includes(permission));
      for (const permission of denied) {
        expect(hasPermission(access, permission)).toBe(false);
      }
    });
  }

  it('combines permissions across multiple scoped assignments', async () => {
    const userId = randomUUID();
    const propertyId = randomUUID();
    const owner = createDbClient(adminTestConnectionString);
    try {
      await owner.user.create({
        data: {
          id: userId,
          tenantId,
          email: `multi-${userId.slice(0, 8)}@stayhub.local`,
          name: 'Multi Role',
          kind: 'staff',
          status: 'active',
        },
      });

      const frontDesk = await owner.role.findFirstOrThrow({
        where: { tenantId, name: 'Front Desk' },
        select: { id: true },
      });
      const housekeeping = await owner.role.findFirstOrThrow({
        where: { tenantId, name: 'Housekeeping Supervisor' },
        select: { id: true },
      });

      await owner.roleAssignment.createMany({
        data: [
          { tenantId, userId, roleId: frontDesk.id, scopeType: 'property', scopeId: propertyId },
          { tenantId, userId, roleId: housekeeping.id, scopeType: 'property', scopeId: propertyId },
        ],
      });
    } finally {
      await owner.$disconnect();
    }

    const access = await rbac.resolveAccess(tenantId, userId);
    expect(hasPermission(access, 'booking:create')).toBe(true); // Front Desk
    expect(hasPermission(access, 'housekeeping:manage')).toBe(true); // Housekeeping Supervisor
    expect(hasPermission(access, 'ledger:post')).toBe(false);
  });

  it('property-scope filtering helper returns correct scope', async () => {
    const userId = randomUUID();
    const propertyA = randomUUID();
    const propertyB = randomUUID();
    const owner = createDbClient(adminTestConnectionString);
    try {
      await owner.user.create({
        data: {
          id: userId,
          tenantId,
          email: `scoped-${userId.slice(0, 8)}@stayhub.local`,
          name: 'Scoped User',
          kind: 'staff',
          status: 'active',
        },
      });
      const pm = await owner.role.findFirstOrThrow({
        where: { tenantId, name: 'Property Manager' },
        select: { id: true },
      });
      await owner.roleAssignment.createMany({
        data: [
          { tenantId, userId, roleId: pm.id, scopeType: 'property', scopeId: propertyA },
          { tenantId, userId, roleId: pm.id, scopeType: 'property', scopeId: propertyB },
        ],
      });
    } finally {
      await owner.$disconnect();
    }

    const access = await rbac.resolveAccess(tenantId, userId);
    expect(propertyScopeFor(access, 'booking:read')).toEqual({
      kind: 'property',
      propertyIds: expect.arrayContaining([propertyA, propertyB]),
    });
    expect(propertyScopeFor(access, 'ledger:post')).toEqual({ kind: 'none' });

    // Super-admin style all-scope assignment.
    const adminAccess = await rbac.resolveAccess(tenantId, '01900000-0000-7000-8000-000000000003');
    expect(propertyScopeFor(adminAccess, 'booking:read')).toEqual({ kind: 'all' });
  });
});
