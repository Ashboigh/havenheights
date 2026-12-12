/* eslint-disable @typescript-eslint/no-explicit-any */
import type { CreateIntentInput, PaymentIntentResult, PaymentProvider } from './payment-provider';

export class PaystackProvider implements PaymentProvider {
  readonly name = 'paystack' as const;
  constructor(
    private readonly baseUrl: string,
    private readonly secretKey: string,
  ) {}

  async createIntent(input: CreateIntentInput): Promise<PaymentIntentResult> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/transaction/initialize`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.secretKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: input.amountMinor,
        currency: input.currency,
        reference: input.idempotencyKey,
        metadata: {
          tenantId: input.tenantId,
          bookingId: input.bookingId,
          ...(input.metadata ?? {}),
        },
      }),
    });
    const data = (await res.json()) as any;
    if (!res.ok || !data?.status) {
      throw new Error(data?.message ?? `Paystack initialize failed (${res.status})`);
    }
    return {
      provider: 'paystack',
      providerRef: String(data.data?.reference ?? input.idempotencyKey),
      status: 'pending',
      checkoutUrl: data.data?.authorization_url ?? null,
    };
  }

  async verify(
    reference: string,
  ): Promise<{ status: string; amountMinor: number; currency: string; raw: any }> {
    const res = await fetch(
      `${this.baseUrl.replace(/\/$/, '')}/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${this.secretKey}` },
      },
    );
    const data = (await res.json()) as any;
    if (!res.ok || !data?.status)
      throw new Error(data?.message ?? `Paystack verify failed (${res.status})`);
    return {
      status: String(data.data?.status ?? ''),
      amountMinor: Number(data.data?.amount ?? 0),
      currency: String(data.data?.currency ?? 'GHS').toUpperCase(),
      raw: data,
    };
  }
}
