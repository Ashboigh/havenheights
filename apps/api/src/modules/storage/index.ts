import { Global, Module } from '@nestjs/common';

import { APP_CONFIG } from '../../config/app-config.module';
import type { AppConfig } from '../../config/app-config';
import { StorageService } from './storage.service';

@Global()
@Module({
  providers: [
    {
      provide: StorageService,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new StorageService(config),
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}

export { StorageService };
