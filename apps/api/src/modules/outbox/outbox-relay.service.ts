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

import type { AppConfig } from '../../config/app-config';
import { APP_CONFIG } from '../../config/app-config.module';

interface OutboxRow {
  id: string;
  tenantId: string;
  type: string;
  payload: unknown;
  createdAt: Date;
}

@Injectable()
export class OutboxRelayService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxRelayService.name);
  private connection?: IORedis;
  private workerConnection?: IORedis;
  private queue?: Queue;
  private worker?: Worker;
  private db?: PrismaClient;
  private timer?: NodeJS.Timeout;
  private draining = false;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async onModuleInit(): Promise<void> {
    if (!this.config.OUTBOX_ENABLED) {
      this.logger.log('Outbox relay disabled (OUTBOX_ENABLED=false).');
      return;
    }

    this.connection = new IORedis(this.config.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
    this.workerConnection = this.connection.duplicate();
    this.queue = new Queue('outbox', { connection: this.connection });
    this.worker = new Worker(
      'outbox',
      async (job) => {
        // P0-33 delivers the relay/worker plumbing. Domain consumers subscribe by
        // event type in later phases; for now we record delivery.
        this.logger.log(`outbox delivered ${job.name} (${job.id})`);
      },
      { connection: this.workerConnection },
    );

    this.worker.on('error', (error) => {
      this.logger.error(`Outbox worker error: ${error.message}`);
    });

    // Privileged connection so the relay can see unpublished rows across tenants.
    this.db = createDbClient(this.config.outboxDatabaseUrl);

    this.timer = setInterval(() => {
      void this.drainOnce().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Outbox relay drain failed: ${message}`);
      });
    }, this.config.OUTBOX_POLL_MS);

    // Kick once on startup.
    void this.drainOnce().catch(() => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.worker?.close();
    await this.queue?.close();
    await this.workerConnection?.quit();
    await this.connection?.quit();
    await this.db?.$disconnect();
  }

  async drainOnce(): Promise<number> {
    if (!this.queue || !this.db || this.draining) {
      return 0;
    }

    this.draining = true;
    try {
      const rows = await this.db.outboxEvent.findMany({
        where: { publishedAt: null },
        orderBy: { createdAt: 'asc' },
        take: 50,
        select: {
          id: true,
          tenantId: true,
          type: true,
          payload: true,
          createdAt: true,
        },
      });

      if (rows.length === 0) return 0;

      for (const row of rows as OutboxRow[]) {
        await this.queue.add(row.type, row, {
          jobId: row.id,
          removeOnComplete: 1000,
          removeOnFail: 5000,
        });
        await this.db.outboxEvent.update({
          where: { id: row.id },
          data: { publishedAt: new Date() },
        });
      }

      return rows.length;
    } finally {
      this.draining = false;
    }
  }
}
