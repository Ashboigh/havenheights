import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { JwtService } from '@nestjs/jwt';

import type { AppConfig } from '../../config/app-config';
import { APP_CONFIG } from '../../config/app-config.module';

/**
 * Issues and verifies short-lived access tokens (P0-30, docs/09).
 *
 * HS256 is fine for a single deployable; the secret comes from validated config
 * and a production deployment injects it from the secrets manager.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AccessTokenClaims {
  userId: string;
  tenantId: string;
  sessionId: string;
}

interface AccessTokenPayload {
  sub: unknown;
  tid: unknown;
  sid: unknown;
  typ: unknown;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async signAccessToken(claims: AccessTokenClaims): Promise<{ token: string; expiresIn: number }> {
    const expiresIn = this.config.ACCESS_TOKEN_TTL_SECONDS;
    const token = await this.jwt.signAsync(
      {
        sub: claims.userId,
        tid: claims.tenantId,
        sid: claims.sessionId,
        typ: 'access',
      },
      {
        algorithm: 'HS256',
        secret: this.config.JWT_SECRET,
        issuer: this.config.JWT_ISSUER,
        audience: this.config.JWT_AUDIENCE,
        expiresIn,
      },
    );

    return { token, expiresIn };
  }

  async verifyAccessToken(token: string): Promise<AccessTokenClaims> {
    let payload: AccessTokenPayload;

    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        algorithms: ['HS256'],
        secret: this.config.JWT_SECRET,
        issuer: this.config.JWT_ISSUER,
        audience: this.config.JWT_AUDIENCE,
      });
    } catch {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'The access token is invalid or has expired.',
      });
    }

    if (
      payload.typ !== 'access' ||
      typeof payload.sub !== 'string' ||
      typeof payload.tid !== 'string' ||
      typeof payload.sid !== 'string' ||
      !UUID_PATTERN.test(payload.sub) ||
      !UUID_PATTERN.test(payload.tid) ||
      !UUID_PATTERN.test(payload.sid)
    ) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'The access token is invalid or has expired.',
      });
    }

    return {
      userId: payload.sub,
      tenantId: payload.tid,
      sessionId: payload.sid,
    };
  }
}
