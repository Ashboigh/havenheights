/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { type PrismaClient, withTenant } from '@stayhub/db';

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { AuditService } from '../audit';
import { DATABASE_CLIENT } from '../database';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { OutboxService } from '../outbox';

@Injectable()
export class PricingService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async createRateRule(tenantId: string, actorId: string | undefined, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO rate_rules (id,tenant_id,unit_id,period,nightly_rate_minor,weekend_rate_minor,min_nights,max_nights,closed_to_arrival,closed_to_departure,priority,label)
         VALUES ($1::uuid,$2::uuid,$3::uuid,daterange($4::date,$5::date,'[)'),$6,$7,$8,$9,$10,$11,$12,$13)`,
        id,
        tenantId,
        input.unitId,
        input.start,
        input.end,
        input.nightlyRateMinor,
        input.weekendRateMinor ?? null,
        input.minNights ?? null,
        input.maxNights ?? null,
        !!input.closedToArrival,
        !!input.closedToDeparture,
        input.priority ?? 0,
        input.label ?? null,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'rate_rule.created',
        entity: 'rate_rule',
        entityId: id,
        after: input,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'rate_rule.created',
        payload: { rateRuleId: id, unitId: input.unitId },
      });
      return { id, ...input };
    });
  }

  async listRateRules(tenantId: string, unitId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, unit_id, lower(period)::text as start, upper(period)::text as end, nightly_rate_minor, weekend_rate_minor, min_nights, max_nights, closed_to_arrival, closed_to_departure, priority, label
         FROM rate_rules WHERE tenant_id=$1::uuid AND unit_id=$2::uuid ORDER BY priority DESC, lower(period) ASC`,
        tenantId,
        unitId,
      );
      return (rows as any[]).map((r) => ({
        ...r,
        nightlyRateMinor: Number(r.nightly_rate_minor),
        weekendRateMinor: r.weekend_rate_minor == null ? null : Number(r.weekend_rate_minor),
      }));
    });
  }

  async createFee(tenantId: string, actorId: string | undefined, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const row = await (tx as any).fee.create({
        data: {
          id: randomUUID(),
          tenantId,
          scopeType: input.scopeType,
          scopeId: input.scopeId ?? null,
          name: input.name,
          calc: input.calc,
          amountMinor: input.amountMinor ?? null,
          percent: input.percent ?? null,
          taxable: input.taxable ?? true,
          active: input.active ?? true,
        },
      });
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'fee.created',
        entity: 'fee',
        entityId: row.id,
        after: row as any,
      });
      await this.outbox.enqueue(tx, { tenantId, type: 'fee.created', payload: { feeId: row.id } });
      return {
        ...row,
        amountMinor: row.amountMinor == null ? null : Number(row.amountMinor),
        percent: row.percent == null ? null : Number(row.percent),
      };
    });
  }

  async listFees(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await (tx as any).fee.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((r: any) => ({
        ...r,
        amountMinor: r.amountMinor == null ? null : Number(r.amountMinor),
        percent: r.percent == null ? null : Number(r.percent),
      }));
    });
  }

  async createTaxRate(tenantId: string, actorId: string | undefined, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO tax_rates (id,tenant_id,company_id,name,percent,applies_to,compound_order,effective,inclusive)
         VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,daterange($8::date,$9::date,'[)'),$10)`,
        id,
        tenantId,
        input.companyId,
        input.name,
        input.percent,
        input.appliesTo ?? 'room_fee_taxable',
        input.compoundOrder ?? 1,
        input.start,
        input.end,
        !!input.inclusive,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'tax_rate.created',
        entity: 'tax_rate',
        entityId: id,
        after: input,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'tax_rate.created',
        payload: { taxRateId: id },
      });
      return { id, ...input };
    });
  }

  async listTaxRates(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, company_id, name, percent::float as percent, applies_to, compound_order, lower(effective)::text as start, upper(effective)::text as end, inclusive
         FROM tax_rates WHERE tenant_id=$1::uuid ORDER BY compound_order ASC, name ASC`,
        tenantId,
      );
      return rows;
    });
  }

  async createCancellationPolicy(tenantId: string, actorId: string | undefined, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const row = await (tx as any).cancellationPolicy.create({
        data: {
          id: randomUUID(),
          tenantId,
          name: input.name,
          rules: input.rules,
          nonrefundableFees: input.nonrefundableFees ?? [],
        },
      });
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'cancellation_policy.created',
        entity: 'cancellation_policy',
        entityId: row.id,
        after: row as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'cancellation_policy.created',
        payload: { cancellationPolicyId: row.id },
      });
      return row;
    });
  }

  async listCancellationPolicies(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) =>
      (tx as any).cancellationPolicy.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async createPromoCode(tenantId: string, actorId: string | undefined, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO promo_codes (id,tenant_id,code,kind,value,valid,max_uses,min_nights,unit_scope,active)
         VALUES ($1::uuid,$2::uuid,$3,$4,$5,CASE WHEN $6::date IS NULL THEN NULL ELSE daterange($6::date,$7::date,'[)') END,$8,$9,$10::uuid[],$11)`,
        id,
        tenantId,
        input.code,
        input.kind,
        input.value,
        input.start ?? null,
        input.end ?? null,
        input.maxUses ?? null,
        input.minNights ?? null,
        input.unitScope ?? null,
        input.active ?? true,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'promo_code.created',
        entity: 'promo_code',
        entityId: id,
        after: { ...input, code: input.code },
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'promo_code.created',
        payload: { promoCodeId: id, code: input.code },
      });
      return { id, ...input };
    });
  }

  async listPromoCodes(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, code, kind, value::float as value, lower(valid)::text as start, upper(valid)::text as end, max_uses, used_count, min_nights, unit_scope, active
         FROM promo_codes WHERE tenant_id=$1::uuid ORDER BY created_at DESC`,
        tenantId,
      );
      return rows;
    });
  }

  async getSettings(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT key, value FROM settings WHERE tenant_id=$1::uuid`,
        tenantId,
      );
      const map: Record<string, any> = {};
      for (const r of rows as any[]) map[r.key] = r.value;
      return {
        holdMinutes: Number(map.hold_minutes ?? 30),
        defaultBookingMode: String(map.default_booking_mode ?? 'instant'),
        raw: map,
      };
    });
  }

  async updateSettings(tenantId: string, actorId: string | undefined, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const entries: Array<[string, any]> = [];
      if (input.holdMinutes !== undefined)
        entries.push(['hold_minutes', Number(input.holdMinutes)]);
      if (input.defaultBookingMode !== undefined)
        entries.push(['default_booking_mode', String(input.defaultBookingMode)]);
      for (const [key, value] of entries) {
        await tx.$executeRawUnsafe(
          `INSERT INTO settings (tenant_id,key,value,updated_at) VALUES ($1::uuid,$2,$3::jsonb,now()) ON CONFLICT (tenant_id,key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
          tenantId,
          key,
          JSON.stringify(value),
        );
      }
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'settings.updated',
        entity: 'settings',
        entityId: tenantId,
        after: input as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'settings.updated',
        payload: { keys: entries.map((e) => e[0]) },
      });
      return this.getSettings(tenantId);
    });
  }
}
