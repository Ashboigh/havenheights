import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { Reflector } from '@nestjs/core';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs';

import type { RequestWithAuth } from '../auth';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- NestJS DI uses this class at runtime.
import { AuditService } from './audit.service';
import { AUDIT_ACTION_KEY, type AuditActionMetadata } from './audit-action.decorator';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.getAllAndOverride<AuditActionMetadata | undefined>(
      AUDIT_ACTION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!meta) {
      return next.handle();
    }

    const request = context
      .switchToHttp()
      .getRequest<RequestWithAuth & { auth?: { tenantId: string; userId: string } }>();
    const auth = request.auth;
    if (!auth) {
      return next.handle();
    }

    return next.handle().pipe(
      tap(() => {
        void this.audit
          .recordStandalone({
            tenantId: auth.tenantId,
            actorId: auth.userId,
            action: meta.action,
            entity: meta.entity,
          })
          .catch(() => undefined);
      }),
    );
  }
}
