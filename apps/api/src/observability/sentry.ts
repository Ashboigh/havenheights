import * as Sentry from '@sentry/node';

import type { AppConfig } from '../config/app-config';

let enabled = false;

export function initSentry(config: Pick<AppConfig, 'sentryDsn' | 'NODE_ENV'>): void {
  if (!config.sentryDsn) return;
  Sentry.init({
    dsn: config.sentryDsn,
    environment: config.NODE_ENV,
    tracesSampleRate: 0,
  });
  enabled = true;
}

export function captureApiException(error: unknown, correlationId?: string): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    if (correlationId) scope.setTag('correlation_id', correlationId);
    Sentry.captureException(error);
  });
}
