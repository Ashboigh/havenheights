import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { CurrentAuth, JwtAuthGuard } from '../auth';
import type { AuthContext } from '../auth';
import { PermissionsGuard, RequirePermission } from '../rbac';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { StorageService } from '../storage';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { CatalogService } from './catalog.service';
import {
  confirmPhotoSchema,
  createPhotoUploadSchema,
  createPropertySchema,
  createUnitSchema,
  importCsvSchema,
  reorderPhotosSchema,
  updatePropertySchema,
  updateUnitSchema,
} from './catalog.schemas';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly storage: StorageService,
  ) {}

  @Get('catalog/amenities')
  @RequirePermission('property:read')
  listAmenities() {
    return [
      'wifi',
      'ac',
      'parking',
      'pool',
      'kitchen',
      'washer',
      'tv',
      'generator',
      'security',
      'breakfast',
    ];
  }

  @Post('imports/properties-units')
  @RequirePermission('property:manage')
  importPropertiesUnits(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(importCsvSchema)) body: { csv: string; dryRun: boolean },
  ) {
    return this.catalog.importPropertiesUnitsCsv(auth.tenantId, auth.userId, body.csv, body.dryRun);
  }

  @Get('properties')
  @RequirePermission('property:read')
  listProperties(@CurrentAuth() auth: AuthContext) {
    return this.catalog.listProperties(auth.tenantId);
  }

  @Post('properties')
  @RequirePermission('property:manage')
  createProperty(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createPropertySchema)) body: Record<string, unknown>,
  ) {
    return this.catalog.createProperty(auth.tenantId, auth.userId, body);
  }

  @Get('properties/:id')
  @RequirePermission('property:read')
  getProperty(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.catalog.getProperty(auth.tenantId, id);
  }

  @Patch('properties/:id')
  @RequirePermission('property:manage')
  updateProperty(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updatePropertySchema)) body: Record<string, unknown>,
  ) {
    return this.catalog.updateProperty(auth.tenantId, auth.userId, id, body);
  }

  @Get('units')
  @RequirePermission('unit:read')
  listUnits(
    @CurrentAuth() auth: AuthContext,
    @Query('propertyId') propertyId?: string,
    @Query('amenity') amenity?: string,
  ) {
    return this.catalog.listUnits(auth.tenantId, propertyId, amenity);
  }

  @Post('units')
  @RequirePermission('unit:manage')
  createUnit(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(createUnitSchema)) body: Record<string, unknown>,
  ) {
    return this.catalog.createUnit(auth.tenantId, auth.userId, body);
  }

  @Get('units/:id')
  @RequirePermission('unit:read')
  getUnit(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.catalog.getUnit(auth.tenantId, id);
  }

  @Patch('units/:id')
  @RequirePermission('unit:manage')
  updateUnit(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateUnitSchema)) body: Record<string, unknown>,
  ) {
    return this.catalog.updateUnit(auth.tenantId, auth.userId, id, body);
  }

  @Get('units/:id/photos')
  @RequirePermission('unit:read')
  listUnitPhotos(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.catalog.listUnitPhotos(auth.tenantId, id);
  }

  @Post('units/:id/photos/upload-url')
  @RequirePermission('unit:manage')
  createUnitPhotoUpload(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createPhotoUploadSchema)) body: Record<string, unknown>,
  ) {
    return this.storage.createSignedUpload(String(body.fileName), String(body.contentType));
  }

  @Post('units/:id/photos')
  @RequirePermission('unit:manage')
  confirmUnitPhoto(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(confirmPhotoSchema)) body: { key: string; publicUrl: string },
  ) {
    return this.catalog.createPhotoUpload(auth.tenantId, auth.userId, id, body);
  }

  @Patch('units/:id/photos/reorder')
  @RequirePermission('unit:manage')
  reorderUnitPhotos(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(reorderPhotosSchema)) body: { photoIds: string[] },
  ) {
    return this.catalog.reorderUnitPhotos(auth.tenantId, auth.userId, id, body.photoIds);
  }
}
