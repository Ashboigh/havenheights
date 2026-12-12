import { Module } from '@nestjs/common';

import { AuthModule } from '../auth';
import { CatalogController } from './catalog.controller';
import { PublicCatalogController } from './public-catalog.controller';
import { CatalogService } from './catalog.service';
import { PhotoWorkerService } from './photo-worker.service';

@Module({
  imports: [AuthModule],
  controllers: [CatalogController, PublicCatalogController],
  providers: [CatalogService, PhotoWorkerService],
  exports: [CatalogService],
})
export class CatalogModule {}
