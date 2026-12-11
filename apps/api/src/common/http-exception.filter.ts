import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';

import type { RequestWithCorrelation } from './correlation-id.middleware';
import { captureApiException } from '../observability/sentry';

interface ErrorBody {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown> | unknown[];
    correlation_id: string;
  };
}

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  412: 'PRECONDITION_FAILED',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR',
};

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<{ status(code: number): { json(body: unknown): void } }>();
    const request = ctx.getRequest<RequestWithCorrelation & { method?: string; url?: string }>();

    const correlationId = request.correlationId ?? 'unknown';
    const { status, code, message, details } = normalize(exception);

    if (status >= 500) {
      const err = exception instanceof Error ? exception : undefined;
      this.logger.error(
        JSON.stringify({
          msg: 'request_failed',
          correlation_id: correlationId,
          method: request.method,
          path: request.url,
          status,
          code,
          error: err?.message,
          stack: err?.stack,
        }),
      );
      captureApiException(exception, correlationId);
    }

    const body: ErrorBody = {
      error: {
        code,
        message,
        details,
        correlation_id: correlationId,
      },
    };

    response.status(status).json(body);
  }
}

function normalize(exception: unknown): {
  status: number;
  code: string;
  message: string;
  details: Record<string, unknown> | unknown[];
} {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const res = exception.getResponse();

    if (typeof res === 'string') {
      return {
        status,
        code: STATUS_CODES[status] ?? 'HTTP_ERROR',
        message: res,
        details: {},
      };
    }

    if (res && typeof res === 'object') {
      const obj = res as Record<string, unknown>;
      const code = typeof obj.code === 'string' ? obj.code : (STATUS_CODES[status] ?? 'HTTP_ERROR');
      const message =
        typeof obj.message === 'string'
          ? obj.message
          : Array.isArray(obj.message)
            ? 'Request validation failed.'
            : exception.message || 'Request failed.';

      const details = normalizeDetails(obj.details, obj.message);

      return { status, code, message, details };
    }
  }

  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred.',
    details: {},
  };
}

function normalizeDetails(details: unknown, message: unknown): Record<string, unknown> | unknown[] {
  if (Array.isArray(details)) return details;
  if (details && typeof details === 'object') return details as Record<string, unknown>;
  if (Array.isArray(message)) return { issues: message };
  return {};
}
