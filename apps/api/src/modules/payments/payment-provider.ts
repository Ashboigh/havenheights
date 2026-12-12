export type PaymentProviderName = 'manual' | 'paystack' | 'stripe';

export interface CreateIntentInput {
  tenantId: string;
  bookingId: string;
  amountMinor: number;
  currency: string;
  method?: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
}

export interface PaymentIntentResult {
  provider: PaymentProviderName;
  providerRef: string;
  status: 'pending' | 'requires_action' | 'succeeded' | 'failed';
  checkoutUrl?: string | null;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createIntent(input: CreateIntentInput): Promise<PaymentIntentResult>;
}

export class ManualProvider implements PaymentProvider {
  readonly name = 'manual' as const;

  async createIntent(input: CreateIntentInput): Promise<PaymentIntentResult> {
    return {
      provider: 'manual',
      providerRef: `manual_${input.idempotencyKey}`,
      status: 'pending',
      checkoutUrl: null,
    };
  }
}
