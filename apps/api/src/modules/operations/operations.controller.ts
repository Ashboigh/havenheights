/* eslint-disable @typescript-eslint/no-explicit-any */
import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentAuth, JwtAuthGuard } from '../auth';
import type { AuthContext } from '../auth';
import { PermissionsGuard, RequirePermission } from '../rbac';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { OperationsService } from './operations.service';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OperationsController {
  constructor(private readonly ops: OperationsService) {}

  @Get('dashboard')
  @RequirePermission('booking:read')
  dashboard(@CurrentAuth() auth: AuthContext, @Query('propertyId') propertyId?: string) {
    return this.ops.dashboard(auth.tenantId, propertyId);
  }

  @Post('housekeeping/tasks')
  @RequirePermission('booking:manage')
  createTask(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.ops.createHousekeepingTask(auth.tenantId, body);
  }

  @Get('housekeeping/tasks')
  @RequirePermission('booking:read')
  listTasks(@CurrentAuth() auth: AuthContext) {
    return this.ops.listHousekeepingTasks(auth.tenantId);
  }

  @Post('work-orders')
  @RequirePermission('booking:manage')
  createWorkOrder(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.ops.createWorkOrder(auth.tenantId, body);
  }

  @Get('work-orders')
  @RequirePermission('booking:read')
  listWorkOrders(@CurrentAuth() auth: AuthContext) {
    return this.ops.listWorkOrders(auth.tenantId);
  }

  @Patch('housekeeping/tasks/:id')
  @RequirePermission('booking:manage')
  updateTask(@CurrentAuth() auth: AuthContext, @Param('id') id: string, @Body() body: any) {
    return this.ops.updateHousekeepingTask(auth.tenantId, id, body);
  }

  @Patch('work-orders/:id')
  @RequirePermission('booking:manage')
  updateWorkOrder(@CurrentAuth() auth: AuthContext, @Param('id') id: string, @Body() body: any) {
    return this.ops.updateWorkOrder(auth.tenantId, id, body);
  }

  @Post('night-audit/run')
  @RequirePermission('booking:manage')
  runNightAudit(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.ops.runNightAudit(auth.tenantId, body);
  }

  @Post('notifications')
  @RequirePermission('booking:manage')
  queueNotification(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.ops.queueNotification(auth.tenantId, body);
  }

  @Post('bookings/:id/check-in')
  @RequirePermission('booking:manage')
  checkIn(@CurrentAuth() auth: AuthContext, @Param('id') id: string, @Body() body: any) {
    return this.ops.checkIn(auth.tenantId, id, body ?? {});
  }

  @Post('bookings/:id/check-out')
  @RequirePermission('booking:manage')
  checkOut(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.ops.checkOut(auth.tenantId, id);
  }

  @Post('bookings/:id/no-show')
  @RequirePermission('booking:manage')
  noShow(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.ops.markNoShow(auth.tenantId, id);
  }

  @Post('reports/kpi-daily/refresh')
  @RequirePermission('booking:read')
  refreshKpi(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.ops.refreshKpiDaily(auth.tenantId, body);
  }

  @Post('privacy-requests')
  @RequirePermission('booking:manage')
  privacyRequest(@CurrentAuth() auth: AuthContext, @Body() body: any) {
    return this.ops.createPrivacyRequest(auth.tenantId, body);
  }
}
