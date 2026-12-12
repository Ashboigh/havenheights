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

  async updateHousekeepingTask(tenantId: string, id: string, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      await tx.$executeRawUnsafe(
        `UPDATE housekeeping_tasks SET status=COALESCE($3,status), assignee_id=COALESCE($4::uuid,assignee_id), notes=COALESCE($5,notes), completed_at=CASE WHEN COALESCE($3,status)='completed' THEN now() ELSE completed_at END WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        id,
        input.status ?? null,
        input.assigneeId ?? null,
        input.notes ?? null,
      );
      return { id, status: input.status ?? 'updated' };
    });
  }

  async updateWorkOrder(tenantId: string, id: string, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      await tx.$executeRawUnsafe(
        `UPDATE work_orders SET status=COALESCE($3,status), assignee_id=COALESCE($4::uuid,assignee_id), description=COALESCE($5,description), updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        id,
        input.status ?? null,
        input.assigneeId ?? null,
        input.description ?? null,
      );
      return { id, status: input.status ?? 'updated' };
    });
  }

  async runNightAudit(tenantId: string, input: { propertyId: string; businessDate: string }) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      const reportRows = await tx.$queryRawUnsafe(
        `
        SELECT
          COUNT(*) FILTER (WHERE status='CONFIRMED' AND lower(stay)=$3::date) as arrivals,
          COUNT(*) FILTER (WHERE status='CONFIRMED' AND upper(stay)=$3::date) as departures,
          COUNT(*) FILTER (WHERE status='PENDING_PAYMENT' AND created_at < now() - interval '30 minutes') as expired_holds
        FROM bookings WHERE tenant_id=$1::uuid`,
        tenantId,
        input.propertyId,
        input.businessDate,
      );
      const report = (reportRows as any[])[0] ?? {};
      await tx.$executeRawUnsafe(
        `INSERT INTO night_audits (id,tenant_id,property_id,business_date,status,report,closed_at) VALUES ($1::uuid,$2::uuid,$3::uuid,$4::date,'closed',$5::jsonb,now()) ON CONFLICT (property_id, business_date) DO UPDATE SET status='closed', report=EXCLUDED.report, closed_at=now()`,
        id,
        tenantId,
        input.propertyId,
        input.businessDate,
        JSON.stringify(report),
      );
      return {
        propertyId: input.propertyId,
        businessDate: input.businessDate,
        status: 'closed',
        report,
      };
    });
  }

  async queueNotification(tenantId: string, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO notifications (id,tenant_id,channel,template,recipient,payload,status,scheduled_at) VALUES ($1::uuid,$2::uuid,$3,$4,$5,$6::jsonb,'queued',$7::timestamptz)`,
        id,
        tenantId,
        input.channel,
        input.template,
        input.recipient,
        JSON.stringify(input.payload ?? {}),
        input.scheduledAt ?? null,
      );
      return { id, status: 'queued' };
    });
  }
}
