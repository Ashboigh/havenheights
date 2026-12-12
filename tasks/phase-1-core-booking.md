# Phase 1: Core Booking (about 8 weeks)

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
- [ ] P1-10 (L) Rate rules: base, date-range overrides, weekend rates, min/max nights, closed-to-arrival/departure; admin UI with calendar grid. *FR-030.*
- [ ] P1-11 (M) Fees and taxes tables (effective-dated, compound order, inclusive option); admin UI. *FR-031.*
- [ ] P1-12 (M) Cancellation policies model and admin UI; refund calculator with unit tests at threshold boundaries. *FR-033.*
- [ ] P1-13 (M) Promo codes (validity, limits, scope, stacking). *FR-032.*
- [ ] P1-14 (L) QuoteService implementing `docs/06` calculation order with snapshot output; golden-file test table (100+ stays) reviewed by finance. *AC: all golden cases pass.*

## Inventory and booking
- [ ] P1-20 (M) `unit_blocks` migration with exclusion constraint, hold expiry check; repository with `23P01` handling. *AC: overlap rejected, back-to-back accepted.*
- [ ] P1-21 (M) AvailabilityService: search query, per-unit calendar, rule filtering; Redis projection with outbox invalidation. 
- [ ] P1-22 (L) BookingService: create booking and hold in one transaction (per `docs/05`), booking state machine, reference generator, price-changed guard. *FR-020, FR-021.*
- [ ] P1-23 (M) Hold expiry worker and defence-in-depth cleanup. *AC: expired holds free dates within 1 minute.*
- [ ] P1-24 (L) Concurrency test suite (200 parallel bookings, partial overlaps, expiry race). *AC: all four scenarios from `docs/05` pass in CI.*
- [ ] P1-25 (M) Request-to-book flow (accept, decline, lapse). *FR-023.*
- [ ] P1-26 (M) Cancellation with refund preview (refund execution arrives in Phase 2). *FR-024.*
- [ ] P1-27 (M) Modify stay (dates) with atomic block swap and price difference. *FR-027.*
- [ ] P1-28 (M) Manual booking and manual blocks by staff; conflict messages. *FR-025, FR-026.*

## Guests
- [ ] P1-30 (M) Guest model, OTP login (email or phone), booking lookup by reference and token. *FR-060.*
- [ ] P1-31 (S) Duplicate guest detection and merge tool. 

## Frontends
- [ ] P1-40 (L) Guest site: search page, results with filters and map, unit page with gallery and calendar. *FR-010 to FR-012.*
- [ ] P1-41 (L) Guest checkout: details, promo, price breakdown, hold timer, payment placeholder using mock provider, confirmation page. 
- [ ] P1-42 (L) Staff calendar: units by dates grid for a property, drag to create block, click for booking panel, filters, performance target 2 s for 200 units x 31 days. *NFR-01.*
- [ ] P1-43 (M) Staff booking list, filters, detail view, manual booking form.
- [ ] P1-44 (M) Settings pages: policies, taxes, fees, hold minutes, booking mode.

## Quality
- [ ] P1-50 (M) Permission tests for every new endpoint; OpenAPI published.
- [ ] P1-51 (M) Playwright journey: search, quote, book, hold, expire.
- [ ] P1-52 (S) UAT script and one-week UAT with property managers and front desk.
