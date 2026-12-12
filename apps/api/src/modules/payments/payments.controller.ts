/* eslint-disable @typescript-eslint/no-explicit-any */
import { Body, Controller, Post, UseGuards } from '@nestjs/common';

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
}
