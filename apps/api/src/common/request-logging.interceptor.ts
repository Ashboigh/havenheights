import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

import type { RequestWithCorrelation } from './correlation-id.middleware';

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithCorrelation & { method?: string; url?: string }>();
    const response = http.getResponse<{ statusCode?: number }>();
    const start = Date.now();

    return next.handle().pipe(
      tap(() => {
        this.logger.log(
          JSON.stringify({
            msg: 'request_completed',
            correlation_id: request.correlationId ?? null,
            method: request.method,
            path: request.url,
            status: response.statusCode ?? 200,
            duration_ms: Date.now() - start,
          }),
        );
      }),
    );
  }
}
