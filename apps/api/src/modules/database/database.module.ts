import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';

import { createDbClient, type PrismaClient } from '@stayhub/db';

import type { AppConfig } from '../../config/app-config';
import { APP_CONFIG } from '../../config/app-config.module';

/**
 * One Prisma client per process (P0-30).
 *
 * The connection string is `DATABASE_URL`, which is the non-owner `stayhub_app`
 * role in every environment. That is what makes Row Level Security apply to
 * application queries; the owner role is reserved for migrations and seeding.
 */
export const DATABASE_CLIENT = Symbol('DATABASE_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => createDbClient(config.DATABASE_URL),
    },
  ],
  exports: [DATABASE_CLIENT],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DATABASE_CLIENT) private readonly db: PrismaClient) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.$disconnect();
  }
}
