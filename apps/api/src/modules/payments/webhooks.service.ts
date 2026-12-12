/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHmac, randomUUID } from 'node:crypto';

import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { type PrismaClient } from '@stayhub/db';

import { DATABASE_CLIENT } from '../database';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { PaymentsService } from './payments.service';

@Injectable()
export class WebhooksService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    private readonly payments: PaymentsService,
  ) {}

  verifyPaystackSignature(rawBody: string, signature: string | undefined, secret: string) {
    if (!secret) return true; // sandbox/dev fallback
    const digest = createHmac('sha512', secret).update(rawBody).digest('hex');
    return !!signature && digest === signature;
  }

  async receive(provider: string, eventId: string, payload: any) {
    if (!eventId)
      throw new BadRequestException({ code: 'INVALID_WEBHOOK', message: 'Missing event id' });
    const id = randomUUID();
    const rows = await (this.db as any).$queryRawUnsafe(
      `INSERT INTO webhook_events (id, provider, event_id, payload)
       VALUES ($1::uuid,$2,$3,$4::jsonb)
       ON CONFLICT (provider, event_id) DO NOTHING
       RETURNING id`,
      id,
      provider,
      eventId,
      JSON.stringify(payload),
    );
    const inserted = (rows as any[]).length > 0;
    if (!inserted) return { received: true, duplicate: true, provider, eventId };

    // Minimal P2-04/05 scaffold: process success-shaped payloads when tenant/booking metadata is present.
    const tenantId = payload?.data?.metadata?.tenantId ?? payload?.metadata?.tenantId;
    const bookingId = payload?.data?.metadata?.bookingId ?? payload?.metadata?.bookingId;
    const status = payload?.data?.status ?? payload?.status;
    const amountMinor = Number(payload?.data?.amount ?? payload?.amountMinor ?? 0);
    const currency = String(payload?.data?.currency ?? payload?.currency ?? 'GHS').toUpperCase();
    const providerRef = String(payload?.data?.reference ?? payload?.reference ?? eventId);

    let processed = false;
    if (tenantId && bookingId && (status === 'success' || status === 'succeeded')) {
      await this.payments.applySuccessfulPayment(String(tenantId), {
        bookingId: String(bookingId),
        provider,
        providerRef,
        method: String(payload?.data?.channel ?? payload?.method ?? 'card'),
        amountMinor,
        currency,
        raw: payload,
      });
      processed = true;
    }
    await (this.db as any).$executeRawUnsafe(
      `UPDATE webhook_events SET processed_at=now() WHERE provider=$1 AND event_id=$2`,
      provider,
      eventId,
    );
    return { received: true, duplicate: false, processed, provider, eventId };
  }
}
