import { z } from 'zod';

/**
 * Environment contract for the API. Anything the process needs to boot is
 * declared here so a bad environment fails at startup, not on first request.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),

  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (value) => value.startsWith('postgresql://') || value.startsWith('postgres://'),
      'DATABASE_URL must be a PostgreSQL connection string',
    ),
  REDIS_URL: z
    .string()
    .min(1, 'REDIS_URL is required')
    .refine(
      (value) => value.startsWith('redis://') || value.startsWith('rediss://'),
      'REDIS_URL must be a Redis connection string',
    ),

  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_FROM: z.email().default('bookings@stayhub.local'),

  PAYSTACK_BASE_URL: z.url(),
  PAYSTACK_SECRET_KEY: z.string().min(1),

  SMS_BASE_URL: z.url(),
  SMS_SENDER_ID: z.string().min(1).max(11).default('Stayhub'),

  // Auth (P0-30). The secret must be long enough to make HS256 meaningful; a
  // production deployment injects it from the secrets manager.
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ISSUER: z.string().min(1).default('stayhub'),
  JWT_AUDIENCE: z.string().min(1).default('stayhub-api'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().min(3600).default(2_592_000),
  // Staff self-signup is disabled by default; enable it explicitly for local
  // development or a controlled bootstrap window.
  AUTH_SIGNUP_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  // P0-31: when true, staff sessions must satisfy 2FA before accessing the API.
  AUTH_2FA_ENFORCE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  // 32-byte key for field-level encryption (AES-256-GCM), base64 or hex.
  // Production injects this from the secrets manager / KMS-derived key.
  DATA_ENCRYPTION_KEY: z.string().min(1, 'DATA_ENCRYPTION_KEY is required'),

  // Outbox relay (P0-33). Uses DATABASE_URL by default; set OUTBOX_DATABASE_URL
  // to an owner/privileged connection when the runtime role is RLS-restricted.
  OUTBOX_DATABASE_URL: z.string().optional(),
  OUTBOX_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  OUTBOX_POLL_MS: z.coerce.number().int().min(100).max(60_000).default(1000),

  // Comma-separated browser origins allowed to call the API.
  CORS_ORIGINS: z.string().default('http://localhost:3001,http://localhost:3002'),

  // Observability (P0-53). Optional; when unset, telemetry is a no-op.
  SENTRY_DSN: z.string().url().optional().or(z.literal('')),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().optional().or(z.literal('')),

  // Object storage (P1-02). Local mode is used in dev/test when S3 is unset.
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ENDPOINT: z.string().url().optional().or(z.literal('')),
  STORAGE_PUBLIC_BASE_URL: z.string().url().optional().or(z.literal('')),
});

export type AppConfig = z.infer<typeof envSchema> & {
  dataEncryptionKey: Buffer;
  outboxDatabaseUrl: string;
  corsOrigins: string[];
  sentryDsn?: string;
  otelExporterOtlpEndpoint?: string;
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(env);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');

    throw new ConfigError(`Invalid environment configuration:\n${details}`);
  }

  const dataEncryptionKey = parseKey(result.data.DATA_ENCRYPTION_KEY);
  if (dataEncryptionKey.length !== 32) {
    throw new ConfigError(
      'Invalid environment configuration:\n  - DATA_ENCRYPTION_KEY: must decode to 32 bytes',
    );
  }

  const corsOrigins = result.data.CORS_ORIGINS.split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  const sentryDsn = result.data.SENTRY_DSN?.trim() || undefined;
  const otelExporterOtlpEndpoint = result.data.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() || undefined;

  return {
    ...result.data,
    dataEncryptionKey,
    outboxDatabaseUrl: result.data.OUTBOX_DATABASE_URL ?? result.data.DATABASE_URL,
    corsOrigins,
    sentryDsn,
    otelExporterOtlpEndpoint,
  };
}

function parseKey(value: string): Buffer {
  const trimmed = value.trim();

  if (/^[0-9a-f]{64}$/i.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  const base64 = Buffer.from(trimmed, 'base64');
  // Accept base64 values that encode exactly 32 bytes.
  if (
    base64.length === 32 &&
    base64.toString('base64').replace(/=+$/, '') === trimmed.replace(/=+$/, '')
  ) {
    return base64;
  }

  // Fall back: allow raw 32-char string only when explicitly 32 bytes UTF-8.
  const utf8 = Buffer.from(trimmed, 'utf8');
  if (utf8.length === 32) {
    return utf8;
  }

  // If it was base64-ish but a different length, report by decoded length.
  if (base64.length > 0 && /^[A-Za-z0-9+/]+=*$/.test(trimmed)) {
    return base64;
  }

  return utf8;
}
