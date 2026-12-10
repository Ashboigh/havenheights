# 07. Payments and Finance Ledger

## Provider abstraction
```ts
interface PaymentProvider {
  createIntent(input: {bookingId, amountMinor, currency, method?, customer, metadata, idempotencyKey}): Promise<{providerRef, checkoutUrl?, status}>;
  verifyWebhook(headers, rawBody): {valid: boolean; eventId: string; event: NormalizedEvent};
  refund(input: {paymentProviderRef, amountMinor, reason, idempotencyKey}): Promise<{providerRef, status}>;
  getTransaction(providerRef): Promise<NormalizedTransaction>;   // reconciliation and polling
  listSettlements(range): Promise<NormalizedSettlement[]>;
}
```
Adapters: `PaystackProvider` (GHS: MTN MoMo, Telecel Cash, AirtelTigo, cards), `StripeProvider` or Paystack-USD (international cards), `ManualProvider` (cash, bank transfer, manual MoMo recorded by staff).

## Rules
1. Hosted checkout or provider tokenisation only; no card data on our servers (lightest PCI self-assessment).
2. Create `payment_intents` with an idempotency key **before** redirecting the guest.
3. Verify webhook signatures on the **raw body**; store every event in `webhook_events` with a unique `(provider, event_id)`; process once.
4. The webhook (or a verified `getTransaction` poll for pending Mobile Money) is the only thing that marks a payment successful. The browser redirect only shows a "checking payment" page.
5. Mobile Money can stay pending for minutes: poll pending intents every 30 s for up to 10 minutes, then mark `abandoned` and let the hold expire.
6. Amount and currency from the provider must equal the intent; mismatch raises an alert and does not confirm the booking.
7. Refunds are issued against the original payment; partial refunds allowed; each has an idempotency key; status tracked until provider confirms.
8. Chargebacks/disputes create a `disputes` record, flag the folio and notify finance.

## Payment status flow
`intent.created -> pending -> succeeded | failed | abandoned`; `payment.succeeded -> (refund.pending -> refunded | partially_refunded)`.

## Ledger design
Chart of accounts (per company, codes illustrative):
| Code | Account | Type |
|---|---|---|
| 1100 | Provider Clearing (Paystack/Stripe) | asset |
| 1110 | Bank | asset |
| 1120 | Cash on hand | asset |
| 1200 | Accounts Receivable (corporate) | asset |
| 2100 | Guest Deposits (unearned) | liability |
| 2200 | Taxes Payable | liability |
| 2300 | Refunds Payable | liability |
| 4000 | Room Revenue | revenue |
| 4100 | Fee Revenue (cleaning etc.) | revenue |
| 5100 | Payment Provider Fees | expense |
| 5200 | Refund / Write-off Adjustments | expense |

### Journals
| Event | Debit | Credit |
|---|---|---|
| Guest pays online | 1100 Provider Clearing | 2100 Guest Deposits |
| Guest pays cash at desk | 1120 Cash | 2100 Guest Deposits |
| Night audit recognises stay night | 2100 Guest Deposits | 4000 Room Revenue (+ 4100 fees, 2200 taxes as applicable) |
| Provider settles to bank | 1110 Bank, 5100 Provider Fees | 1100 Provider Clearing |
| Refund issued | 2100 Guest Deposits (or 4000 if already recognised) | 1100 Provider Clearing |
| Corporate invoice | 1200 AR | 2100 or 4000 |
Revenue recognition timing (at stay vs at booking) must be confirmed with the accountant; the model above recognises per night at night audit.

### Invariants (checked in DB and nightly job)
- Every journal balances per currency (deferred constraint trigger).
- `SUM(ledger payments) = SUM(payments.amount)` per day and provider.
- No ledger row updated or deleted (privileges revoked; tests assert it).
- Closed business dates reject postings unless approved.

## Reconciliation
Daily job: fetch provider settlement report, match each transaction to `payments` by `provider_ref`, compare amount and fee, post settlement journal, list unmatched items in an exceptions queue. Bank statement import matches settlements to the bank account. Exceptions older than 3 days alert finance.

## Invoices and receipts
Receipts for each payment; invoice per booking on check-out (or on request). Gap-free sequential numbers per company generated inside a transaction from a counter row; credit notes for adjustments. Tax lines and numbering follow GRA rules confirmed by the accountant.

## Refund approvals
`roles.max_refund_minor` defines what each role can approve. Above the limit the refund is `pending_approval` and requires a different user with sufficient limit (maker-checker). All steps audited.

## Failure modes to design for
Provider outage (offer manual payment recorded by staff), duplicate webhooks, late payment after hold expiry (auto-refund), webhook before intent persisted (retry with backoff), partial refund failures (retry job with idempotency key), FX mismatches (alert).
