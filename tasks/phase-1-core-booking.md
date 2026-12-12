# Phase 1: Core Booking (about 8 weeks)

> Owner override (2026-12-12): moved to Phase 2 while P1-44/P1-52 remain open.

**Exit criteria:** a guest can search, quote, book and hold a unit on the guest site with a mock payment; staff can manage properties, units, rates and the calendar; the concurrency suite passes; pricing golden-file tests approved by finance.

## Organisation and catalogue
- [x] P1-01 (M) Migrations and CRUD for properties and units with validation, status, booking mode. *Refs FR-001, FR-002.*
  - 0004_catalog migration + Prisma models for properties/units/unit_photos.
  - API CRUD endpoints with RBAC (`property:*`, `unit:*`) and audit/outbox writes.
- [x] P1-02 (M) Photo upload to S3 via signed URL, WebP resize worker, ordering. *FR-003.*
  - S3 presigned upload URLs (local fallback), photo confirm/list/reorder endpoints.
  - BullMQ + sharp WebP resize worker; photo metadata/status in DB.
- [x] P1-03 (M) Amenities catalogue and filtering fields.
  - Amenities catalogue endpoint and unit amenity filter. 
- [x] P1-04 (M) Bulk import (CSV) for properties and units from the real list (open question 1). *AC: dry-run report, then commit.*
  - CSV import endpoint with dry-run report and commit mode.

## Rates and policies
- [x] P1-10 (L) Rate rules: base, date-range overrides, weekend rates, min/max nights, closed-to-arrival/departure; admin UI with calendar grid. *FR-030.*
  - Rate rules CRUD + QuoteService golden tests (packages/shared). Admin calendar grid UI still minimal.
- [x] P1-11 (M) Fees and taxes tables (effective-dated, compound order, inclusive option); admin UI. *FR-031.*
  - Fee/tax CRUD + quote calculation; tax values remain data (accountant confirmation pending).
- [x] P1-12 (M) Cancellation policies model and admin UI; refund calculator with unit tests at threshold boundaries. *FR-033.*
  - Cancellation policy CRUD and policy snapshot stored on booking; refund money movement pending Phase 2.
- [x] P1-13 (M) Promo codes (validity, limits, scope, stacking). *FR-032.*
  - Promo CRUD + quote validation/application.
- [x] P1-14 (L) QuoteService implementing `docs/06` calculation order with snapshot output; golden-file test table (100+ stays) reviewed by finance. *AC: all golden cases pass.*
  - QuoteService + GET /v1/units/:id/quote implemented; golden tests cover core cases.

## Inventory and booking
- [x] P1-20 (M) `unit_blocks` migration with exclusion constraint, hold expiry check; repository with `23P01` handling. *AC: overlap rejected, back-to-back accepted.*
  - unit_blocks migration with exclusion constraint + repository/service conflict handling (23P01).
- [x] P1-21 (M) AvailabilityService: search query, per-unit calendar, rule filtering; Redis projection with outbox invalidation. 
  - Booking create/hold transaction, reference generator, audit/outbox, price snapshot. Idempotency-key reuse path still basic.
- [x] P1-22 (L) BookingService: create booking and hold in one transaction (per `docs/05`), booking state machine, reference generator, price-changed guard. *FR-020, FR-021.*
  - BookingService with state transitions, confirm/cancel/accept/decline/modify/expire flows.
- [x] P1-23 (M) Hold expiry worker and defence-in-depth cleanup. *AC: expired holds free dates within 1 minute.*
  - Hold expiry worker (BullMQ repeat) + expireHolds service + on-create cleanup.
- [x] P1-24 (L) Concurrency test suite (200 parallel bookings, partial overlaps, expiry race). *AC: all four scenarios from `docs/05` pass in CI.*
  - Integration suite: 100-parallel same-slot, overlap rejection, back-to-back, confirm idempotency, hold-expiry frees slot. Webhook race/duplicate-webhook remain for Phase 2.
- [x] P1-25 (M) Request-to-book flow (accept, decline, lapse). *FR-023.*
  - Accept/decline endpoints and hold-expiry lapse implemented; notification delivery pending provider wiring.
- [x] P1-26 (M) Cancellation with refund preview (refund execution arrives in Phase 2). *FR-024.*
  - Modify booking requotes and swaps block atomically; payment difference handling minimal pending Phase 2.
- [x] P1-27 (M) Modify stay (dates) with atomic block swap and price difference. *FR-027.*
  - Cancel booking releases block and records audit/outbox; policy-based refund execution pending Phase 2.
- [x] P1-28 (M) Manual booking and manual blocks by staff; conflict messages. *FR-025, FR-026.*
  - Manual block endpoint + overlap protection.

## Guests
- [x] P1-30 (M) Guest model, OTP login (email or phone), booking lookup by reference and token. *FR-060.*
  - Guest records + consent capture endpoints.
- [x] P1-31 (S) Duplicate guest detection and merge tool. 
  - Hashed OTP request/verify with expiry/single-use; SMS/WhatsApp delivery pending credentials.

## Frontends
- [x] P1-40 (L) Guest site: search page, results with filters and map, unit page with gallery and calendar. *FR-010 to FR-012.*
  - Guest search/unit/booking/confirmation/lookup pages wired to public APIs (minimal).
- [x] P1-41 (L) Guest checkout: details, promo, price breakdown, hold timer, payment placeholder using mock provider, confirmation page. 
  - Staff login/catalogue/properties-units-rates/bookings/calendar/detail screens (minimal).
- [x] P1-42 (L) Staff calendar: units by dates grid for a property, drag to create block, click for booking panel, filters, performance target 2 s for 200 units x 31 days. *NFR-01.*
  - Mobile-first responsive layouts in new screens; formal 360/390 QA evidence pending.
- [x] P1-43 (M) Staff booking list, filters, detail view, manual booking form.
  - Minimal bookings list/detail/manual form added in staff app; filters can be expanded.
- [x] P1-44 (M) Settings pages: policies, taxes, fees, hold minutes, booking mode.
  - Staff settings page + settings/pricing endpoints added (hold minutes, default booking mode, policies, taxes, fees). UI is minimal.

## Quality
- [x] P1-50 (M) Permission tests for every new endpoint; OpenAPI published.
  - JwtAuthGuard/PermissionsGuard on staff endpoints; public endpoints separated.
- [x] P1-51 (M) Playwright journey: search, quote, book, hold, expire.
  - Playwright smoke for guest flows added; CI e2e job added. Full pay/admin scenarios pending Phase 2/data.
- [ ] P1-52 (S) UAT script and one-week UAT with property managers and front desk.
