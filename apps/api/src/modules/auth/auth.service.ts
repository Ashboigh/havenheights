import { isIP } from 'node:net';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import {
  hashPassword,
  verifyPassword,
  withTenant,
  type DbTransaction,
  type PrismaClient,
} from '@stayhub/db';

import type { AppConfig } from '../../config/app-config';
import { APP_CONFIG } from '../../config/app-config.module';
import { DATABASE_CLIENT } from '../database';
import type {
  AuthContext,
  AuthResult,
  PublicUser,
  RequestMeta,
  SessionSummary,
} from './auth.types';
import { decryptSecret, encryptSecret, hashRecoveryCode } from './crypto';
import {
  formatRefreshToken,
  generateRefreshSecret,
  hashRefreshSecret,
  parseRefreshToken,
  refreshHashesMatch,
} from './refresh-token';
import type { LoginInput, SignupInput, TwoFactorVerifyInput } from './auth.schemas';
import { generateRecoveryCodes, generateTotpSecret, verifyTotpCode } from './totp';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { TokenService } from './token.service';

/**
 * Staff authentication (P0-30) and 2FA (P0-31).
 *
 * - Argon2id password hashes (docs/09).
 * - 15-minute JWT access tokens; refresh tokens are opaque, stored hashed and
 *   rotated on every use.
 * - Presenting a previously rotated refresh token revokes the whole session
 *   (reuse detection).
 * - TOTP secrets are encrypted at rest (AES-256-GCM); recovery codes are stored
 *   as SHA-256 hashes and are single-use.
 * - Every query runs through `withTenant()`, so RLS also isolates auth rows.
 */

const USER_SELECT = {
  id: true,
  tenantId: true,
  email: true,
  name: true,
  kind: true,
  status: true,
};

const LOGIN_USER_SELECT = {
  ...USER_SELECT,
  passwordHash: true,
  totpSecretEnc: true,
  totpConfirmedAt: true,
};

// Always run Argon2 on login, even for an unknown email, so response time does
// not reveal whether an account exists. This hash is for a random placeholder.
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$g+yUIhwVaxNTUJ1qccfUJw$yYx4iVZVP12hdz54u9IUfo399XGwnekaVuqbjW+WWT8';

type AuditAction =
  | 'auth.signup'
  | 'auth.login'
  | 'auth.refresh'
  | 'auth.refresh_reuse'
  | 'auth.logout'
  | 'auth.session_revoked'
  | 'auth.2fa_enrolled'
  | 'auth.2fa_confirmed'
  | 'auth.2fa_verified'
  | 'auth.2fa_recovery_code_used';

interface AuditInput {
  tenantId: string;
  actorId: string | null;
  actorIp: string | null;
  action: AuditAction;
  entity: 'user' | 'session';
  entityId: string;
  after?: Record<string, unknown>;
}

type RefreshOutcome =
  | { kind: 'invalid' }
  | { kind: 'expired' }
  | { kind: 'inactive' }
  | { kind: 'reuse' }
  | {
      kind: 'rotated';
      sessionId: string;
      refreshToken: string;
      refreshExpiresAt: Date;
      user: PublicUser;
    };

export interface TwoFactorStatus {
  enrolled: boolean;
  enforced: boolean;
  verified: boolean;
}

export interface TwoFactorEnrollResult {
  otpauthUrl: string;
  secret: string;
  issuer: string;
}

