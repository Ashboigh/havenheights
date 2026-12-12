import { Module } from '@nestjs/common';

import { AppConfigModule } from './config/app-config.module';
import { HealthController } from './health.controller';
import { AuditModule } from './modules/audit';
import { AuthModule } from './modules/auth';
import { BookingsModule } from './modules/bookings';
import { CatalogModule } from './modules/catalog';
import { PricingModule } from './modules/pricing';
import { GuestsModule } from './modules/guests';
import { PaymentsModule } from './modules/payments';
import { LedgerModule } from './modules/ledger';
import { OperationsModule } from './modules/operations';
import { ChannelsModule } from './modules/channels';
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
    BookingsModule,
    PricingModule,
    GuestsModule,
    PaymentsModule,
    LedgerModule,
    OperationsModule,
    ChannelsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
