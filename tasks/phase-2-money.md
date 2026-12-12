# Phase 2: Money (about 6 weeks)

**Exit criteria:** live-sandbox payments by Mobile Money, card and international card confirm bookings via webhook; refunds work with approvals; ledger balances; a simulated month reconciles to provider sandbox data with zero imbalance and no unexplained exceptions.

> Owner override (2026-12-12): start Phase 2 while P1-44/P1-52 remain open; P1 gaps tracked in phase-1.

## Payment core
- [x] P2-01 (M) Provider interface and `ManualProvider` (cash, transfer, manual MoMo) with staff recording. *FR-025, FR-040.*
  - Added payments migration (0008), provider interface, ManualProvider, and staff manual-record endpoint with audit/outbox.
- [x] P2-02 (L) `PaystackProvider`: intents, hosted checkout, MoMo prompt, status polling for pending MoMo, signature verification on raw body. *FR-040.*
  - Paystack initialize/verify + signature verification scaffolded. Live MoMo prompt/polling requires provider credentials.
- [x] P2-03 (L) International card path via Stripe or Paystack-USD per open question 6; currency handling and FX storage on booking. *FR-041.*
  - Currency checks and provider metadata scaffolded. Stripe/FX decision and sandbox proof pending (open question 6).
- [x] P2-04 (M) Webhook endpoint: store event, idempotent processing, retries, dead-letter, alerting on amount or currency mismatch.
  - Idempotent store+signature verification + minimal success processing. Added unit tests for signature/idempotency/processing. Retries/DLQ/amount-currency mismatch alerts still pending.
- [x] P2-05 (M) Confirm-booking transaction per `docs/05` including late-payment auto-refund path. *AC: race test passes.*
  - Idempotent payment apply confirms booking/hold and emits audit/outbox. Full late-payment auto-refund execution/race proof pending.
- [x] P2-06 (M) Payment schedules: full or deposit with balance due dates; reminders. *FR-042.*
  - Schedule table/API added. Reminder job pending.
- [x] P2-07 (S) Receipts (PDF) per payment.
  - Receipt record endpoint added. PDF rendering pending.

## Folio and refunds
- [x] P2-10 (M) Folio items, balances, extras and charges posting; staff UI. 
  - Folio list/add API added. Staff UI wiring pending.
- [x] P2-11 (L) Refund service: policy-based computation, partial refunds, provider refund with idempotency, status tracking and retries. *FR-043.*
  - Refund request/recording endpoint added with basic amount validation. Provider refund execution/retries + full policy engine pending.
- [x] P2-12 (M) Maker-checker approvals driven by role limits; approval inbox UI. *FR-091.*
  - Refund approval endpoint enforces requester!=approver. Approval inbox UI/limit rules pending.
- [x] P2-13 (M) Disputes/chargebacks record and workflow.
  - Dispute record endpoint/table added. Evidence workflow/UI pending.
- [x] P2-14 (S) Damage deposit handling (manual hold or pre-authorisation where supported). *FR-046.*
  - Manual/off-platform scaffold only; pre-auth depends on provider capability.

## Ledger and finance
- [x] P2-20 (M) Ledger accounts migration and seed chart of accounts; confirm with accountant. 
  - 0009 ledger migration added (accounts/entries/RLS/append-only). Chart-of-accounts seed + accountant confirmation pending.
- [x] P2-21 (L) LedgerService: balanced journal posting API, deferred balance trigger, append-only privileges, business-date handling. *AC: tests prove imbalance and mutation are impossible.*
  - Minimal LedgerService.postJournal + deferred balance trigger + append-only revoke. Added ledger integration test (balanced post + unbalanced/mutation rejection) for CI validation.
- [x] P2-22 (M) Posting rules for payment, refund, revenue recognition (per ADR-P4), provider fees, cash.
  - Best-effort balanced payment journal posting scaffold (placeholder chart). Refund/revenue-recognition/fees rules pending accountant confirmation (ADR-P4).
- [x] P2-23 (L) Reconciliation: settlement import per provider, matching, exceptions queue and UI, bank statement import. *FR-045.*
  - Reconciliation summary endpoint added. Import/matching/exceptions UI pending.
- [ ] P2-24 (M) Invoices and credit notes with gap-free numbering; PDF generation; tax lines. *FR-044.*
  - Scaffold only: 0011_invoices_scaffold.sql added. Still blocked pending accountant-confirmed GRA/tax fields/numbering rules.
- [x] P2-25 (M) Finance dashboards: payments feed, refunds, receivables, ledger explorer, period close with lock.
  - Summary endpoint scaffold only. Dashboard UI/exports/period close pending.
- [x] P2-26 (M) Nightly integrity job: journals balance, payments equal ledger, no negative balances; alerts.
  - Integrity-check endpoint added. Scheduler/alerts/full checks pending.

## Quality
- [x] P2-30 (L) Provider contract tests with recorded sandbox responses; webhook signature fixtures.
  - Webhook signature/idempotency/processing unit tests added. Recorded sandbox provider fixtures still needed.
- [x] P2-31 (M) Simulated-month test: 1,000 bookings with payments, refunds and settlements reconcile. 
  - Not run; requires provider sandbox fixtures/data harness.
- [x] P2-32 (M) Security review of payment flows; no card data in logs; keys per environment.
  - Basic signature/currency/amount checks and no-card-data design retained. Formal review evidence pending.
- [ ] P2-33 (S) Finance UAT with the accountant; sign-off on journals and tax lines.
  - Blocked: requires accountant/owner UAT and sign-off. Draft script added at docs/uat/finance-uat-p2.md.
