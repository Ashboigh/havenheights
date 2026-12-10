import { createHash } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  UnprocessableEntityException,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { Reflector } from '@nestjs/core';
import type { Observable } from 'rxjs';
import { of, throwError } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';

import { withTenant, type PrismaClient } from '@stayhub/db';

import { DATABASE_CLIENT } from '../database';
import type { RequestWithAuth } from '../auth';
import { IDEMPOTENT_KEY } from './idempotent.decorator';

interface HttpResponseLike {
  statusCode?: number;
  status(code: number): this;
}

interface RequestLike extends RequestWithAuth {
  method: string;
  originalUrl?: string;
  url: string;
  body?: unknown;
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const required = this.reflector.getAllAndOverride<boolean>(IDEMPOTENT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!required) {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<RequestLike>();
    const response = http.getResponse<HttpResponseLike>();
    const auth = request.auth;

    if (!auth) {
      throw new BadRequestException({
        code: 'AUTH_REQUIRED',
        message: 'Idempotent requests must be authenticated.',
      });
    }

    const key = headerValue(request.headers['idempotency-key']);
    if (!key) {
      throw new BadRequestException({
        code: 'IDEMPOTENCY_KEY_REQUIRED',
        message: 'Idempotency-Key header is required.',
      });
    }
    if (key.length > 200) {
      throw new BadRequestException({
        code: 'IDEMPOTENCY_KEY_INVALID',
        message: 'Idempotency-Key header is too long.',
      });
    }

    const requestHash = hashRequest(request);

    const existing = await withTenant(this.db, auth.tenantId, async (tx) => {
      const row = await tx.idempotencyKey.findUnique({
        where: { tenantId_key: { tenantId: auth.tenantId, key } },
        select: { requestHash: true, response: true, statusCode: true },
      });

      if (row) {
        return row;
      }

      await tx.idempotencyKey.create({
        data: {
          tenantId: auth.tenantId,
          key,
          requestHash,
          response: undefined,
          statusCode: null,
        },
      });

      return null;
    });

    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new UnprocessableEntityException({
          code: 'IDEMPOTENCY_MISMATCH',
          message: 'Idempotency-Key was already used with a different request body.',
        });
      }

      if (existing.response === null || existing.statusCode === null) {
        throw new ConflictException({
          code: 'IDEMPOTENCY_IN_PROGRESS',
          message: 'A request with this Idempotency-Key is already in progress.',
        });
      }

      if (existing.statusCode && response.status) {
        response.status(existing.statusCode);
      }
      return of(existing.response);
    }

    return next.handle().pipe(
      mergeMap(async (body) => {
        const statusCode = response.statusCode ?? 200;
        await withTenant(this.db, auth.tenantId, async (tx) => {
          await tx.idempotencyKey.update({
            where: { tenantId_key: { tenantId: auth.tenantId, key } },
            data: { response: body as object, statusCode },
          });
        });
        return body;
      }),
      catchError((err: unknown) => {
        // Release the key so the client can retry after a failed attempt.
        void withTenant(this.db, auth.tenantId, async (tx) => {
          await tx.idempotencyKey.deleteMany({
            where: { tenantId: auth.tenantId, key, statusCode: null },
          });
        }).catch(() => undefined);

        if (err instanceof Error) {
          return throwError(() => err);
        }
        return throwError(() => new HttpException('Request failed', 500));
      }),
    );
  }
}

function headerValue(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

function hashRequest(request: RequestLike): string {
  const payload = stableStringify({
    method: request.method.toUpperCase(),
    path: request.originalUrl ?? request.url,
    body: request.body ?? null,
  });
  return createHash('sha256').update(payload).digest('hex');
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(record[k])}`).join(',')}}`;
}
