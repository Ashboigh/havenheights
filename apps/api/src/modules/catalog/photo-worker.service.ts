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
import sharp from 'sharp';
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

import { createDbClient, type PrismaClient, withTenant } from '@stayhub/db';
import { APP_CONFIG } from '../../config/app-config.module';
import type { AppConfig } from '../../config/app-config';

interface PhotoJob {
  tenantId: string;
  photoId: string;
  key: string;
}

@Injectable()
export class PhotoWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PhotoWorkerService.name);
  private worker?: Worker<PhotoJob>;
  private queue?: Queue<PhotoJob>;
  private redis?: IORedis;
  private db?: PrismaClient;
  private s3?: S3Client;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  getQueue() {
    return this.queue;
  }

  async onModuleInit() {
    if (!this.config.OUTBOX_ENABLED) return;
    this.redis = new IORedis(this.config.REDIS_URL, { maxRetriesPerRequest: null });
    this.queue = new Queue<PhotoJob>('photos', { connection: this.redis });
    this.db = createDbClient(this.config.outboxDatabaseUrl);
    if (this.config.STORAGE_DRIVER === 's3' && this.config.S3_BUCKET) {
      this.s3 = new S3Client({
        region: this.config.S3_REGION ?? 'us-east-1',
        endpoint: this.config.S3_ENDPOINT || undefined,
        forcePathStyle: !!this.config.S3_ENDPOINT,
      });
    }
    this.worker = new Worker<PhotoJob>(
      'photos',
      async (job) => {
        if (!this.db) return;
        if (!this.s3 || !this.config.S3_BUCKET) {
          await withTenant(this.db, job.data.tenantId, async (tx) => {
            await (tx as any).unitPhoto.update({
              where: { id: job.data.photoId },
              data: { status: 'ready' },
            });
          });
          return;
        }
        const bucket = this.config.S3_BUCKET;
        const got = await this.s3.send(new GetObjectCommand({ Bucket: bucket, Key: job.data.key }));
        const body = await got.Body?.transformToByteArray();
        if (!body) throw new Error('empty photo body');
        const webp = await sharp(Buffer.from(body))
          .rotate()
          .resize({ width: 1600, withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        const webpKey = job.data.key.replace(/\.[^.]+$/, '') + '.webp';
        await this.s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: webpKey,
            Body: webp,
            ContentType: 'image/webp',
          }),
        );
        const base = this.config.STORAGE_PUBLIC_BASE_URL || `https://${bucket}.s3.amazonaws.com`;
        await withTenant(this.db, job.data.tenantId, async (tx) => {
          await (tx as any).unitPhoto.update({
            where: { id: job.data.photoId },
            data: {
              url: `${base}/${webpKey}`,
              storageKey: webpKey,
              status: 'ready',
              contentType: 'image/webp',
            },
          });
        });
      },
      { connection: this.redis },
    );
    this.worker.on('failed', (job, err) =>
      this.logger.error(`photo job failed ${job?.id}: ${err.message}`),
    );
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    await this.db?.$disconnect();
    await this.redis?.quit();
  }
}
