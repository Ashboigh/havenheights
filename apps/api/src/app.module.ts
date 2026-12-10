import { Module } from '@nestjs/common';

import { AppConfigModule } from './config/app-config.module';
import { HealthController } from './health.controller';
import { AuditModule } from './modules/audit';
import { AuthModule } from './modules/auth';
import { DatabaseModule } from './modules/database';
import { OutboxModule } from './modules/outbox';
import { RbacModule } from './modules/rbac';

@Module({
  imports: [AppConfigModule, DatabaseModule, AuditModule, OutboxModule, AuthModule, RbacModule],
  controllers: [HealthController],
})
export class AppModule {}
