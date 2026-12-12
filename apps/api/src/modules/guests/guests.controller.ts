/* eslint-disable @typescript-eslint/no-explicit-any */
import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';

import { CurrentAuth, JwtAuthGuard } from '../auth';
import type { AuthContext } from '../auth';
import { PermissionsGuard, RequirePermission } from '../rbac';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { GuestsService } from './guests.service';

@Controller()
export class GuestsController {
  constructor(private readonly guests: GuestsService) {}

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('guests')
  @RequirePermission('booking:read')
  create(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.guests.create(auth.tenantId, auth.userId, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get('guests')
  @RequirePermission('booking:read')
  list(@CurrentAuth() auth: AuthContext) {
    return this.guests.list(auth.tenantId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get('guests/:id')
  @RequirePermission('booking:read')
  get(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.guests.get(auth.tenantId, id);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('guests/:id/consents')
  @RequirePermission('booking:manage')
  addConsent(@CurrentAuth() auth: AuthContext, @Param('id') id: string, @Body() body: any) {
    return this.guests.addConsent(auth.tenantId, auth.userId, id, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get('guests/:id/consents')
  @RequirePermission('booking:read')
  listConsents(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.guests.listConsents(auth.tenantId, id);
  }

  // P1-31: guest OTP (public; tenantId passed explicitly for now)
  @Post('public/guest-otp/request')
  requestOtp(@Body() body: any) {
    return this.guests.requestOtp(body.tenantId, { phone: body.phone, email: body.email });
  }

  @Post('public/guest-otp/verify')
  verifyOtp(@Body() body: any) {
    return this.guests.verifyOtp(body.tenantId, {
      phone: body.phone,
      email: body.email,
      code: body.code,
    });
  }
}
