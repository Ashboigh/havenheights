/* eslint-disable @typescript-eslint/no-explicit-any */
import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';

import { CurrentAuth, JwtAuthGuard } from '../auth';
import type { AuthContext } from '../auth';
import { PermissionsGuard, RequirePermission } from '../rbac';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { PricingService } from './pricing.service';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Post('units/:id/rate-rules')
  @RequirePermission('pricing:manage')
  createRateRule(@CurrentAuth() auth: AuthContext, @Param('id') unitId: string, @Body() body: any) {
    return this.pricing.createRateRule(auth.tenantId, auth.userId, { ...body, unitId });
  }

  @Get('units/:id/rate-rules')
  @RequirePermission('pricing:read')
  listRateRules(@CurrentAuth() auth: AuthContext, @Param('id') unitId: string) {
    return this.pricing.listRateRules(auth.tenantId, unitId);
  }

  @Post('fees')
  @RequirePermission('pricing:manage')
  createFee(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.pricing.createFee(auth.tenantId, auth.userId, body);
  }

  @Get('fees')
  @RequirePermission('pricing:read')
  listFees(@CurrentAuth() auth: AuthContext) {
    return this.pricing.listFees(auth.tenantId);
  }

  @Post('tax-rates')
  @RequirePermission('pricing:manage')
  createTaxRate(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.pricing.createTaxRate(auth.tenantId, auth.userId, body);
  }

  @Get('tax-rates')
  @RequirePermission('pricing:read')
  listTaxRates(@CurrentAuth() auth: AuthContext) {
    return this.pricing.listTaxRates(auth.tenantId);
  }

  @Post('cancellation-policies')
  @RequirePermission('pricing:manage')
  createPolicy(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.pricing.createCancellationPolicy(auth.tenantId, auth.userId, body);
  }

  @Get('cancellation-policies')
  @RequirePermission('pricing:read')
  listPolicies(@CurrentAuth() auth: AuthContext) {
    return this.pricing.listCancellationPolicies(auth.tenantId);
  }

  @Post('promo-codes')
  @RequirePermission('pricing:manage')
  createPromo(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.pricing.createPromoCode(auth.tenantId, auth.userId, body);
  }

  @Get('promo-codes')
  @RequirePermission('pricing:read')
  listPromos(@CurrentAuth() auth: AuthContext) {
    return this.pricing.listPromoCodes(auth.tenantId);
  }

  @Get('settings')
  @RequirePermission('pricing:read')
  getSettings(@CurrentAuth() auth: AuthContext) {
    return this.pricing.getSettings(auth.tenantId);
  }

  @Patch('settings')
  @RequirePermission('pricing:manage')
  updateSettings(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.pricing.updateSettings(auth.tenantId, auth.userId, body);
  }
}
