import type { CreateIntentInput, PaymentIntentResult, PaymentProvider } from './payment-provider';

export class PaystackProvider implements PaymentProvider {
  readonly name = 'paystack' as const;

  async createIntent(input: CreateIntentInput): Promise<PaymentIntentResult> {
    // P2-02 scaffold: real Paystack API call/checkout URL creation comes next.
    return {
      provider: 'paystack',
      providerRef: `psk_${input.idempotencyKey}`,
      status: 'pending',
      checkoutUrl: null,
    };
  }
}
