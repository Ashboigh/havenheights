import type { PrismaClient } from './client';
import { createDbClient } from './client';
import { loadRootEnv } from './load-env';
import { hashPassword } from './password';
import { assertUuid, SEED_DEFAULTS, SEED_ROLES, type SeedRole } from './seed-data';

/**
 * Idempotent Phase 0 seed (P0-22): one tenant, one company, the roles from
 * docs/09 and a super-admin user.
 *
 * Run as the owner role (`MIGRATION_DATABASE_URL`); RLS is bypassed for the
 * seed, which is required because a new tenant cannot satisfy its own policy
 * before it exists. Fixed tenant/company/admin IDs make reruns update the same
 * rows instead of creating duplicates.
 */

export interface SeedOptions {
  tenantId?: string;
  companyId?: string;
  adminId?: string;
  tenantName?: string;
  companyLegalName?: string;
  adminEmail?: string;
  adminName?: string;
  adminPassword: string;
}

export interface SeedResult {
  tenantId: string;
  tenantName: string;
  companyId: string;
  adminUserId: string;
  adminEmail: string;
  roles: number;
}

export function resolveSeedConfig(env: NodeJS.ProcessEnv = process.env): Required<SeedOptions> {
  const production = env.NODE_ENV === 'production';

  if (production && env.ALLOW_PRODUCTION_SEED !== 'true') {
    throw new Error(
      'Refusing to seed a production database. Set ALLOW_PRODUCTION_SEED=true to override.',
    );
  }

  const adminPassword = env.SEED_ADMIN_PASSWORD ?? (production ? '' : SEED_DEFAULTS.adminPassword);

  if (adminPassword.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be set to at least 12 characters when seeding.');
  }

  return {
    tenantId: assertUuid(env.SEED_TENANT_ID ?? SEED_DEFAULTS.tenantId, 'SEED_TENANT_ID'),
    companyId: assertUuid(env.SEED_COMPANY_ID ?? SEED_DEFAULTS.companyId, 'SEED_COMPANY_ID'),
    adminId: assertUuid(env.SEED_ADMIN_ID ?? SEED_DEFAULTS.adminId, 'SEED_ADMIN_ID'),
    tenantName: env.SEED_TENANT_NAME ?? SEED_DEFAULTS.tenantName,
    companyLegalName: env.SEED_COMPANY_LEGAL_NAME ?? SEED_DEFAULTS.companyLegalName,
    adminEmail: env.SEED_ADMIN_EMAIL ?? SEED_DEFAULTS.adminEmail,
    adminName: env.SEED_ADMIN_NAME ?? SEED_DEFAULTS.adminName,
    adminPassword,
  };
}

export async function seed(prisma: PrismaClient, options: SeedOptions): Promise<SeedResult> {
  const tenantId = assertUuid(options.tenantId ?? SEED_DEFAULTS.tenantId, 'tenantId');
  const companyId = assertUuid(options.companyId ?? SEED_DEFAULTS.companyId, 'companyId');
  const adminId = assertUuid(options.adminId ?? SEED_DEFAULTS.adminId, 'adminId');
  const tenantName = options.tenantName ?? SEED_DEFAULTS.tenantName;
  const companyLegalName = options.companyLegalName ?? SEED_DEFAULTS.companyLegalName;
  const adminEmail = options.adminEmail ?? SEED_DEFAULTS.adminEmail;
  const adminName = options.adminName ?? SEED_DEFAULTS.adminName;

  if (options.adminPassword.length < 12) {
    throw new Error('adminPassword must be at least 12 characters.');
  }

  // Reuse the stored hash on reruns so the seed does not rotate the password.
  const existingAdmin = await prisma.user.findUnique({
    where: { id: adminId },
    select: { passwordHash: true },
  });
  const passwordHash = existingAdmin?.passwordHash ?? (await hashPassword(options.adminPassword));

  return prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.upsert({
      where: { id: tenantId },
      update: { name: tenantName },
      create: { id: tenantId, name: tenantName },
      select: { id: true, name: true },
    });

    const company = await tx.company.upsert({
      where: { id: companyId },
      update: { tenantId, legalName: companyLegalName },
      create: { id: companyId, tenantId, legalName: companyLegalName },
      select: { id: true },
    });

    const admin = await tx.user.upsert({
      where: { id: adminId },
      update: {
        tenantId,
        email: adminEmail,
        name: adminName,
        kind: 'staff',
        status: 'active',
      },
      create: {
        id: adminId,
        tenantId,
        email: adminEmail,
        name: adminName,
        kind: 'staff',
        status: 'active',
        passwordHash,
      },
      select: { id: true, email: true },
    });

    const roles = new Map<string, { id: string }>();

    for (const role of SEED_ROLES) {
      const seeded = await tx.role.upsert({
        where: { tenantId_name: { tenantId, name: role.name } },
        update: roleValues(role),
        create: { tenantId, name: role.name, ...roleValues(role) },
        select: { id: true },
      });
      roles.set(role.name, seeded);
    }

    const superAdmin = roles.get('Super Admin');
    if (!superAdmin) {
      throw new Error('Seed data is missing the Super Admin role.');
    }

    const assignment = await tx.roleAssignment.findFirst({
      where: { tenantId, userId: admin.id, roleId: superAdmin.id, scopeType: 'all' },
      select: { id: true },
    });

    if (!assignment) {
      await tx.roleAssignment.create({
        data: {
          tenantId,
          userId: admin.id,
          roleId: superAdmin.id,
          scopeType: 'all',
          scopeId: null,
        },
      });
    }

    return {
      tenantId: tenant.id,
      tenantName: tenant.name,
      companyId: company.id,
      adminUserId: admin.id,
      adminEmail: admin.email ?? adminEmail,
      roles: roles.size,
    };
  });
}

function roleValues(role: SeedRole) {
  return {
    permissions: [...role.permissions],
    maxRefundMinor: role.maxRefundMinor,
    maxDiscountPct: role.maxDiscountPct,
  };
}

async function main(): Promise<void> {
  loadRootEnv();

  const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error(
      '[db] MIGRATION_DATABASE_URL (or DATABASE_URL) is not set. Copy .env.example to .env and start the local stack.',
    );
    process.exitCode = 1;
    return;
  }

  const config = resolveSeedConfig();
  const prisma = createDbClient(databaseUrl);

  try {
    const result = await seed(prisma, config);
    console.log(`[db] seeded tenant ${result.tenantName} (${result.tenantId})`);
    console.log(`[db] seeded company ${result.companyId}`);
    console.log(`[db] seeded ${result.roles} roles`);
    console.log(`[db] admin: ${result.adminEmail}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(`[db] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