export interface TwoFactorConfirmResult {
  recoveryCodes: string[];
  status: TwoFactorStatus;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly tokens: TokenService,
  ) {}

  async signup(input: SignupInput, meta: RequestMeta): Promise<AuthResult> {
    if (!this.config.AUTH_SIGNUP_ENABLED) {
      throw new ForbiddenException({
        code: 'SIGNUP_DISABLED',
        message: 'Staff self-signup is disabled.',
      });
    }

    const tenantId = input.tenantId;
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    const actorIp = normaliseIp(meta.ip);
    const passwordHash = await hashPassword(input.password);

    const secret = generateRefreshSecret();
    const refreshHash = hashRefreshSecret(secret);
    const refreshExpiresAt = this.refreshExpiry();
    const twoFactorVerifiedAt = this.config.AUTH_2FA_ENFORCE ? null : new Date();

    let created: { user: PublicUser; sessionId: string } | null;
    try {
      created = await withTenant(this.db, tenantId, async (tx) => {
        const tenant = await tx.tenant.findUnique({
          where: { id: tenantId },
          select: { id: true },
        });

        if (!tenant) {
          return null;
        }

        const existing = await tx.user.findFirst({
          where: { tenantId, email },
          select: { id: true },
        });

        if (existing) {
          throw new ConflictException({
            code: 'EMAIL_TAKEN',
            message: 'An account with that email already exists.',
          });
        }

        const user = await tx.user.create({
          data: {
            tenantId,
            email,
            name,
            passwordHash,
            kind: 'staff',
            status: 'active',
            lastLoginAt: new Date(),
          },
          select: USER_SELECT,
        });

        const session = await tx.session.create({
          data: {
            tenantId,
            userId: user.id,
            refreshHash,
            userAgent: meta.userAgent,
            ip: actorIp,
            expiresAt: refreshExpiresAt,
            twoFactorVerifiedAt,
          },
          select: { id: true },
        });

        await this.audit(tx, {
          tenantId,
          actorId: user.id,
          actorIp,
          action: 'auth.signup',
          entity: 'user',
          entityId: user.id,
          after: { email },
        });

        await tx.outboxEvent.create({
          data: {
            tenantId,
            type: 'identity.user.created',
            payload: { userId: user.id, email, name, kind: 'staff' },
          },
        });

        return { user, sessionId: session.id };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'EMAIL_TAKEN',
          message: 'An account with that email already exists.',
        });
      }
      throw error;
    }

    if (!created) {
      throw new NotFoundException({
        code: 'TENANT_NOT_FOUND',
        message: 'The requested workspace does not exist.',
      });
    }

    return this.issue(created.user, created.sessionId, refreshExpiresAt, secret);
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthResult> {
    const tenantId = input.tenantId;
    const email = input.email.trim().toLowerCase();
    const actorIp = normaliseIp(meta.ip);

    const user = await withTenant(this.db, tenantId, (tx) =>
      tx.user.findFirst({
        where: { tenantId, email },
        select: LOGIN_USER_SELECT,
      }),
    );

    const passwordHash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
    const passwordOk = await verifyPassword(passwordHash, input.password);

    if (
      !user ||
      !user.passwordHash ||
      user.kind !== 'staff' ||
      user.status !== 'active' ||
      !passwordOk
    ) {
      throw invalidCredentials();
    }

    const secret = generateRefreshSecret();
    const refreshHash = hashRefreshSecret(secret);
    const refreshExpiresAt = this.refreshExpiry();
    const needsTwoFactor = user.totpConfirmedAt !== null || this.config.AUTH_2FA_ENFORCE;
    const twoFactorVerifiedAt = needsTwoFactor ? null : new Date();

    const sessionId = await withTenant(this.db, tenantId, async (tx) => {
      const session = await tx.session.create({
        data: {
          tenantId,
          userId: user.id,
          refreshHash,
          userAgent: meta.userAgent,
          ip: actorIp,
          expiresAt: refreshExpiresAt,
          twoFactorVerifiedAt,
        },
        select: { id: true },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
        select: { id: true },
      });

      await this.audit(tx, {
        tenantId,
        actorId: user.id,
        actorIp,
        action: 'auth.login',
        entity: 'user',
        entityId: user.id,
        after: { twoFactorRequired: needsTwoFactor },
      });

      return session.id;
    });

    return this.issue(toPublicUser(user), sessionId, refreshExpiresAt, secret);
  }

  async refresh(refreshToken: string, meta: RequestMeta): Promise<AuthResult> {
    const parts = parseRefreshToken(refreshToken);

    if (!parts) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'The refresh token is invalid.',
      });
    }

    const presentedHash = hashRefreshSecret(parts.secret);
    const actorIp = normaliseIp(meta.ip);
    const now = new Date();

    const outcome = await withTenant(
      this.db,
      parts.tenantId,
      async (tx): Promise<RefreshOutcome> => {
        const session = await tx.session.findFirst({
          where: { tenantId: parts.tenantId, id: parts.sessionId },
          select: {
            id: true,
            userId: true,
            refreshHash: true,
            expiresAt: true,
            revokedAt: true,
            user: { select: USER_SELECT },
          },
        });

        if (!session || session.revokedAt) {
          return { kind: 'invalid' };
        }

        if (session.expiresAt.getTime() <= now.getTime()) {
          return { kind: 'expired' };
        }

        if (session.user.kind !== 'staff' || session.user.status !== 'active') {
          await revoke(tx, session.id, now);
          return { kind: 'inactive' };
        }

        if (!refreshHashesMatch(session.refreshHash, presentedHash)) {
          // A rotated (or stolen) token was replayed: revoke the whole session.
          await revoke(tx, session.id, now);
          await this.audit(tx, {
            tenantId: parts.tenantId,
            actorId: session.userId,
            actorIp,
            action: 'auth.refresh_reuse',
            entity: 'session',
            entityId: session.id,
          });
          return { kind: 'reuse' };
        }

        const secret = generateRefreshSecret();
        const refreshHash = hashRefreshSecret(secret);
        const refreshExpiresAt = this.refreshExpiry();

        const rotated = await tx.session.updateMany({
          where: {
            id: session.id,
            tenantId: parts.tenantId,
            refreshHash: session.refreshHash,
            revokedAt: null,
          },
          data: { refreshHash, expiresAt: refreshExpiresAt },
        });

        if (rotated.count === 0) {
          // Lost a concurrent rotation race; treat it as reuse.
          await revoke(tx, session.id, now);
          await this.audit(tx, {
            tenantId: parts.tenantId,
            actorId: session.userId,
            actorIp,
            action: 'auth.refresh_reuse',
            entity: 'session',
            entityId: session.id,
          });
          return { kind: 'reuse' };
        }

        await this.audit(tx, {
          tenantId: parts.tenantId,
          actorId: session.userId,
          actorIp,
          action: 'auth.refresh',
          entity: 'session',
          entityId: session.id,
        });

        return {
          kind: 'rotated',
          sessionId: session.id,
          refreshToken: formatRefreshToken({
            tenantId: parts.tenantId,
            sessionId: session.id,
            secret,
          }),
          refreshExpiresAt,
          user: session.user,
        };
      },
    );

    if (outcome.kind === 'reuse') {
      throw new UnauthorizedException({
        code: 'REFRESH_REUSE_DETECTED',
        message: 'Refresh token reuse detected; the session has been revoked.',
      });
    }

    if (outcome.kind === 'inactive') {
      throw new UnauthorizedException({
        code: 'ACCOUNT_INACTIVE',
        message: 'This account is no longer active.',
      });
    }

    if (outcome.kind !== 'rotated') {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'The refresh token is invalid or has expired.',
      });
    }

    const { token, expiresIn } = await this.tokens.signAccessToken({
      userId: outcome.user.id,
      tenantId: parts.tenantId,
      sessionId: outcome.sessionId,
    });

    return {
      accessToken: token,
      refreshToken: outcome.refreshToken,
      tokenType: 'Bearer',
      expiresIn,
      refreshExpiresAt: outcome.refreshExpiresAt,
      sessionId: outcome.sessionId,
      user: outcome.user,
    };
  }

  async logout(refreshToken: string): Promise<void> {
    const parts = parseRefreshToken(refreshToken);

    if (!parts) {
      return;
    }

    const refreshHash = hashRefreshSecret(parts.secret);
    const now = new Date();

    await withTenant(this.db, parts.tenantId, async (tx) => {
      const session = await tx.session.findFirst({
        where: {
          tenantId: parts.tenantId,
          id: parts.sessionId,
          refreshHash,
          revokedAt: null,
        },
        select: { id: true, userId: true },
      });

      if (!session) {
        return;
      }

      await revoke(tx, session.id, now);
      await this.audit(tx, {
        tenantId: parts.tenantId,
        actorId: session.userId,
        actorIp: null,
        action: 'auth.logout',
        entity: 'session',
        entityId: session.id,
      });
    });
  }

  async me(
    auth: AuthContext,
  ): Promise<{ user: PublicUser; session: SessionSummary; twoFactor: TwoFactorStatus }> {
    const result = await withTenant(this.db, auth.tenantId, (tx) =>
      tx.session.findFirst({
        where: { tenantId: auth.tenantId, id: auth.sessionId, userId: auth.userId },
        select: {
          id: true,
          userAgent: true,
          ip: true,
          createdAt: true,
          expiresAt: true,
          twoFactorVerifiedAt: true,
          user: { select: { ...USER_SELECT, totpConfirmedAt: true } },
        },
      }),
    );

    if (!result) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'The session is no longer valid.',
      });
    }

    return {
      user: toPublicUser(result.user),
      session: {
        id: result.id,
        userAgent: result.userAgent,
        ip: result.ip,
        createdAt: result.createdAt,
        expiresAt: result.expiresAt,
        current: true,
      },
      twoFactor: {
        enrolled: result.user.totpConfirmedAt !== null,
        enforced: this.config.AUTH_2FA_ENFORCE,
        verified: result.twoFactorVerifiedAt !== null,
      },
    };
  }

  async listSessions(auth: AuthContext): Promise<SessionSummary[]> {
    const sessions = await withTenant(this.db, auth.tenantId, (tx) =>
      tx.session.findMany({
        where: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          userAgent: true,
          ip: true,
          createdAt: true,
          expiresAt: true,
        },
      }),
    );

    return sessions.map((session) => ({
      ...session,
      current: session.id === auth.sessionId,
    }));
  }

  async revokeSession(auth: AuthContext, sessionId: string): Promise<void> {
    const revoked = await withTenant(this.db, auth.tenantId, async (tx) => {
      const result = await tx.session.updateMany({
        where: {
          id: sessionId,
          tenantId: auth.tenantId,
          userId: auth.userId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      if (result.count > 0) {
        await this.audit(tx, {
          tenantId: auth.tenantId,
          actorId: auth.userId,
          actorIp: null,
          action: 'auth.session_revoked',
          entity: 'session',
          entityId: sessionId,
        });
      }

      return result.count;
    });

    if (revoked === 0) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'That session does not exist or has already been revoked.',
      });
    }
  }

  async getTwoFactorStatus(auth: AuthContext): Promise<TwoFactorStatus> {
    const result = await withTenant(this.db, auth.tenantId, (tx) =>
      tx.session.findFirst({
        where: { tenantId: auth.tenantId, id: auth.sessionId, userId: auth.userId },
        select: {
          twoFactorVerifiedAt: true,
          user: { select: { totpConfirmedAt: true } },
        },
      }),
    );

    if (!result) {
      throw unauthenticated();
    }

    return {
      enrolled: result.user.totpConfirmedAt !== null,
      enforced: this.config.AUTH_2FA_ENFORCE,
      verified: result.twoFactorVerifiedAt !== null,
    };
  }

  async enrollTwoFactor(auth: AuthContext): Promise<TwoFactorEnrollResult> {
    const user = await withTenant(this.db, auth.tenantId, (tx) =>
      tx.user.findFirst({
        where: { id: auth.userId, tenantId: auth.tenantId, kind: 'staff', status: 'active' },
        select: { id: true, email: true, totpConfirmedAt: true },
      }),
    );

    if (!user) {
      throw unauthenticated();
    }

    if (user.totpConfirmedAt) {
      throw new ConflictException({
        code: 'TWO_FACTOR_ALREADY_ENROLLED',
        message: 'Two-factor authentication is already enrolled for this account.',
      });
    }

    const accountName = user.email ?? user.id;
    const totp = generateTotpSecret(accountName, this.config.JWT_ISSUER);
    const encrypted = encryptSecret(totp.secret, this.config.dataEncryptionKey);

    await withTenant(this.db, auth.tenantId, async (tx) => {
      await tx.user.update({
        where: { id: auth.userId },
        data: { totpSecretEnc: new Uint8Array(encrypted), totpConfirmedAt: null },
      });

      await this.audit(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorIp: null,
        action: 'auth.2fa_enrolled',
        entity: 'user',
        entityId: auth.userId,
      });
    });

    return {
      otpauthUrl: totp.otpauthUrl,
      secret: totp.base32,
      issuer: this.config.JWT_ISSUER,
    };
  }

  async confirmTwoFactor(auth: AuthContext, code: string): Promise<TwoFactorConfirmResult> {
    const recoveryCodes = generateRecoveryCodes(8);
    const recoveryHashes = recoveryCodes.map(hashRecoveryCode);
    const now = new Date();

    await withTenant(this.db, auth.tenantId, async (tx) => {
      const user = await tx.user.findFirst({
        where: { id: auth.userId, tenantId: auth.tenantId, kind: 'staff', status: 'active' },
        select: { id: true, totpSecretEnc: true, totpConfirmedAt: true },
      });

      if (!user || !user.totpSecretEnc) {
        throw new BadRequestException({
          code: 'TWO_FACTOR_NOT_ENROLLED',
          message: 'Start 2FA enrolment before confirming a code.',
        });
      }

      if (user.totpConfirmedAt) {
        throw new ConflictException({
          code: 'TWO_FACTOR_ALREADY_ENROLLED',
          message: 'Two-factor authentication is already enrolled for this account.',
        });
      }

      const secret = decryptSecret(user.totpSecretEnc, this.config.dataEncryptionKey);
      if (!verifyTotpCode(secret, code)) {
        throw new BadRequestException({
          code: 'TWO_FACTOR_CODE_INVALID',
          message: 'The verification code is invalid.',
        });
      }

      await tx.user.update({
        where: { id: auth.userId },
        data: { totpConfirmedAt: now },
      });

      // Replace any previous unused recovery codes for a clean slate.
      await tx.userRecoveryCode.deleteMany({
        where: { tenantId: auth.tenantId, userId: auth.userId },
      });
      await tx.userRecoveryCode.createMany({
        data: recoveryHashes.map((codeHash) => ({
          tenantId: auth.tenantId,
          userId: auth.userId,
          codeHash,
        })),
      });

      // Confirming 2FA proves possession; mark this session verified.
      await tx.session.updateMany({
        where: { id: auth.sessionId, tenantId: auth.tenantId, userId: auth.userId },
        data: { twoFactorVerifiedAt: now },
      });

      await this.audit(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorIp: null,
        action: 'auth.2fa_confirmed',
        entity: 'user',
        entityId: auth.userId,
      });
    });

    return {
      recoveryCodes,
      status: { enrolled: true, enforced: this.config.AUTH_2FA_ENFORCE, verified: true },
    };
  }

  async verifyTwoFactor(auth: AuthContext, input: TwoFactorVerifyInput): Promise<TwoFactorStatus> {
    const now = new Date();

    await withTenant(this.db, auth.tenantId, async (tx) => {
      const session = await tx.session.findFirst({
        where: { id: auth.sessionId, tenantId: auth.tenantId, userId: auth.userId },
        select: {
          id: true,
          revokedAt: true,
          expiresAt: true,
          twoFactorVerifiedAt: true,
          user: {
            select: {
              id: true,
              kind: true,
              status: true,
              totpSecretEnc: true,
              totpConfirmedAt: true,
            },
          },
        },
      });

      if (!session || session.revokedAt || session.expiresAt.getTime() <= now.getTime()) {
        throw unauthenticated();
      }
      if (session.user.kind !== 'staff' || session.user.status !== 'active') {
        throw unauthenticated();
      }
      if (session.twoFactorVerifiedAt) {
        return { alreadyVerified: true as const };
      }
      if (!session.user.totpConfirmedAt || !session.user.totpSecretEnc) {
        throw new BadRequestException({
          code: 'TWO_FACTOR_NOT_ENROLLED',
          message: 'Two-factor authentication is not enrolled for this account.',
        });
      }

      if (input.method === 'recovery_code') {
        const codeHash = hashRecoveryCode(input.code);
        const consumed = await tx.userRecoveryCode.updateMany({
          where: {
            tenantId: auth.tenantId,
            userId: auth.userId,
            codeHash,
            usedAt: null,
          },
          data: { usedAt: now },
        });

        if (consumed.count === 0) {
          throw new BadRequestException({
            code: 'TWO_FACTOR_CODE_INVALID',
            message: 'The recovery code is invalid or has already been used.',
          });
        }

        await this.audit(tx, {
          tenantId: auth.tenantId,
          actorId: auth.userId,
          actorIp: null,
          action: 'auth.2fa_recovery_code_used',
          entity: 'session',
          entityId: auth.sessionId,
        });
      } else {
        const secret = decryptSecret(session.user.totpSecretEnc, this.config.dataEncryptionKey);
        if (!verifyTotpCode(secret, input.code)) {
          throw new BadRequestException({
            code: 'TWO_FACTOR_CODE_INVALID',
            message: 'The verification code is invalid.',
          });
        }
      }

      await tx.session.updateMany({
        where: { id: auth.sessionId, tenantId: auth.tenantId, revokedAt: null },
        data: { twoFactorVerifiedAt: now },
      });

      await this.audit(tx, {
        tenantId: auth.tenantId,
        actorId: auth.userId,
        actorIp: null,
        action: 'auth.2fa_verified',
        entity: 'session',
        entityId: auth.sessionId,
        after: { method: input.method },
      });

      return { alreadyVerified: false as const };
    });

    return {
      enrolled: true,
      enforced: this.config.AUTH_2FA_ENFORCE,
      verified: true,
    };
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.config.REFRESH_TOKEN_TTL_SECONDS * 1000);
  }

  private async issue(
    user: PublicUser,
    sessionId: string,
    refreshExpiresAt: Date,
    refreshSecret: string,
  ): Promise<AuthResult> {
    const { token, expiresIn } = await this.tokens.signAccessToken({
      userId: user.id,
      tenantId: user.tenantId,
      sessionId,
    });

    return {
      accessToken: token,
      refreshToken: formatRefreshToken({
        tenantId: user.tenantId,
        sessionId,
        secret: refreshSecret,
      }),
      tokenType: 'Bearer',
      expiresIn,
      refreshExpiresAt,
      sessionId,
      user,
    };
  }

  private async audit(tx: DbTransaction, input: AuditInput): Promise<void> {
    await tx.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorId: input.actorId,
        actorIp: input.actorIp,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        after: input.after as object | undefined,
      },
    });
  }
}

function toPublicUser(user: PublicUser): PublicUser {
  return {
    id: user.id,
    tenantId: user.tenantId,
    email: user.email,
    name: user.name,
    kind: user.kind,
    status: user.status,
  };
}

async function revoke(tx: DbTransaction, sessionId: string, at: Date): Promise<void> {
  await tx.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: at },
  });
}

function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'INVALID_CREDENTIALS',
    message: 'Email or password is incorrect.',
  });
}

function unauthenticated(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'UNAUTHENTICATED',
    message: 'Authentication is required.',
  });
}

function normaliseIp(ip: string | null | undefined): string | null {
  if (!ip) {
    return null;
  }

  return isIP(ip) ? ip : null;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}
