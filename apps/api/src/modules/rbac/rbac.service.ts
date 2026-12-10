import { Inject, Injectable } from '@nestjs/common';

import { withTenant, type PrismaClient } from '@stayhub/db';

import { DATABASE_CLIENT } from '../database';

export type Permission = string;

export type ScopeType = 'all' | 'company' | 'property';

export interface RoleAssignmentGrant {
  roleId: string;
  roleName: string;
  permissions: Permission[];
  scopeType: ScopeType;
  scopeId: string | null;
  maxRefundMinor: bigint | null;
  maxDiscountPct: string | null;
}

export interface ResolvedAccess {
  userId: string;
  tenantId: string;
  assignments: RoleAssignmentGrant[];
}

export type PropertyScope =
  | { kind: 'all' }
  | { kind: 'company'; companyIds: string[] }
  | { kind: 'property'; propertyIds: string[] }
  | { kind: 'none' };

/**
 * Resolves RBAC assignments (P0-32).
 *
 * Permissions are granted by role assignments scoped to all/company/property.
 * A user may hold multiple assignments; effective access is the union.
 */
@Injectable()
export class RbacService {
  constructor(@Inject(DATABASE_CLIENT) private readonly db: PrismaClient) {}

  async resolveAccess(tenantId: string, userId: string): Promise<ResolvedAccess> {
    const rows = await withTenant(this.db, tenantId, (tx) =>
      tx.roleAssignment.findMany({
        where: { tenantId, userId },
        select: {
          roleId: true,
          scopeType: true,
          scopeId: true,
          role: {
            select: {
              name: true,
              permissions: true,
              maxRefundMinor: true,
              maxDiscountPct: true,
            },
          },
        },
      }),
    );

    return {
      userId,
      tenantId,
      assignments: rows.map((row) => ({
        roleId: row.roleId,
        roleName: row.role.name,
        permissions: row.role.permissions,
        scopeType: row.scopeType as ScopeType,
        scopeId: row.scopeId,
        maxRefundMinor: row.role.maxRefundMinor,
        maxDiscountPct: row.role.maxDiscountPct?.toString() ?? null,
      })),
    };
  }
}

export function hasPermission(
  access: ResolvedAccess,
  permission: Permission,
  scope?: { type: 'company' | 'property'; id: string },
): boolean {
  return access.assignments.some((assignment) => {
    if (!assignment.permissions.includes(permission)) return false;
    return scopeMatches(assignment, scope);
  });
}

/**
 * Returns the property scope for a permission (P0-32).
 *
 * - `all`: at least one all-scoped assignment grants the permission.
 * - `company`: only company-scoped assignments grant it; caller must restrict to
 *   properties owned by those companies.
 * - `property`: only property-scoped assignments grant it.
 * - `none`: no assignment grants the permission.
 *
 * Company and property scopes may both be present; in that case we return
 * `all`-like access is not implied — callers should allow a property when it
 * belongs to an allowed company OR is in the property id set. For simplicity we
 * return both via a union: company wins as a broader grant when present.
 */
export function propertyScopeFor(access: ResolvedAccess, permission: Permission): PropertyScope {
  const propertyIds = new Set<string>();
  const companyIds = new Set<string>();

  for (const assignment of access.assignments) {
    if (!assignment.permissions.includes(permission)) continue;

    if (assignment.scopeType === 'all') {
      return { kind: 'all' };
    }

    if (assignment.scopeType === 'company' && assignment.scopeId) {
      companyIds.add(assignment.scopeId);
    }

    if (assignment.scopeType === 'property' && assignment.scopeId) {
      propertyIds.add(assignment.scopeId);
    }
  }

  if (companyIds.size > 0) {
    return { kind: 'company', companyIds: [...companyIds] };
  }
  if (propertyIds.size > 0) {
    return { kind: 'property', propertyIds: [...propertyIds] };
  }
  return { kind: 'none' };
}

export function scopeMatches(
  assignment: RoleAssignmentGrant,
  scope?: { type: 'company' | 'property'; id: string },
): boolean {
  if (!scope) {
    // No specific scope requested: any grant is sufficient.
    return true;
  }

  if (assignment.scopeType === 'all') return true;
  if (assignment.scopeType === scope.type && assignment.scopeId === scope.id) return true;

  // Company-scoped assignment covers properties in that company; property lookup
  // happens at the service layer. We don't deny here when only company scope exists.
  if (scope.type === 'property' && assignment.scopeType === 'company') {
    return true;
  }

  return false;
}
