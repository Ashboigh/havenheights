/* eslint-disable @typescript-eslint/no-explicit-any */
import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';

import { CurrentAuth, JwtAuthGuard } from '../auth';
import type { AuthContext } from '../auth';
import { PermissionsGuard, RequirePermission } from '../rbac';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { ChannelsService } from './channels.service';

@Controller()
export class ChannelsController {
  constructor(private readonly channels: ChannelsService) {}

  @Post('channels/feeds')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('booking:manage')
  createFeed(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.channels.createFeed(auth.tenantId, body);
  }

  @Get('channels/feeds')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('booking:read')
  listFeeds(@CurrentAuth() auth: AuthContext, @Query('unitId') unitId?: string) {
    return this.channels.listFeeds(auth.tenantId, unitId);
  }

  @Get('public/ical/:tenantId/:unitId/:token.ics')
  async exportIcal(
    @Param('tenantId') tenantId: string,
    @Param('unitId') unitId: string,
    @Param('token') token: string,
    @Res() res: any,
  ) {
    const ical = await this.channels.exportIcal(tenantId, unitId, token);
    if (!ical) return res.status(404).send('Not found');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    return res.send(ical);
  }

  @Post('channels/feeds/:id/sync')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('booking:manage')
  syncFeed(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.channels.syncImportFeed(auth.tenantId, id);
  }
}
