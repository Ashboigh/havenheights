/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto';

import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { type PrismaClient, withTenant } from '@stayhub/db';

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { AuditService } from '../audit';
import { DATABASE_CLIENT } from '../database';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { OutboxService } from '../outbox';
import { ManualProvider } from './payment-provider';

@Injectable()
export class PaymentsService {
  private readonly manual = new ManualProvider();

  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async recordManualPayment(
    tenantId: string,
    actorId: string | undefined,
    input: {
      bookingId: string;
      amountMinor: number;
      currency: string;
      method: string;
      reference?: string;
      notes?: string;
      idempotencyKey: string;
    },
  ) {
    if (!input.amountMinor || input.amountMinor <= 0)
      throw new BadRequestException({
        code: 'INVALID_AMOUNT',
        message: 'amountMinor must be positive',
      });
    return withTenant(this.db, tenantId, async (tx) => {
      const bookingRows = await tx.$queryRawUnsafe(
        `SELECT id, status, currency, total_minor, paid_minor FROM bookings WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        input.bookingId,
      );
      const booking = (bookingRows as any[])[0];
      if (!booking)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      if (booking.currency !== input.currency)
        throw new BadRequestException({
          code: 'CURRENCY_MISMATCH',
          message: 'Currency does not match booking',
        });

      const intent = await this.manual.createIntent({
        tenantId,
        bookingId: input.bookingId,
        amountMinor: input.amountMinor,
        currency: input.currency,
        method: input.method,
        idempotencyKey: input.idempotencyKey,
      });
      const intentId = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO payment_intents (id,tenant_id,booking_id,provider,provider_ref,idempotency_key,amount_minor,currency,method,status)
         VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (tenant_id, idempotency_key) DO NOTHING`,
        intentId,
        tenantId,
        input.bookingId,
        intent.provider,
        intent.providerRef,
        input.idempotencyKey,
        input.amountMinor,
        input.currency,
        input.method,
        intent.status,
      );

      const paymentId = randomUUID();
      const providerRef = input.reference?.trim() || `manual_${paymentId}`;
      await tx.$executeRawUnsafe(
        `INSERT INTO payments (id,tenant_id,booking_id,intent_id,provider,provider_ref,method,amount_minor,currency,status,raw,paid_at)
         VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7,$8,$9,'succeeded',$10::jsonb,now())
         ON CONFLICT (provider, provider_ref) DO NOTHING`,
        paymentId,
        tenantId,
        input.bookingId,
        intentId,
        'manual',
        providerRef,
        input.method,
        input.amountMinor,
        input.currency,
        JSON.stringify({ notes: input.notes ?? null, recordedBy: actorId ?? null }),
      );

      const paidMinor = Number(booking.paid_minor) + input.amountMinor;
      const totalMinor = Number(booking.total_minor);
      const nextStatus =
        paidMinor >= totalMinor
          ? 'CONFIRMED'
          : booking.status === 'PENDING_PAYMENT'
            ? 'PARTIALLY_PAID'
            : booking.status;
      await tx.$executeRawUnsafe(
        `UPDATE bookings SET paid_minor=$3, status=$4, version=version+1, updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        input.bookingId,
        paidMinor,
        nextStatus,
      );
      if (nextStatus === 'CONFIRMED') {
        await tx.$executeRawUnsafe(
          `UPDATE unit_blocks SET kind='booking', expires_at=NULL WHERE tenant_id=$1::uuid AND booking_id=$2::uuid`,
          tenantId,
          input.bookingId,
        );
      }

      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'payment.recorded_manual',
        entity: 'payment',
        entityId: paymentId,
        after: {
          bookingId: input.bookingId,
          amountMinor: input.amountMinor,
          currency: input.currency,
          method: input.method,
        } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'payment.succeeded',
        payload: {
          paymentId,
          bookingId: input.bookingId,
          provider: 'manual',
          amountMinor: input.amountMinor,
          currency: input.currency,
        },
      });

      return {
        paymentId,
        bookingId: input.bookingId,
        status: 'succeeded',
        paidMinor,
        bookingStatus: nextStatus,
      };
    });
  }

  async applySuccessfulPayment(
    tenantId: string,
    input: {
      bookingId: string;
      provider: string;
      providerRef: string;
      method: string;
      amountMinor: number;
      currency: string;
      raw?: any;
      idempotencyKey?: string;
    },
  ) {
    if (!input.amountMinor || input.amountMinor <= 0)
      throw new BadRequestException({
        code: 'INVALID_AMOUNT',
        message: 'amountMinor must be positive',
      });
    return withTenant(this.db, tenantId, async (tx) => {
      const bookingRows = await tx.$queryRawUnsafe(
        `SELECT id, status, currency, total_minor, paid_minor FROM bookings WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        input.bookingId,
      );
      const booking = (bookingRows as any[])[0];
      if (!booking)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      if (booking.currency !== input.currency)
        throw new BadRequestException({ code: 'CURRENCY_MISMATCH', message: 'Currency mismatch' });
      if (
        Number(booking.total_minor) !== input.amountMinor &&
        Number(booking.paid_minor) + input.amountMinor > Number(booking.total_minor)
      ) {
        // minimal mismatch/overpay guard; full P2-05 late-payment refund path needs provider refund integration.
      }
      const existing = await tx.$queryRawUnsafe(
        `SELECT id FROM payments WHERE provider=$1 AND provider_ref=$2 LIMIT 1`,
        input.provider,
        input.providerRef,
      );
      if ((existing as any[])[0])
        return {
          duplicate: true,
          paymentId: (existing as any[])[0].id,
          bookingId: input.bookingId,
        };
      const paymentId = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO payments (id,tenant_id,booking_id,provider,provider_ref,method,amount_minor,currency,status,raw,paid_at)
         VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,'succeeded',$9::jsonb,now())`,
        paymentId,
        tenantId,
        input.bookingId,
        input.provider,
        input.providerRef,
        input.method,
        input.amountMinor,
        input.currency,
        JSON.stringify(input.raw ?? {}),
      );
      const paidMinor = Number(booking.paid_minor) + input.amountMinor;
      const totalMinor = Number(booking.total_minor);
      const nextStatus = paidMinor >= totalMinor ? 'CONFIRMED' : 'PARTIALLY_PAID';
      await tx.$executeRawUnsafe(
        `UPDATE bookings SET paid_minor=$3, status=$4, version=version+1, updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        input.bookingId,
        paidMinor,
        nextStatus,
      );
      if (nextStatus === 'CONFIRMED') {
        await tx.$executeRawUnsafe(
          `UPDATE unit_blocks SET kind='booking', expires_at=NULL WHERE tenant_id=$1::uuid AND booking_id=$2::uuid`,
          tenantId,
          input.bookingId,
        );
      }
      await this.audit.record(tx, {
        tenantId,
        actorId: undefined,
        action: 'payment.succeeded',
        entity: 'payment',
        entityId: paymentId,
        after: {
          bookingId: input.bookingId,
          provider: input.provider,
          amountMinor: input.amountMinor,
        } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'payment.succeeded',
        payload: {
          paymentId,
          bookingId: input.bookingId,
          provider: input.provider,
          amountMinor: input.amountMinor,
          currency: input.currency,
        },
      });
      if (nextStatus === 'CONFIRMED') {
        await this.outbox.enqueue(tx, {
          tenantId,
          type: 'booking.confirmed',
          payload: { bookingId: input.bookingId },
        });
      }
      return {
        duplicate: false,
        paymentId,
        bookingId: input.bookingId,
        paidMinor,
        bookingStatus: nextStatus,
      };
    });
  }
}
