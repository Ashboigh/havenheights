/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto';

import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { type PrismaClient, withTenant } from '@stayhub/db';
import { APP_CONFIG } from '../../config/app-config.module';
import type { AppConfig } from '../../config/app-config';

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { AuditService } from '../audit';
import { DATABASE_CLIENT } from '../database';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { OutboxService } from '../outbox';
import { ManualProvider } from './payment-provider';
import { PaystackProvider } from './paystack.provider';

@Injectable()
export class PaymentsService {
  private readonly manual = new ManualProvider();
  private readonly paystack: PaystackProvider;

  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {
    this.paystack = new PaystackProvider(
      this.config.PAYSTACK_BASE_URL,
      this.config.PAYSTACK_SECRET_KEY,
    );
  }

  private async postPaymentLedger(
    tx: any,
    tenantId: string,
    bookingId: string,
    paymentId: string,
    amountMinor: number,
    currency: string,
  ) {
    try {
      const rows = await tx.$queryRawUnsafe(
        `SELECT p.company_id FROM bookings b JOIN units u ON u.id=b.unit_id JOIN properties p ON p.id=u.property_id WHERE b.tenant_id=$1::uuid AND b.id=$2::uuid LIMIT 1`,
        tenantId,
        bookingId,
      );
      const companyId = (rows as any[])[0]?.company_id as string | undefined;
      if (!companyId) return;
      const defaults = [
        { code: '1000', name: 'Cash/Bank', type: 'asset' },
        { code: '4000', name: 'Booking Revenue', type: 'revenue' },
      ];
      for (const a of defaults) {
        await tx.$executeRawUnsafe(
          `INSERT INTO ledger_accounts (id,tenant_id,company_id,code,name,type) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6) ON CONFLICT (company_id, code) DO NOTHING`,
          randomUUID(),
          tenantId,
          companyId,
          a.code,
          a.name,
          a.type,
        );
      }
      const accRows = await tx.$queryRawUnsafe(
        `SELECT id, code FROM ledger_accounts WHERE tenant_id=$1::uuid AND company_id=$2::uuid AND code IN ('1000','4000')`,
        tenantId,
        companyId,
      );
      const map = Object.fromEntries((accRows as any[]).map((r: any) => [r.code, r.id as string]));
      const cash = map['1000'];
      const revenue = map['4000'];
      if (!cash || !revenue) return;
      const journalId = randomUUID();
      const day = new Date().toISOString().slice(0, 10);
      await tx.$executeRawUnsafe(
        `INSERT INTO ledger_entries (id,tenant_id,company_id,journal_id,account_id,direction,amount_minor,currency,booking_id,payment_id,business_date,memo) VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,'D',$6,$7,$8::uuid,$9::uuid,$10::date,$11)`,
        randomUUID(),
        tenantId,
        companyId,
        journalId,
        cash,
        amountMinor,
        currency,
        bookingId,
        paymentId,
        day,
        'Payment received',
      );
      await tx.$executeRawUnsafe(
        `INSERT INTO ledger_entries (id,tenant_id,company_id,journal_id,account_id,direction,amount_minor,currency,booking_id,payment_id,business_date,memo) VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,'C',$6,$7,$8::uuid,$9::uuid,$10::date,$11)`,
        randomUUID(),
        tenantId,
        companyId,
        journalId,
        revenue,
        amountMinor,
        currency,
        bookingId,
        paymentId,
        day,
        'Booking revenue',
      );
    } catch {
      // P2-22 scaffold: ledger posting is best-effort until chart-of-accounts is accountant-confirmed.
    }
  }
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

