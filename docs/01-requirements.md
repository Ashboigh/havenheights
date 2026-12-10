# 01. Requirements

Priority: **M** must for launch, **S** soon after, **L** later. IDs are referenced from tasks.

## Functional requirements

### Properties and units
- FR-001 (M) Admin can create properties with address, coordinates, time zone, check-in/out times, house rules, photos, amenities.
- FR-002 (M) Each property has one or more units (apartment, room, house) with capacity, bedrooms, bathrooms, amenities, base rate, status (active, inactive, out of service).
- FR-003 (M) Photo upload with automatic resize to WebP and ordering.
- FR-004 (S) Units can be grouped for combined listings (for example a 3-bedroom made of two units). Design only, build later.

### Search and availability
- FR-010 (M) Guests search by dates, guest count, location and filters (price, bedrooms, amenities).
- FR-011 (M) Results include only units free for every night and meeting length-of-stay and guest-count rules.
- FR-012 (M) Per-unit availability calendar for guests and staff.
- FR-013 (S) Map view and saved searches.

### Booking
- FR-020 (M) Server-side quote with itemised price (nights, fees, taxes, discounts, total).
- FR-021 (M) Booking creates a 15-minute hold, then a payment; unpaid holds expire automatically.
- FR-022 (M) Booking confirmation by email and SMS (WhatsApp later) with reference and check-in details.
- FR-023 (M) Instant-book or request-to-book, configurable per unit.
- FR-024 (M) Guest can view, pay balance, modify (dates) and cancel; refund computed from the cancellation policy.
- FR-025 (M) Staff can create manual bookings (phone, walk-in) and record offline payments.
- FR-026 (M) Staff can block dates (maintenance, owner use).
- FR-027 (S) Modify stay (change dates or unit) with price difference collected or refunded.

### Pricing
- FR-030 (M) Base rate plus date-range overrides, weekend rates, min/max stay, closed-to-arrival/departure.
- FR-031 (M) Cleaning fee, extra-guest fee, taxes and levies (effective-dated), long-stay discounts.
- FR-032 (M) Promo codes with validity, usage limits and stacking rules.
- FR-033 (M) Cancellation policies (flexible, moderate, strict, non-refundable) with automatic refund computation.
- FR-034 (S) Rule-based yield adjustments by occupancy and lead time.

### Payments and finance
- FR-040 (M) Mobile Money (MTN, Telecel, AirtelTigo) and card payments in GHS via Paystack.
- FR-041 (M) International card payments in USD/EUR/GBP via Stripe or provider-supported foreign currency.
- FR-042 (M) Deposit or full payment; balance due date and reminders.
- FR-043 (M) Refunds from admin with approval limits.
- FR-044 (M) Double-entry ledger for all money movement; receipts and invoices with gap-free numbering.
- FR-045 (M) Daily reconciliation of provider settlements to payments, with an exceptions queue.
- FR-046 (S) Damage deposits (pre-authorisation where supported, otherwise manual).
- FR-047 (S) Corporate accounts with credit terms and monthly invoices.

### Operations
- FR-050 (M) Check-in and check-out workflow with folio balance, ID capture and registration card.
- FR-051 (M) Check-out creates a housekeeping task; housekeeping board with statuses (dirty, cleaning, inspected, ready).
- FR-052 (M) Maintenance issues as work orders; unit can be set out of service for a date range.
- FR-053 (M) Night audit: post revenue, flag no-shows, close business date.
- FR-054 (S) Supplies and linen stock with reorder levels.

### Guests and communications
- FR-060 (M) Guest accounts (email or phone OTP), booking history, saved details.
- FR-061 (M) Template-based notifications with delivery status and channel fallback (WhatsApp, SMS, email).
- FR-062 (S) Reviews (verified stays only) with operator replies and moderation.
- FR-063 (S) In-app messaging tied to a booking.
- FR-064 (S) Consent records, unsubscribe, data export and deletion requests.

### Channels
- FR-070 (S) iCal import (every 10 to 15 minutes) and export per unit.
- FR-071 (L) Channel manager integration (two-way availability, rates, reservations) with mapping and sync log.

### Reporting
- FR-080 (M) Daily flash: arrivals, departures, in-house, occupancy, revenue, balances due.
- FR-081 (M) Occupancy, ADR, RevPAR, revenue by property and source, cancellations.
- FR-082 (M) Finance: payments, refunds, tax summary, reconciliation, aged receivables.
- FR-083 (S) Scheduled and exportable reports (CSV, Excel).

### Administration and access
- FR-090 (M) Users, roles and permissions scoped by company or property; 2FA for staff.
- FR-091 (M) Approval workflow (maker-checker) for refunds and large discounts.
- FR-092 (M) Append-only audit log with before/after values.
- FR-093 (M) Settings, templates, tax tables and policies editable by authorised roles.

## Non-functional requirements
| ID | Requirement |
|---|---|
| NFR-01 | Search p95 under 300 ms; booking creation p95 under 800 ms; staff calendar (200 units, 31 days) under 2 s |
| NFR-02 | 99.9 percent monthly availability for guest booking and payment; zero-downtime deploys |
| NFR-03 | RPO 5 minutes, RTO 1 hour for the production database |
| NFR-04 | No double booking, no unbalanced journal, no lost payment (database-enforced) |
| NFR-05 | Mobile-first, works on slow connections, WCAG 2.1 AA target, English at launch and i18n-ready |
| NFR-06 | Every privileged action audited; financial records immutable |
| NFR-07 | 80 percent coverage on core domain logic (inventory, pricing, tax, refunds, ledger) |
| NFR-08 | Ghana Data Protection Act (Act 843) compliance; GDPR assessment for EU guests |
| NFR-09 | Provider interfaces for payments, SMS, email and storage so providers are swappable |
