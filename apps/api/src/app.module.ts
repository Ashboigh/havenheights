import { Module } from '@nestjs/common';

import { AppConfigModule } from './config/app-config.module';
import { HealthController } from './health.controller';
import { AuditModule } from './modules/audit';
import { AuthModule } from './modules/auth';
import { CatalogModule } from './modules/catalog';
import { DatabaseModule } from './modules/database';
import { IdempotencyModule } from './modules/idempotency';
import { OutboxModule } from './modules/outbox';
import { RbacModule } from './modules/rbac';
import { StorageModule } from './modules/storage';

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    AuditModule,
    OutboxModule,
    IdempotencyModule,
    AuthModule,
    RbacModule,
    StorageModule,
    CatalogModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
