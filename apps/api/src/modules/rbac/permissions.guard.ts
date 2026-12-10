import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { Reflector } from '@nestjs/core';

import type { RequestWithAuth } from '../auth';
import { hasPermission, type ResolvedAccess } from './rbac.service';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { RbacService } from './rbac.service';
import {
  REQUIRED_PERMISSIONS_KEY,
  type PermissionRequirement,
} from './require-permission.decorator';

export interface RequestWithAccess extends RequestWithAuth {
  access?: ResolvedAccess;
}

/**
 * Enforces @RequirePermission metadata (P0-32).
 *
 * Must run after JwtAuthGuard so `request.auth` is present.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement = this.reflector.getAllAndOverride<PermissionRequirement | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requirement || requirement.anyOf.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAccess>();
    const auth = request.auth;
    if (!auth) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Authentication is required before permission checks.',
      });
    }

    const access = await this.rbac.resolveAccess(auth.tenantId, auth.userId);
    request.access = access;

    const allowed = requirement.anyOf.some((permission) => hasPermission(access, permission));
    if (!allowed) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You do not have permission to perform this action.',
      });
    }

    return true;
  }
}
