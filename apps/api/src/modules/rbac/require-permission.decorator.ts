import { SetMetadata } from '@nestjs/common';

export const REQUIRED_PERMISSIONS_KEY = 'requiredPermissions';

export interface PermissionRequirement {
  anyOf: string[];
}

/**
 * Require at least one of the given permissions (P0-32).
 *
 * Use `@RequirePermission(PERMISSIONS.bookingRead)` for a single permission.
 * Pass multiple permissions to allow any of them.
 */
export const RequirePermission = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, { anyOf: permissions } satisfies PermissionRequirement);
