import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import 'reflect-metadata';

import { AppModule } from './app.module';
import { CorrelationIdMiddleware } from './common/correlation-id.middleware';
import { HttpErrorFilter } from './common/http-exception.filter';
import { RequestLoggingInterceptor } from './common/request-logging.interceptor';
import type { AppConfig } from './config/app-config';
import { APP_CONFIG } from './config/app-config.module';
import { initSentry } from './observability/sentry';

// Local development convenience: load the repo-root .env when present. Real
// environments inject variables; existing values are never overridden.
const envFile = resolve(__dirname, '../../../.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();

  const correlation = new CorrelationIdMiddleware();
  app.use(correlation.use.bind(correlation));
  app.useGlobalFilters(new HttpErrorFilter());
  app.useGlobalInterceptors(new RequestLoggingInterceptor());

  const config = app.get<AppConfig>(APP_CONFIG);
  initSentry(config);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Stayhub API')
    .setDescription('Stayhub booking platform API (P1 draft)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    useGlobalPrefix: true,
    jsonDocumentUrl: 'openapi.json',
  });
  SwaggerModule.setup('api/docs', app, document, { jsonDocumentUrl: 'openapi.json' });

  app.enableCors({
    origin: config.corsOrigins,
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Correlation-Id'],
  });
  await app.listen(config.PORT);

  console.log(`[api] listening on http://localhost:${config.PORT}/v1`);
}

void bootstrap();
