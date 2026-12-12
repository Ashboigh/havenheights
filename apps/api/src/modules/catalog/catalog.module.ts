import { Module } from '@nestjs/common';

import { AuthModule } from '../auth';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { PhotoWorkerService } from './photo-worker.service';

@Module({
  imports: [AuthModule],
  controllers: [CatalogController],
  providers: [CatalogService, PhotoWorkerService],
  exports: [CatalogService],
})
export class CatalogModule {}
