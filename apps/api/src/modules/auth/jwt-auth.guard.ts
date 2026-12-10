import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { Reflector } from '@nestjs/core';

import { withTenant, type PrismaClient } from '@stayhub/db';

import type { AppConfig } from '../../config/app-config';
import { APP_CONFIG } from '../../config/app-config.module';
import { DATABASE_CLIENT } from '../database';
import { ALLOW_PENDING_2FA_KEY } from './allow-pending-2fa.decorator';
import type { AuthContext, RequestWithAuth } from './auth.types';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { TokenService } from './token.service';

/**
 * Verifies the Bearer token and that its session is still live (P0-30).
 *
 * Checking the session on every request is what makes revocation take effect
 * immediately instead of waiting for the access token to expire. It is one
 * indexed lookup inside a tenant-scoped transaction.
 *
 * P0-31: when 2FA is enforced, protected routes require a 2FA-verified session
 * unless marked with @AllowPendingTwoFactor().
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly tokens: TokenService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const header = request.headers.authorization;
    const token = bearerToken(Array.isArray(header) ? header[0] : header);

    if (!token) {
      throw unauthenticated();
    }

    const claims = await this.tokens.verifyAccessToken(token);

    const session = await withTenant(this.db, claims.tenantId, (tx) =>
      tx.session.findFirst({
        where: {
          id: claims.sessionId,
          tenantId: claims.tenantId,
          userId: claims.userId,
        },
        select: { revokedAt: true, expiresAt: true, twoFactorVerifiedAt: true },
      }),
    );

    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      throw unauthenticated();
    }

    const allowPending2fa = this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_2FA_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (this.config.AUTH_2FA_ENFORCE && !session.twoFactorVerifiedAt && !allowPending2fa) {
      throw new ForbiddenException({
        code: 'TWO_FACTOR_REQUIRED',
        message: 'Two-factor authentication is required before accessing this resource.',
      });
    }

    const auth: AuthContext = {
      userId: claims.userId,
      tenantId: claims.tenantId,
      sessionId: claims.sessionId,
      twoFactorVerified: session.twoFactorVerifiedAt !== null,
    };
    request.auth = auth;

    return true;
  }
}

function bearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }

  const [scheme, value] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !value) {
    return null;
  }

  return value;
}

function unauthenticated(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'UNAUTHENTICATED',
    message: 'Authentication is required.',
  });
}
