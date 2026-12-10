import { Module } from '@nestjs/common';

import { AppConfigModule } from './config/app-config.module';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth';
import { DatabaseModule } from './modules/database';

@Module({
  imports: [AppConfigModule, DatabaseModule, AuthModule],
  controllers: [HealthController],
})
export class AppModule {}
