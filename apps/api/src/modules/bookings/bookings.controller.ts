/* eslint-disable @typescript-eslint/no-explicit-any */
import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentAuth, JwtAuthGuard } from '../auth';
import type { AuthContext } from '../auth';
import { PermissionsGuard, RequirePermission } from '../rbac';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { BookingsService } from './bookings.service';

@Controller()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get('availability')
  searchAvailability(
    @Query('checkIn') checkIn: string,
    @Query('checkOut') checkOut: string,
    @Query('guests') guests?: string,
    @Query('tenantId') tenantId?: string,
  ) {
    // Public search for now uses tenantId query; staff path can use auth. Simplified for P1.
    if (!tenantId) return { error: 'tenantId required' };
    return this.bookings.checkAvailability(tenantId, {
      checkIn,
      checkOut,
      guests: guests ? Number(guests) : undefined,
    });
  }

  @Get('units/:id/quote')
  quote(
    @Query('tenantId') tenantId: string,
    @Param('id') unitId: string,
    @Query('checkIn') checkIn: string,
    @Query('checkOut') checkOut: string,
    @Query('adults') adults: string,
    @Query('children') children?: string,
    @Query('promoCode') promoCode?: string,
  ) {
    return this.bookings.quote(tenantId, unitId, {
      checkIn,
      checkOut,
      adults: Number(adults ?? 1),
      children: children ? Number(children) : 0,
      promoCode,
    });
  }

  @Post('public/bookings')
  createPublicBooking(@Body() body: any) {
    return this.bookings.createBooking(body.tenantId, undefined, body);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get('bookings')
  @RequirePermission('booking:read')
  listBookings(@CurrentAuth() auth: AuthContext) {
    return this.bookings.listBookings(auth.tenantId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('bookings')
  @RequirePermission('booking:create')
  createBooking(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.bookings.createBooking(auth.tenantId, auth.userId, body);
  }

  @Post('public/bookings/lookup')
  lookupPublicBooking(@Body() body: any) {
    return this.bookings.lookupBookingPublic(body.tenantId, {
      reference: body.reference,
      email: body.email,
      phone: body.phone,
    });
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get('bookings/:id')
  @RequirePermission('booking:read')
  getBooking(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.bookings.getBooking(auth.tenantId, id);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('bookings/:id/cancel')
  @RequirePermission('booking:cancel')
  cancelBooking(@CurrentAuth() auth: AuthContext, @Param('id') id: string, @Body() body: any) {
    return this.bookings.cancelBooking(auth.tenantId, auth.userId, id, body?.reason);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('bookings/:id/confirm')
  @RequirePermission('booking:confirm')
  confirmBooking(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.bookings.confirmBooking(auth.tenantId, auth.userId, id);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('units/:id/blocks')
  @RequirePermission('unit:manage')
  createBlock(@CurrentAuth() auth: AuthContext, @Param('id') unitId: string, @Body() body: any) {
    return this.bookings.createManualBlock(auth.tenantId, auth.userId, { unitId, ...body });
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('bookings/expire-holds')
  @RequirePermission('booking:manage')
  expireHolds(@CurrentAuth() auth: AuthContext) {
    return this.bookings.expireHolds(auth.tenantId);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('bookings/:id/accept')
  @RequirePermission('booking:manage')
  acceptRequest(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.bookings.acceptRequest(auth.tenantId, auth.userId, id);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('bookings/:id/decline')
  @RequirePermission('booking:manage')
  declineRequest(@CurrentAuth() auth: AuthContext, @Param('id') id: string, @Body() body: any) {
    return this.bookings.declineRequest(auth.tenantId, auth.userId, id, body?.reason);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Post('bookings/:id/modify')
  @RequirePermission('booking:manage')
  modifyBooking(@CurrentAuth() auth: AuthContext, @Param('id') id: string, @Body() body: any) {
    return this.bookings.modifyBooking(auth.tenantId, auth.userId, id, body);
  }
}
