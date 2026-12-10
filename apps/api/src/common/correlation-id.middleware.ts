import { randomUUID } from 'node:crypto';
import type { NestMiddleware } from '@nestjs/common';
import { Injectable } from '@nestjs/common';

export const CORRELATION_ID_HEADER = 'x-correlation-id';

export interface RequestWithCorrelation {
  headers: Record<string, string | string[] | undefined>;
  correlationId?: string;
}

export interface ResponseWithCorrelation {
  setHeader(name: string, value: string): void;
}

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: RequestWithCorrelation, res: ResponseWithCorrelation, next: () => void): void {
    const incoming =
      headerValue(req.headers[CORRELATION_ID_HEADER]) ?? headerValue(req.headers['x-request-id']);
    const correlationId = incoming && isSafeCorrelationId(incoming) ? incoming : randomUUID();

    req.correlationId = correlationId;
    res.setHeader(CORRELATION_ID_HEADER, correlationId);
    next();
  }
}

function headerValue(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

function isSafeCorrelationId(value: string): boolean {
  return /^[a-zA-Z0-9._:-]{1,128}$/.test(value);
}
