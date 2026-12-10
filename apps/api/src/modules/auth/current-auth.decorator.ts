import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { AuthContext, RequestWithAuth } from './auth.types';

/** Injects the authenticated user/session set by `JwtAuthGuard`. */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext => {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    return request.auth as AuthContext;
  },
);