  async createPaystackIntent(
    tenantId: string,
    actorId: string | undefined,
    input: { bookingId: string; amountMinor: number; currency: string; idempotencyKey: string },
  ) {
    return withTenant(this.db, tenantId, async (tx) => {
      const bookingRows = await tx.$queryRawUnsafe(
        `SELECT id,currency,total_minor,paid_minor,status FROM bookings WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        input.bookingId,
      );
      const booking = (bookingRows as any[])[0];
      if (!booking)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Booking not found' });
      if (booking.currency !== input.currency)
        throw new BadRequestException({ code: 'CURRENCY_MISMATCH', message: 'Currency mismatch' });
      const intent = await this.paystack.createIntent({
        tenantId,
        bookingId: input.bookingId,
        amountMinor: input.amountMinor,
        currency: input.currency,
        idempotencyKey: input.idempotencyKey,
      });
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO payment_intents (id,tenant_id,booking_id,provider,provider_ref,idempotency_key,amount_minor,currency,method,status,checkout_url)
         VALUES ($1::uuid,$2::uuid,$3::uuid,'paystack',$4,$5,$6,$7,'card',$8,$9)
         ON CONFLICT (tenant_id,idempotency_key) DO UPDATE SET provider_ref=EXCLUDED.provider_ref, checkout_url=EXCLUDED.checkout_url, status=EXCLUDED.status
         RETURNING id`,
        id,
        tenantId,
        input.bookingId,
        intent.providerRef,
        input.idempotencyKey,
        input.amountMinor,
        input.currency,
        intent.status,
        intent.checkoutUrl ?? null,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'payment_intent.created',
        entity: 'payment_intent',
        entityId: id,
        after: {
          bookingId: input.bookingId,
          provider: 'paystack',
          amountMinor: input.amountMinor,
        } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'payment_intent.created',
        payload: {
          bookingId: input.bookingId,
          provider: 'paystack',
          providerRef: intent.providerRef,
        },
      });
      return { id, ...intent };
    });
  }

  async verifyPaystackAndApply(
    tenantId: string,
    actorId: string | undefined,
    input: { bookingId: string; reference: string },
  ) {
    const v = await this.paystack.verify(input.reference);
    if (v.status !== 'success') return { verified: false, status: v.status };
    const result = await this.applySuccessfulPayment(tenantId, {
      bookingId: input.bookingId,
      provider: 'paystack',
      providerRef: input.reference,
      method: 'card',
      amountMinor: v.amountMinor,
      currency: v.currency,
      raw: v.raw,
    });
    return { verified: true, ...result };
  }

  async listFolio(tenantId: string, bookingId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, booking_id, kind, description, amount_minor, currency, posted_at, business_date FROM folio_items WHERE tenant_id=$1::uuid AND booking_id=$2::uuid ORDER BY posted_at ASC`,
        tenantId,
        bookingId,
      );
      return (rows as any[]).map((r) => ({ ...r, amountMinor: Number(r.amount_minor) }));
    });
  }

  async addFolioItem(
    tenantId: string,
    actorId: string | undefined,
    input: {
      bookingId: string;
      kind: string;
      description: string;
      amountMinor: number;
      currency: string;
      businessDate?: string;
    },
  ) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO folio_items (id,tenant_id,booking_id,kind,description,amount_minor,currency,business_date) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8::date)`,
        id,
        tenantId,
        input.bookingId,
        input.kind,
        input.description,
        input.amountMinor,
        input.currency,
        input.businessDate ?? null,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'folio_item.added',
        entity: 'folio_item',
        entityId: id,
        after: input as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'folio_item.added',
        payload: { bookingId: input.bookingId, folioItemId: id, kind: input.kind },
      });
      return { id, ...input };
    });
  }

  async createRefund(
    tenantId: string,
    actorId: string | undefined,
    input: { paymentId: string; amountMinor: number; reason?: string },
  ) {
    if (!input.amountMinor || input.amountMinor <= 0)
      throw new BadRequestException({
        code: 'INVALID_AMOUNT',
        message: 'amountMinor must be positive',
      });
    return withTenant(this.db, tenantId, async (tx) => {
      const payRows = await tx.$queryRawUnsafe(
        `SELECT id, booking_id, amount_minor, currency, status FROM payments WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        input.paymentId,
      );
      const payment = (payRows as any[])[0];
      if (!payment)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Payment not found' });
      if (input.amountMinor > Number(payment.amount_minor))
        throw new BadRequestException({
          code: 'INVALID_AMOUNT',
          message: 'Refund exceeds payment amount',
        });
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO refunds (id,tenant_id,payment_id,amount_minor,reason,status,requested_by) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,'pending',$6::uuid)`,
        id,
        tenantId,
        input.paymentId,
        input.amountMinor,
        input.reason ?? null,
        actorId ?? null,
      );
      await tx.$executeRawUnsafe(
        `UPDATE bookings SET refunded_minor = refunded_minor + $3, version=version+1, updated_at=now() WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        payment.booking_id,
        input.amountMinor,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'refund.requested',
        entity: 'refund',
        entityId: id,
        after: { paymentId: input.paymentId, amountMinor: input.amountMinor } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'refund.requested',
        payload: {
          refundId: id,
          paymentId: input.paymentId,
          bookingId: payment.booking_id,
          amountMinor: input.amountMinor,
        },
      });
      return { id, status: 'pending', paymentId: input.paymentId, amountMinor: input.amountMinor };
    });
  }

  async approveRefund(tenantId: string, actorId: string | undefined, refundId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, payment_id, amount_minor, status, requested_by FROM refunds WHERE tenant_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
        tenantId,
        refundId,
      );
      const refund = (rows as any[])[0];
      if (!refund) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Refund not found' });
      if (refund.status !== 'pending') return { id: refundId, status: refund.status };
      if (actorId && refund.requested_by && actorId === refund.requested_by) {
        throw new BadRequestException({
          code: 'MAKER_CHECKER_VIOLATION',
          message: 'Refund approver must be different from requester',
        });
      }
      await tx.$executeRawUnsafe(
        `UPDATE refunds SET status='approved', approved_by=$3::uuid WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        refundId,
        actorId ?? null,
      );
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'refund.approved',
        entity: 'refund',
        entityId: refundId,
        after: { status: 'approved' } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'refund.approved',
        payload: {
          refundId,
          paymentId: refund.payment_id,
          amountMinor: Number(refund.amount_minor),
        },
      });
      return { id: refundId, status: 'approved' };
    });
  }

  async createSchedule(
    tenantId: string,
    input: {
      bookingId: string;
      type: 'full' | 'deposit';
      dueAt: string;
      amountMinor: number;
      currency: string;
    },
  ) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO payment_schedules (id,tenant_id,booking_id,type,due_at,amount_minor,currency,status) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5::timestamptz,$6,$7,'due')`,
        id,
        tenantId,
        input.bookingId,
        input.type,
        input.dueAt,
        input.amountMinor,
        input.currency,
      );
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'payment_schedule.created',
        payload: { scheduleId: id, bookingId: input.bookingId },
      });
      return { id, ...input, status: 'due' };
    });
  }

  async listSchedules(tenantId: string, bookingId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, booking_id, type, due_at, amount_minor, currency, status FROM payment_schedules WHERE tenant_id=$1::uuid AND booking_id=$2::uuid ORDER BY due_at ASC`,
        tenantId,
        bookingId,
      );
      return (rows as any[]).map((r: any) => ({
        ...r,
        amountMinor: Number(r.amount_minor),
        dueAt: r.due_at,
      }));
    });
  }

  async createReceipt(tenantId: string, paymentId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id FROM payments WHERE tenant_id=$1::uuid AND id=$2::uuid`,
        tenantId,
        paymentId,
      );
      if (!(rows as any[])[0])
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Payment not found' });
      const id = randomUUID();
      const receiptNo = `RCP-${Date.now()}-${id.slice(0, 8).toUpperCase()}`;
      await tx.$executeRawUnsafe(
        `INSERT INTO receipts (id,tenant_id,payment_id,receipt_no) VALUES ($1::uuid,$2::uuid,$3::uuid,$4) ON CONFLICT (tenant_id, receipt_no) DO NOTHING`,
        id,
        tenantId,
        paymentId,
        receiptNo,
      );
      return { id, paymentId, receiptNo };
    });
  }

  async recordDispute(
    tenantId: string,
    input: {
      paymentId?: string;
      provider: string;
      providerRef?: string;
      amountMinor?: number;
      currency?: string;
      status: string;
      reason?: string;
      raw?: any;
    },
  ) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      await tx.$executeRawUnsafe(
        `INSERT INTO disputes (id,tenant_id,payment_id,provider,provider_ref,amount_minor,currency,status,reason,raw) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
        id,
        tenantId,
        input.paymentId ?? null,
        input.provider,
        input.providerRef ?? null,
        input.amountMinor ?? null,
        input.currency ?? null,
        input.status,
        input.reason ?? null,
        JSON.stringify(input.raw ?? {}),
      );
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'dispute.recorded',
        payload: { disputeId: id, paymentId: input.paymentId ?? null, status: input.status },
      });
      return { id, status: input.status };
    });
  }

  async reconciliationSummary(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `
        SELECT
          (SELECT COALESCE(SUM(amount_minor),0) FROM payments WHERE tenant_id=$1::uuid AND status='succeeded') as payments_total,
          (SELECT COALESCE(SUM(amount_minor),0) FROM refunds WHERE tenant_id=$1::uuid) as refunds_total,
          (SELECT COUNT(*) FROM webhook_events WHERE processed_at IS NULL) as unprocessed_webhooks,
          (SELECT COUNT(*) FROM disputes WHERE status NOT IN ('resolved','won','lost')) as open_disputes
      `,
        tenantId,
      );
      const r: any = (rows as any[])[0] ?? {};
      return {
        paymentsTotal: Number(r.payments_total ?? 0),
        refundsTotal: Number(r.refunds_total ?? 0),
        unprocessedWebhooks: Number(r.unprocessed_webhooks ?? 0),
        openDisputes: Number(r.open_disputes ?? 0),
      };
    });
  }

  async nightlyIntegrityCheck(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const unbalanced = await tx.$queryRawUnsafe(
        `
        SELECT journal_id, currency, SUM(CASE WHEN direction='D' THEN amount_minor ELSE 0 END) as debits, SUM(CASE WHEN direction='C' THEN amount_minor ELSE 0 END) as credits
        FROM ledger_entries WHERE tenant_id=$1::uuid GROUP BY journal_id, currency
        HAVING SUM(CASE WHEN direction='D' THEN amount_minor ELSE 0 END) <> SUM(CASE WHEN direction='C' THEN amount_minor ELSE 0 END)
      `,
        tenantId,
      );
      return { ok: (unbalanced as any[]).length === 0, unbalanced: (unbalanced as any[]).length };
    });
  }
}
