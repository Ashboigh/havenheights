/* eslint-disable @typescript-eslint/no-explicit-any */
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';

import { CurrentAuth, JwtAuthGuard } from '../auth';
import type { AuthContext } from '../auth';
import { PermissionsGuard, RequirePermission } from '../rbac';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { PaymentsService } from './payments.service';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('payments/manual')
  @RequirePermission('booking:manage')
  recordManual(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.payments.recordManualPayment(auth.tenantId, auth.userId, body);
  }

  @Post('payments/paystack/initialize')
  @RequirePermission('booking:manage')
  createPaystackIntent(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.payments.createPaystackIntent(auth.tenantId, auth.userId, body);
  }

  @Post('payments/paystack/verify')
  @RequirePermission('booking:manage')
  verifyPaystack(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.payments.verifyPaystackAndApply(auth.tenantId, auth.userId, body);
  }

  @Get('bookings/:id/folio')
  @RequirePermission('booking:read')
  listFolio(@CurrentAuth() auth: AuthContext, @Param('id') bookingId: string) {
    return this.payments.listFolio(auth.tenantId, bookingId);
  }

  @Post('bookings/:id/folio')
  @RequirePermission('booking:manage')
  addFolio(@CurrentAuth() auth: AuthContext, @Param('id') bookingId: string, @Body() body: any) {
    return this.payments.addFolioItem(auth.tenantId, auth.userId, { ...body, bookingId });
  }

  @Post('refunds')
  @RequirePermission('booking:manage')
  createRefund(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.payments.createRefund(auth.tenantId, auth.userId, body);
  }

  @Post('refunds/:id/approve')
  @RequirePermission('booking:manage')
  approveRefund(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.payments.approveRefund(auth.tenantId, auth.userId, id);
  }

  @Post('bookings/:id/payment-schedule')
  @RequirePermission('booking:manage')
  createSchedule(
    @CurrentAuth() auth: AuthContext,
    @Param('id') bookingId: string,
    @Body() body: any,
  ) {
    return this.payments.createSchedule(auth.tenantId, { ...body, bookingId });
  }

  @Get('bookings/:id/payment-schedule')
  @RequirePermission('booking:read')
  listSchedules(@CurrentAuth() auth: AuthContext, @Param('id') bookingId: string) {
    return this.payments.listSchedules(auth.tenantId, bookingId);
  }

  @Post('payments/:id/receipt')
  @RequirePermission('booking:manage')
  createReceipt(@CurrentAuth() auth: AuthContext, @Param('id') paymentId: string) {
    return this.payments.createReceipt(auth.tenantId, paymentId);
  }

  @Post('disputes')
  @RequirePermission('booking:manage')
  recordDispute(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.payments.recordDispute(auth.tenantId, body);
  }

  @Get('reports/reconciliation')
  @RequirePermission('booking:read')
  reconciliation(@CurrentAuth() auth: AuthContext) {
    return this.payments.reconciliationSummary(auth.tenantId);
  }

  @Get('reports/nightly-integrity')
  @RequirePermission('booking:read')
  nightlyIntegrity(@CurrentAuth() auth: AuthContext) {
    return this.payments.nightlyIntegrityCheck(auth.tenantId);
  }
}
