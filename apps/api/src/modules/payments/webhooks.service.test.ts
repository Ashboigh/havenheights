/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { WebhooksService } from './webhooks.service';

describe('WebhooksService', () => {
  it('verifies paystack signature', () => {
    const svc = new WebhooksService({} as any, {} as any);
    const raw = JSON.stringify({ event: 'charge.success' });
    const secret = 'sk_test';
    const sig = createHmac('sha512', secret).update(raw).digest('hex');
    expect(svc.verifyPaystackSignature(raw, sig, secret)).toBe(true);
    expect(svc.verifyPaystackSignature(raw, 'bad', secret)).toBe(false);
  });

  it('ignores duplicate webhook events (idempotent)', async () => {
    const db = { $queryRawUnsafe: async () => [], $executeRawUnsafe: async () => 1 } as any;
    const payments = { applySuccessfulPayment: async () => ({}) } as any;
    const svc = new WebhooksService(db, payments);
    const res = await svc.receive('paystack', 'evt_1', { id: 'evt_1' });
    expect(res.duplicate).toBe(true);
    expect(res.received).toBe(true);
  });

  it('processes successful payment webhook once', async () => {
    const calls: any[] = [];
    const db = {
      $queryRawUnsafe: async () => [{ id: 'x' }],
      $executeRawUnsafe: async (...args: any[]) => {
        calls.push(args[0]);
        return 1;
      },
    } as any;
    let applied: any = null;
    const payments = {
      applySuccessfulPayment: async (_t: string, input: any) => {
        applied = input;
        return { ok: true };
      },
    } as any;
    const svc = new WebhooksService(db, payments);
    const res = await svc.receive('paystack', 'evt_2', {
      data: {
        status: 'success',
        amount: 5000,
        currency: 'GHS',
        reference: 'ref1',
        channel: 'card',
        metadata: { tenantId: 't1', bookingId: 'b1' },
      },
    });
    expect(res.duplicate).toBe(false);
    expect(res.processed).toBe(true);
    expect(applied.bookingId).toBe('b1');
    expect(applied.amountMinor).toBe(5000);
    expect(calls.some((c) => String(c).includes('UPDATE webhook_events'))).toBe(true);
  });
});
