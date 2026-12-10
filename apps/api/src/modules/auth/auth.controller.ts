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
  type LoginInput,
  type RefreshInput,
  type SignupInput,
} from './auth.schemas';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { AuthService } from './auth.service';
import { CurrentAuth } from './current-auth.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

/**
 * Staff auth endpoints (P0-30). 2FA enrolment (P0-31) and permission checks
 * (P0-32) build on the session established here.
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
  async me(@CurrentAuth() auth: AuthContext): Promise<MeResponse> {
    const result = await this.auth.me(auth);

    return {
      user: serializeUser(result.user),
      session: serializeSession(result.session),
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

interface MeResponse {
  user: UserResponse;
  session: SessionResponse;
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

function metaOf(request: RequestWithAuth): RequestMeta {
  const userAgent = request.headers['user-agent'];
  const resolvedUserAgent = Array.isArray(userAgent) ? userAgent[0] : userAgent;

  return {
    ip: request.ip ?? request.socket?.remoteAddress ?? null,
    userAgent: resolvedUserAgent?.slice(0, 512) ?? null,
  };
}
