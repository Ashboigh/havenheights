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
});
