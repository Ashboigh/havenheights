/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { quoteStay } from '@stayhub/shared';
import { type PrismaClient, withTenant } from '@stayhub/db';

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { AuditService } from '../audit';
import { DATABASE_CLIENT } from '../database';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { OutboxService } from '../outbox';

function pgDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new BadRequestException({ code: 'INVALID_DATE', message: `Invalid date: ${date}` });
  return date;
}

function ref() {
  const n = Date.now().toString(36).toUpperCase();
  const r = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BK-${n}-${r}`;
}

@Injectable()
export class BookingsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async quote(
    tenantId: string,
    unitId: string,
    input: {
      checkIn: string;
      checkOut: string;
      adults: number;
      children?: number;
      promoCode?: string;
    },
  ) {
    return withTenant(this.db, tenantId, async (tx) =>
      this.quoteWithTx(tx, tenantId, unitId, input),
    );
  }

  private async quoteWithTx(
    tx: any,
    tenantId: string,
    unitId: string,
    input: {
      checkIn: string;
      checkOut: string;
      adults: number;
      children?: number;
      promoCode?: string;
    },
  ) {
    const unit = await tx.unit.findUnique({ where: { id: unitId } });
    if (!unit) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Unit not found' });
    const rules = await tx.$queryRawUnsafe(
      `SELECT id, lower(period)::text as start, upper(period)::text as end, nightly_rate_minor, weekend_rate_minor,
              min_nights, max_nights, closed_to_arrival, closed_to_departure, priority
       FROM rate_rules WHERE tenant_id = $1::uuid AND unit_id = $2::uuid`,
      tenantId,
      unitId,
    );
    const fees = await tx.fee.findMany({ where: { tenantId, active: true } });
    const taxes = await tx.$queryRawUnsafe(
      `SELECT id, name, percent::float as percent, applies_to, compound_order, lower(effective)::text as start, upper(effective)::text as end, inclusive
       FROM tax_rates WHERE tenant_id = $1::uuid`,
      tenantId,
    );
    let promo: any = null;
    if (input.promoCode) {
      const rows = await tx.$queryRawUnsafe(
        `SELECT code, kind, value::float as value, lower(valid)::text as valid_start, upper(valid)::text as valid_end,
                min_nights, unit_scope, max_uses, used_count, active
         FROM promo_codes WHERE tenant_id = $1::uuid AND code = $2`,
        tenantId,
        input.promoCode,
      );
      promo = (rows as any[])[0] ?? null;
    }
    return quoteStay({
      unitId,
      currency: unit.currency,
      checkIn: pgDate(input.checkIn),
      checkOut: pgDate(input.checkOut),
      adults: input.adults,
      children: input.children ?? 0,
      baseRateMinor: Number(unit.baseRateMinor),
      includedGuests: unit.includedGuests,
      rateRules: (rules as any[]).map((r) => ({
        id: r.id,
        start: r.start,
        end: r.end,
        nightlyRateMinor: Number(r.nightly_rate_minor),
        weekendRateMinor: r.weekend_rate_minor == null ? null : Number(r.weekend_rate_minor),
        minNights: r.min_nights,
        maxNights: r.max_nights,
        closedToArrival: r.closed_to_arrival,
        closedToDeparture: r.closed_to_departure,
        priority: r.priority,
      })),
      fees: (fees as any[]).map((f) => ({
        id: f.id,
        name: f.name,
        calc: f.calc,
        amountMinor: f.amountMinor == null ? null : Number(f.amountMinor),
        percent: f.percent == null ? null : Number(f.percent),
        taxable: f.taxable,
        active: f.active,
      })),
      taxes: (taxes as any[]).map((t) => ({
        id: t.id,
        name: t.name,
        percent: Number(t.percent),
        appliesTo: t.applies_to,
        compoundOrder: t.compound_order,
        start: t.start,
        end: t.end,
        inclusive: t.inclusive,
      })),
      promo: promo
        ? {
            code: promo.code,
            kind: promo.kind,
            value: Number(promo.value),
            validStart: promo.valid_start,
            validEnd: promo.valid_end,
            minNights: promo.min_nights,
            unitScope: promo.unit_scope,
            maxUses: promo.max_uses,
            usedCount: promo.used_count,
            active: promo.active,
          }
        : null,
    });
  }

  async checkAvailability(
    tenantId: string,
    input: { checkIn: string; checkOut: string; guests?: number },
  ) {
    const checkIn = pgDate(input.checkIn);
    const checkOut = pgDate(input.checkOut);
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT u.id, u.name, u.property_id, u.max_guests, u.base_rate_minor, u.currency, u.booking_mode, u.status
         FROM units u
         WHERE u.tenant_id = $1::uuid
           AND u.status = 'active'
           AND ($4::int IS NULL OR u.max_guests >= $4::int)
           AND NOT EXISTS (
             SELECT 1 FROM unit_blocks b
             WHERE b.unit_id = u.id
               AND b.stay && daterange($2::date, $3::date, '[)')
               AND (b.kind <> 'hold' OR b.expires_at > now())
           )
         ORDER BY u.created_at DESC`,
        tenantId,
        checkIn,
        checkOut,
        input.guests ?? null,
      );
      return (rows as any[]).map((u) => ({
        id: u.id,
        name: u.name,
        propertyId: u.property_id,
        maxGuests: u.max_guests,
        baseRateMinor: Number(u.base_rate_minor),
        currency: u.currency,
        bookingMode: u.booking_mode,
        status: u.status,
      }));
    });
  }

  async createBooking(
    tenantId: string,
    actorId: string | undefined,
    input: {
      unitId: string;
      guestName: string;
      guestEmail?: string;
      guestPhone?: string;
      checkIn: string;
      checkOut: string;
      adults: number;
      children?: number;
      promoCode?: string;
      source?: string;
      specialRequests?: string;
      holdMinutes?: number;
    },
  ) {
    const checkIn = pgDate(input.checkIn);
    const checkOut = pgDate(input.checkOut);
    const holdMinutes = input.holdMinutes ?? 30;
    return withTenant(this.db, tenantId, async (tx) => {
      await tx.$executeRawUnsafe(
        `DELETE FROM unit_blocks WHERE tenant_id = $1::uuid AND unit_id = $2::uuid AND kind='hold' AND expires_at < now() AND stay && daterange($3::date,$4::date,'[)')`,
        tenantId,
        input.unitId,
        checkIn,
        checkOut,
      );

      const quote = await this.quoteWithTx(tx, tenantId, input.unitId, {
        checkIn,
        checkOut,
        adults: input.adults,
        children: input.children,
        promoCode: input.promoCode,
      });
      const unit = await tx.unit.findUnique({ where: { id: input.unitId } });
      if (!unit) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Unit not found' });
      if (input.adults + (input.children ?? 0) > unit.maxGuests) {
        throw new BadRequestException({
          code: 'GUEST_LIMIT',
          message: 'Guest count exceeds unit capacity',
        });
      }

      const guestId = randomUUID();
      await tx.guest.create({
        data: {
          id: guestId,
          tenantId,
          fullName: input.guestName,
          email: input.guestEmail ?? null,
          phone: input.guestPhone ?? null,
        },
      });

      const bookingId = randomUUID();
      const reference = ref();
      const status = unit.bookingMode === 'request' ? 'REQUESTED' : 'PENDING_PAYMENT';

      try {
        await tx.$executeRawUnsafe(
          `INSERT INTO bookings (id, tenant_id, reference, unit_id, guest_id, stay, adults, children, status, source, currency,
             subtotal_minor, tax_minor, total_minor, price_snapshot, policy_snapshot, special_requests, created_by)
           VALUES ($1::uuid,$2::uuid,$3,$4::uuid,$5::uuid,daterange($6::date,$7::date,'[)'),$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19::uuid)`,
          bookingId,
          tenantId,
          reference,
          input.unitId,
          guestId,
          checkIn,
          checkOut,
          input.adults,
          input.children ?? 0,
          status,
          input.source ?? 'direct',
          quote.currency,
          quote.subtotalMinor,
          quote.taxMinor,
          quote.totalMinor,
          JSON.stringify(quote.snapshot),
          JSON.stringify({ name: 'default' }),
          input.specialRequests ?? null,
          actorId ?? null,
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO unit_blocks (id, tenant_id, unit_id, stay, kind, booking_id, expires_at, created_by)
           VALUES ($1::uuid,$2::uuid,$3::uuid,daterange($4::date,$5::date,'[)'), 'hold', $6::uuid, now() + ($7 || ' minutes')::interval, $8::uuid)`,
          randomUUID(),
          tenantId,
          input.unitId,
          checkIn,
          checkOut,
          bookingId,
          String(holdMinutes),
          actorId ?? null,
        );
      } catch (err: any) {
        if (
          err?.code === '23P01' ||
          err?.meta?.code === '23P01' ||
          String(err?.message).includes('unit_blocks_no_overlap')
        ) {
          throw new ConflictException({
            code: 'DATES_UNAVAILABLE',
            message: 'Selected dates are not available',
          });
        }
        throw err;
      }

      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'booking.created',
        entity: 'booking',
        entityId: bookingId,
        after: { reference, unitId: input.unitId, status } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'booking.created',
        payload: { bookingId, reference, unitId: input.unitId, status },
      });

      return {
        id: bookingId,
        reference,
        status,
        currency: quote.currency,
        totalMinor: quote.totalMinor,
        checkIn,
        checkOut,
        quote,
      };
    });
  }

  async getBooking(tenantId: string, id: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT b.id, b.reference, b.unit_id, b.guest_id, lower(b.stay)::text as check_in, upper(b.stay)::text as check_out,
                b.adults, b.children, b.status, b.source, b.currency, b.subtotal_minor, b.tax_minor, b.total_minor,
                b.paid_minor, b.refunded_minor, b.special_requests, b.created_at
         FROM bookings b WHERE b.tenant_id=$1::uuid AND b.id=$2::uuid`,
        tenantId,
        id,
      );
      const row = (rows as any[])[0];
      if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      return {
        id: row.id,
        reference: row.reference,
        unitId: row.unit_id,
        guestId: row.guest_id,
        checkIn: row.check_in,
        checkOut: row.check_out,
        adults: row.adults,
        children: row.children,
        status: row.status,
        source: row.source,
        currency: row.currency,
        subtotalMinor: Number(row.subtotal_minor),
        taxMinor: Number(row.tax_minor),
        totalMinor: Number(row.total_minor),
        paidMinor: Number(row.paid_minor),
        refundedMinor: Number(row.refunded_minor),
        specialRequests: row.special_requests,
        createdAt: row.created_at,
      };
    });
  }

  async cancelBooking(tenantId: string, actorId: string | undefined, id: string, reason?: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, status, reference, unit_id, total_minor, paid_minor, refunded_minor FROM bookings WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        id,
      );
      const booking = (rows as any[])[0];
      if (!booking)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      if (['CANCELLED', 'EXPIRED'].includes(booking.status)) return { id, status: booking.status };
      await tx.$executeRawUnsafe(
        `DELETE FROM unit_blocks WHERE tenant_id=$1::uuid AND booking_id=$2::uuid`,
        tenantId,
        id,
      );
      await tx.$executeRawUnsafe(
        `UPDATE bookings SET status='CANCELLED', cancelled_at=now(), cancel_reason=$3, version=version+1, updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        id,
        reason ?? null,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'booking.cancelled',
        entity: 'booking',
        entityId: id,
        after: { status: 'CANCELLED', reason } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'booking.cancelled',
        payload: { bookingId: id, reference: booking.reference, reason: reason ?? null },
      });
      return { id, status: 'CANCELLED' };
    });
  }

  async confirmBooking(tenantId: string, actorId: string | undefined, id: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, status, reference FROM bookings WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        id,
      );
      const booking = (rows as any[])[0];
      if (!booking)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      if (booking.status === 'CONFIRMED') return { id, status: 'CONFIRMED' };
      if (!['PENDING_PAYMENT', 'REQUESTED'].includes(booking.status)) {
        throw new BadRequestException({
          code: 'INVALID_STATE',
          message: `Cannot confirm booking in status ${booking.status}`,
        });
      }
      await tx.$executeRawUnsafe(
        `UPDATE unit_blocks SET kind='booking', expires_at=NULL WHERE tenant_id=$1::uuid AND booking_id=$2::uuid`,
        tenantId,
        id,
      );
      await tx.$executeRawUnsafe(
        `UPDATE bookings SET status='CONFIRMED', version=version+1, updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        id,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'booking.confirmed',
        entity: 'booking',
        entityId: id,
        after: { status: 'CONFIRMED' } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'booking.confirmed',
        payload: { bookingId: id, reference: booking.reference },
      });
      return { id, status: 'CONFIRMED' };
    });
  }

  async createManualBlock(
    tenantId: string,
    actorId: string | undefined,
    input: {
      unitId: string;
      checkIn: string;
      checkOut: string;
      kind: 'maintenance' | 'owner' | 'external';
      note?: string;
    },
  ) {
    const checkIn = pgDate(input.checkIn);
    const checkOut = pgDate(input.checkOut);
    return withTenant(this.db, tenantId, async (tx) => {
      const blockId = randomUUID();
      try {
        await tx.$executeRawUnsafe(
          `INSERT INTO unit_blocks (id, tenant_id, unit_id, stay, kind, note, created_by)
           VALUES ($1::uuid,$2::uuid,$3::uuid,daterange($4::date,$5::date,'[)'),$6,$7,$8::uuid)`,
          blockId,
          tenantId,
          input.unitId,
          checkIn,
          checkOut,
          input.kind,
          input.note ?? null,
          actorId ?? null,
        );
      } catch (err: any) {
        if (
          err?.code === '23P01' ||
          err?.meta?.code === '23P01' ||
          String(err?.message).includes('unit_blocks_no_overlap')
        ) {
          throw new ConflictException({
            code: 'DATES_UNAVAILABLE',
            message: 'Selected dates overlap an existing block/booking',
          });
        }
        throw err;
      }
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'unit_block.created',
        entity: 'unit_block',
        entityId: blockId,
        after: { ...input } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'unit_block.created',
        payload: { blockId, unitId: input.unitId, kind: input.kind },
      });
      return { id: blockId, unitId: input.unitId, checkIn, checkOut, kind: input.kind };
    });
  }

  async expireHolds(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `DELETE FROM unit_blocks WHERE tenant_id=$1::uuid AND kind='hold' AND expires_at < now() RETURNING booking_id`,
        tenantId,
      );
      const ids = (rows as any[]).map((r) => r.booking_id).filter(Boolean);
      for (const id of ids) {
        await tx.$executeRawUnsafe(
          `UPDATE bookings SET status='EXPIRED', version=version+1, updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid AND status IN ('PENDING_PAYMENT','REQUESTED')`,
          tenantId,
          id,
        );
        await this.outbox.enqueue(tx, {
          tenantId,
          type: 'booking.expired',
          payload: { bookingId: id },
        });
      }
      return { expired: ids.length, bookingIds: ids };
    });
  }

  async acceptRequest(tenantId: string, actorId: string | undefined, id: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id,status,reference FROM bookings WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        id,
      );
      const booking = (rows as any[])[0];
      if (!booking)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      if (booking.status !== 'REQUESTED')
        throw new BadRequestException({
          code: 'INVALID_STATE',
          message: 'Booking is not in REQUESTED state',
        });
      await tx.$executeRawUnsafe(
        `UPDATE bookings SET status='PENDING_PAYMENT', version=version+1, updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        id,
      );
      await tx.$executeRawUnsafe(
        `UPDATE unit_blocks SET expires_at = now() + interval '30 minutes' WHERE tenant_id=$1::uuid AND booking_id=$2::uuid AND kind='hold'`,
        tenantId,
        id,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'booking.request_accepted',
        entity: 'booking',
        entityId: id,
        after: { status: 'PENDING_PAYMENT' } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'booking.request_accepted',
        payload: { bookingId: id, reference: booking.reference },
      });
      return { id, status: 'PENDING_PAYMENT' };
    });
  }

  async declineRequest(tenantId: string, actorId: string | undefined, id: string, reason?: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id,status,reference FROM bookings WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        id,
      );
      const booking = (rows as any[])[0];
      if (!booking)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      if (booking.status !== 'REQUESTED')
        throw new BadRequestException({
          code: 'INVALID_STATE',
          message: 'Booking is not in REQUESTED state',
        });
      await tx.$executeRawUnsafe(
        `DELETE FROM unit_blocks WHERE tenant_id=$1::uuid AND booking_id=$2::uuid`,
        tenantId,
        id,
      );
      await tx.$executeRawUnsafe(
        `UPDATE bookings SET status='CANCELLED', cancelled_at=now(), cancel_reason=$3, version=version+1, updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        id,
        reason ?? 'declined',
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'booking.request_declined',
        entity: 'booking',
        entityId: id,
        after: { status: 'CANCELLED', reason } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'booking.request_declined',
        payload: { bookingId: id, reference: booking.reference, reason: reason ?? 'declined' },
      });
      return { id, status: 'CANCELLED' };
    });
  }

  async modifyBooking(
    tenantId: string,
    actorId: string | undefined,
    id: string,
    input: { checkIn: string; checkOut: string; adults?: number; children?: number },
  ) {
    const checkIn = pgDate(input.checkIn);
    const checkOut = pgDate(input.checkOut);
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id,status,reference,unit_id,guest_id,adults,children,currency,total_minor,paid_minor FROM bookings WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        id,
      );
      const booking = (rows as any[])[0];
      if (!booking)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      if (!['PENDING_PAYMENT', 'CONFIRMED', 'REQUESTED'].includes(booking.status)) {
        throw new BadRequestException({
          code: 'INVALID_STATE',
          message: 'Booking cannot be modified in current state',
        });
      }
      const adults = input.adults ?? booking.adults;
      const children = input.children ?? booking.children;
      const quote = await this.quoteWithTx(tx, tenantId, booking.unit_id, {
        checkIn,
        checkOut,
        adults,
        children,
      });
      // remove old block then reinsert - exclusion constraint protects
      await tx.$executeRawUnsafe(
        `DELETE FROM unit_blocks WHERE tenant_id=$1::uuid AND booking_id=$2::uuid`,
        tenantId,
        id,
      );
      try {
        await tx.$executeRawUnsafe(
          `INSERT INTO unit_blocks (id, tenant_id, unit_id, stay, kind, booking_id, expires_at, created_by)
           VALUES ($1::uuid,$2::uuid,$3::uuid,daterange($4::date,$5::date,'[)'), $6, $7::uuid, $8::timestamptz, $9::uuid)`,
          randomUUID(),
          tenantId,
          booking.unit_id,
          checkIn,
          checkOut,
          booking.status === 'CONFIRMED' ? 'booking' : 'hold',
          id,
          booking.status === 'CONFIRMED' ? null : new Date(Date.now() + 30 * 60_000).toISOString(),
          actorId ?? null,
        );
      } catch (err: any) {
        if (
          err?.code === '23P01' ||
          err?.meta?.code === '23P01' ||
          String(err?.message).includes('unit_blocks_no_overlap')
        ) {
          throw new ConflictException({
            code: 'DATES_UNAVAILABLE',
            message: 'Selected dates are not available',
          });
        }
        throw err;
      }
      await tx.$executeRawUnsafe(
        `UPDATE bookings SET stay=daterange($3::date,$4::date,'[)'), adults=$5, children=$6, subtotal_minor=$7, tax_minor=$8, total_minor=$9, price_snapshot=$10::jsonb, version=version+1, updated_at=now()
         WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        id,
        checkIn,
        checkOut,
        adults,
        children,
        quote.subtotalMinor,
        quote.taxMinor,
        quote.totalMinor,
        JSON.stringify(quote.snapshot),
      );
      const differenceMinor = quote.totalMinor - Number(booking.total_minor);
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'booking.modified',
        entity: 'booking',
        entityId: id,
        after: { checkIn, checkOut, totalMinor: quote.totalMinor, differenceMinor } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'booking.modified',
        payload: {
          bookingId: id,
          reference: booking.reference,
          checkIn,
          checkOut,
          differenceMinor,
        },
      });
      return {
        id,
        status: booking.status,
        checkIn,
        checkOut,
        totalMinor: quote.totalMinor,
        differenceMinor,
      };
    });
  }

  async listBookings(tenantId: string, limit = 50) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT b.id, b.reference, b.unit_id, b.guest_id, lower(b.stay)::text as check_in, upper(b.stay)::text as check_out,
                b.status, b.currency, b.total_minor, b.created_at, g.full_name as guest_name
         FROM bookings b JOIN guests g ON g.id = b.guest_id
         WHERE b.tenant_id=$1::uuid ORDER BY b.created_at DESC LIMIT $2`,
        tenantId,
        limit,
      );
      return (rows as any[]).map((r) => ({ ...r, totalMinor: Number(r.total_minor) }));
    });
  }

  async lookupBookingPublic(
    tenantId: string,
    input: { reference: string; email?: string; phone?: string },
  ) {
    if (!input.reference || (!input.email && !input.phone)) {
      throw new BadRequestException({
        code: 'INVALID_INPUT',
        message: 'reference and email or phone are required',
      });
    }
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT b.id, b.reference, b.status, lower(b.stay)::text as check_in, upper(b.stay)::text as check_out,
                b.currency, b.total_minor, b.adults, b.children, g.full_name as guest_name
         FROM bookings b JOIN guests g ON g.id=b.guest_id
         WHERE b.tenant_id=$1::uuid AND b.reference=$2
           AND (($3::text IS NOT NULL AND lower(g.email)=lower($3)) OR ($4::text IS NOT NULL AND g.phone=$4))
         LIMIT 1`,
        tenantId,
        input.reference,
        input.email ?? null,
        input.phone ?? null,
      );
      const row = (rows as any[])[0];
      if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      return { ...row, totalMinor: Number(row.total_minor) };
    });
  }
}
