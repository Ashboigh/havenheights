import { Module } from '@nestjs/common';

import { AppConfigModule } from './config/app-config.module';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth';
import { DatabaseModule } from './modules/database';
import { RbacModule } from './modules/rbac';

@Module({
  imports: [AppConfigModule, DatabaseModule, AuthModule, RbacModule],
  controllers: [HealthController],
})
export class AppModule {}
