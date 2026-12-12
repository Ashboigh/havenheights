/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';

import { createDbClient, type PrismaClient } from '@stayhub/db';
import { APP_CONFIG } from '../../config/app-config.module';
import type { AppConfig } from '../../config/app-config';
import { AuditService } from '../audit';
import { OutboxService } from '../outbox';
import { BookingsService } from './bookings.service';

@Injectable()
export class HoldExpiryWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HoldExpiryWorkerService.name);
  private worker?: Worker;
  private queue?: Queue;
  private redis?: IORedis;
  private db?: PrismaClient;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async onModuleInit() {
    if (!this.config.OUTBOX_ENABLED) return;
    this.redis = new IORedis(this.config.REDIS_URL, { maxRetriesPerRequest: null });
    this.queue = new Queue('hold-expiry', { connection: this.redis });
    this.db = createDbClient(this.config.outboxDatabaseUrl);
    const svc = new BookingsService(
      this.db,
      new AuditService(this.db as any),
      new OutboxService(this.db as any),
    );
    this.worker = new Worker(
      'hold-expiry',
      async () => {
        // expire holds for all tenants by scanning distinct tenant ids
        const tenants = await (this.db as any).tenant.findMany({ select: { id: true } });
        for (const t of tenants as any[]) {
          const r = await svc.expireHolds(t.id);
          if (r.expired > 0) this.logger.log(`expired ${r.expired} holds for tenant ${t.id}`);
        }
      },
      { connection: this.redis },
    );
    await this.queue.add('expire', {}, { repeat: { every: 60_000 }, jobId: 'hold-expiry-repeat' });
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    await this.db?.$disconnect();
    await this.redis?.quit();
  }
}
