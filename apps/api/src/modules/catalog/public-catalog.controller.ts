import { Controller, Get, Param, Query } from '@nestjs/common';

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { CatalogService } from './catalog.service';

@Controller('public')
export class PublicCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('properties')
  listProperties(@Query('tenantId') tenantId: string) {
    return this.catalog.listProperties(tenantId);
  }

  @Get('units')
  listUnits(@Query('tenantId') tenantId: string, @Query('propertyId') propertyId?: string) {
    return this.catalog.listUnits(tenantId, propertyId);
  }

  @Get('units/:id')
  getUnit(@Query('tenantId') tenantId: string, @Param('id') id: string) {
    return this.catalog.getUnit(tenantId, id);
  }
}
