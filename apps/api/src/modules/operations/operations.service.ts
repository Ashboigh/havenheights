/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { type PrismaClient, withTenant } from '@stayhub/db';

import { DATABASE_CLIENT } from '../database';

@Injectable()
export class OperationsService {
  constructor(@Inject(DATABASE_CLIENT) private readonly db: PrismaClient) {}

  async dashboard(tenantId: string, propertyId?: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT
          COUNT(*) FILTER (WHERE status='CONFIRMED' AND lower(stay)=CURRENT_DATE) as arrivals,
          COUNT(*) FILTER (WHERE status='CONFIRMED' AND upper(stay)=CURRENT_DATE) as departures,
          COUNT(*) FILTER (WHERE status IN ('CONFIRMED','CHECKED_IN') AND stay @> CURRENT_DATE) as in_house,
          COALESCE(SUM(total_minor - paid_minor) FILTER (WHERE status IN ('CONFIRMED','PENDING_PAYMENT','PARTIALLY_PAID')),0) as balances_due_minor
         FROM bookings WHERE tenant_id=$1::uuid`,
        tenantId,
      );
      const r: any = (rows as any[])[0] ?? {};
      return {
        propertyId: propertyId ?? null,
        arrivals: Number(r.arrivals ?? 0),
        departures: Number(r.departures ?? 0),
        inHouse: Number(r.in_house ?? 0),
        balancesDueMinor: Number(r.balances_due_minor ?? 0),
      };
    });
  }

  async createHousekeepingTask(tenantId: string, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO housekeeping_tasks (id,tenant_id,unit_id,booking_id,type,status,due_at,assignee_id,notes) VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7::timestamptz,$8::uuid,$9)`,
        id,
        tenantId,
        input.unitId,
        input.bookingId ?? null,
        input.type ?? 'turnover',
        input.status ?? 'pending',
        input.dueAt ?? null,
        input.assigneeId ?? null,
        input.notes ?? null,
      );
      return { id, status: input.status ?? 'pending' };
    });
  }

  async listHousekeepingTasks(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      return tx.$queryRawUnsafe(
        `SELECT id, unit_id, booking_id, type, status, due_at, assignee_id, notes, created_at, completed_at FROM housekeeping_tasks WHERE tenant_id=$1::uuid ORDER BY created_at DESC LIMIT 200`,
        tenantId,
      );
    });
  }

  async createWorkOrder(tenantId: string, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO work_orders (id,tenant_id,property_id,unit_id,title,description,priority,status,assignee_id,cost_minor,currency) VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7,$8,$9::uuid,$10,$11)`,
        id,
        tenantId,
        input.propertyId,
        input.unitId ?? null,
        input.title,
        input.description ?? null,
        input.priority ?? 'medium',
        input.status ?? 'open',
        input.assigneeId ?? null,
        input.costMinor ?? null,
        input.currency ?? null,
      );
      return { id, status: input.status ?? 'open' };
    });
  }

  async listWorkOrders(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      return tx.$queryRawUnsafe(
        `SELECT id, property_id, unit_id, title, description, priority, status, assignee_id, cost_minor, currency, created_at FROM work_orders WHERE tenant_id=$1::uuid ORDER BY created_at DESC LIMIT 200`,
        tenantId,
      );
    });
  }
}
