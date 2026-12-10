import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { ZodBody, ZodValidationPipe } from '../../common/zod-validation.pipe';
import type {
  AuthResult,
  AuthContext,
  RequestMeta,
  RequestWithAuth,
  SessionSummary,
} from './auth.types';
import {
  LoginSchema,
  LogoutSchema,
  RefreshSchema,
  SessionIdSchema,
  SignupSchema,
  TwoFactorCodeSchema,
  TwoFactorVerifySchema,
  type LoginInput,
  type RefreshInput,
  type SignupInput,
  type TwoFactorCodeInput,
  type TwoFactorVerifyInput,
} from './auth.schemas';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { AuthService, type TwoFactorStatus } from './auth.service';
import { AllowPendingTwoFactor } from './allow-pending-2fa.decorator';
import { CurrentAuth } from './current-auth.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { RbacService } from '../rbac';

/**
 * Staff auth endpoints (P0-30) and 2FA (P0-31).
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly rbac: RbacService,
  ) {}

  @Post('signup')
  async signup(
    @Body(ZodBody(SignupSchema)) body: SignupInput,
    @Req() request: RequestWithAuth,
  ): Promise<AuthResponse> {
    return serialize(await this.auth.signup(body, metaOf(request)));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(ZodBody(LoginSchema)) body: LoginInput,
    @Req() request: RequestWithAuth,
  ): Promise<AuthResponse> {
    return serialize(await this.auth.login(body, metaOf(request)));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body(ZodBody(RefreshSchema)) body: RefreshInput,
    @Req() request: RequestWithAuth,
  ): Promise<AuthResponse> {
    return serialize(await this.auth.refresh(body.refreshToken, metaOf(request)));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Body(ZodBody(LogoutSchema)) body: RefreshInput): Promise<void> {
    await this.auth.logout(body.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @AllowPendingTwoFactor()
  async me(@CurrentAuth() auth: AuthContext): Promise<MeResponse> {
    const [result, access] = await Promise.all([
      this.auth.me(auth),
      this.rbac.resolveAccess(auth.tenantId, auth.userId),
    ]);

    const permissions = new Set<string>();
    for (const assignment of access.assignments) {
      for (const permission of assignment.permissions) permissions.add(permission);
    }

    return {
      user: serializeUser(result.user),
      session: serializeSession(result.session),
      two_factor: serializeTwoFactor(result.twoFactor),
      roles: access.assignments.map((a) => ({
        id: a.roleId,
        name: a.roleName,
        scope_type: a.scopeType,
        scope_id: a.scopeId,
      })),
      permissions: [...permissions].sort(),
    };
  }

  @Get('sessions')
  @UseGuards(JwtAuthGuard)
  async sessions(@CurrentAuth() auth: AuthContext): Promise<{ data: SessionResponse[] }> {
    const sessions = await this.auth.listSessions(auth);
    return { data: sessions.map(serializeSession) };
  }

  @Delete('sessions/:id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeSession(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ZodValidationPipe(SessionIdSchema)) sessionId: string,
  ): Promise<void> {
    await this.auth.revokeSession(auth, sessionId);
  }

  @Get('2fa/status')
  @UseGuards(JwtAuthGuard)
  @AllowPendingTwoFactor()
  async twoFactorStatus(@CurrentAuth() auth: AuthContext): Promise<TwoFactorStatusResponse> {
    return serializeTwoFactor(await this.auth.getTwoFactorStatus(auth));
  }

  @Post('2fa/enroll')
  @UseGuards(JwtAuthGuard)
  @AllowPendingTwoFactor()
  async enrollTwoFactor(@CurrentAuth() auth: AuthContext): Promise<TwoFactorEnrollResponse> {
    const result = await this.auth.enrollTwoFactor(auth);
    return {
      otpauth_url: result.otpauthUrl,
      secret: result.secret,
      issuer: result.issuer,
    };
  }

  @Post('2fa/confirm')
  @UseGuards(JwtAuthGuard)
  @AllowPendingTwoFactor()
  async confirmTwoFactor(
    @CurrentAuth() auth: AuthContext,
    @Body(ZodBody(TwoFactorCodeSchema)) body: TwoFactorCodeInput,
  ): Promise<TwoFactorConfirmResponse> {
    const result = await this.auth.confirmTwoFactor(auth, body.code);
    return {
      recovery_codes: result.recoveryCodes,
      two_factor: serializeTwoFactor(result.status),
    };
  }

  @Post('2fa/verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @AllowPendingTwoFactor()
  async verifyTwoFactor(
    @CurrentAuth() auth: AuthContext,
    @Body(ZodBody(TwoFactorVerifySchema)) body: TwoFactorVerifyInput,
  ): Promise<TwoFactorStatusResponse> {
    return serializeTwoFactor(await this.auth.verifyTwoFactor(auth, body));
  }
}

interface UserResponse {
  id: string;
  tenant_id: string;
  email: string | null;
  name: string;
  kind: string;
  status: string;
}

interface SessionResponse {
  id: string;
  user_agent: string | null;
  ip: string | null;
  created_at: string;
  expires_at: string;
  current: boolean;
}

interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_expires_at: string;
  session_id: string;
  user: UserResponse;
}

interface TwoFactorStatusResponse {
  enrolled: boolean;
  enforced: boolean;
  verified: boolean;
}

interface MeRoleResponse {
  id: string;
  name: string;
  scope_type: string;
  scope_id: string | null;
}

interface MeResponse {
  user: UserResponse;
  session: SessionResponse;
  two_factor: TwoFactorStatusResponse;
  roles: MeRoleResponse[];
  permissions: string[];
}

interface TwoFactorEnrollResponse {
  otpauth_url: string;
  secret: string;
  issuer: string;
}

interface TwoFactorConfirmResponse {
  recovery_codes: string[];
  two_factor: TwoFactorStatusResponse;
}

function serialize(result: AuthResult): AuthResponse {
  return {
    access_token: result.accessToken,
    refresh_token: result.refreshToken,
    token_type: result.tokenType,
    expires_in: result.expiresIn,
    refresh_expires_at: result.refreshExpiresAt.toISOString(),
    session_id: result.sessionId,
    user: serializeUser(result.user),
  };
}

function serializeUser(user: AuthResult['user']): UserResponse {
  return {
    id: user.id,
    tenant_id: user.tenantId,
    email: user.email,
    name: user.name,
    kind: user.kind,
    status: user.status,
  };
}

function serializeSession(session: SessionSummary): SessionResponse {
  return {
    id: session.id,
    user_agent: session.userAgent,
    ip: session.ip,
    created_at: session.createdAt.toISOString(),
    expires_at: session.expiresAt.toISOString(),
    current: session.current,
  };
}

function serializeTwoFactor(status: TwoFactorStatus): TwoFactorStatusResponse {
  return {
    enrolled: status.enrolled,
    enforced: status.enforced,
    verified: status.verified,
  };
}

function metaOf(request: RequestWithAuth): RequestMeta {
  const userAgent = request.headers['user-agent'];
  const resolvedUserAgent = Array.isArray(userAgent) ? userAgent[0] : userAgent;

  return {
    ip: request.ip ?? request.socket?.remoteAddress ?? null,
    userAgent: resolvedUserAgent?.slice(0, 512) ?? null,
  };
}
