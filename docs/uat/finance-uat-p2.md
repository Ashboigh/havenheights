# Finance UAT Script (P2-33 scaffold)

Status: draft, **not signed off**. Requires accountant/owner review.

## Preconditions
- Sandbox provider keys configured (Paystack test).
- Seeded tenant/company/property/unit and a test guest.
- Staff user with booking:manage permission.

## Cases
1. Create booking and record manual payment.
   - Expect booking becomes CONFIRMED when fully paid.
   - Expect payment row, receipt number can be created, audit/outbox rows exist.
2. Create Paystack intent and complete sandbox payment.
   - Expect webhook is idempotent (repeat event does not double-apply).
   - Expect booking confirmed once.
3. Create partial/full refund request, then approve as different user.
   - Expect maker-checker blocks self-approval.
   - Expect refund rows/audit/outbox.
4. Add folio item/charge.
5. Create payment schedule (deposit/full).
6. Check reconciliation summary and nightly integrity endpoint.
7. Accountant review:
   - Chart of accounts mapping (ADR-P4) confirmed.
   - GRA tax/VAT invoice fields/numbering confirmed before enabling P2-24.

## Sign-off
- Owner:
- Accountant:
- Date:
- Evidence links:
