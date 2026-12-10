import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { RequestWithAccess } from './permissions.guard';
import type { ResolvedAccess } from './rbac.service';

/** Injects resolved RBAC access set by `PermissionsGuard`. */
export const CurrentAccess = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ResolvedAccess | undefined => {
    const request = context.switchToHttp().getRequest<RequestWithAccess>();
    return request.access;
  },
);
