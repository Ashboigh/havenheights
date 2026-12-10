# Phase 4: Channels (about 6 weeks)

**Exit criteria:** a test listing on Airbnb or Booking.com stays in sync with the system; imports and exports run on schedule; conflicts are detected and alerted; no double bookings in a two-week soak test.

## iCal
- [ ] P4-01 (M) iCal export per unit with secret token URLs. *FR-070.*
- [ ] P4-02 (L) iCal import worker every 10 to 15 minutes: fetch with SSRF protections and size limits, parse, upsert `external` blocks, remove stale ones, record status. 
- [ ] P4-03 (M) Conflict detection when an imported event overlaps an existing booking: conflict record, alert, resolution workflow.
- [ ] P4-04 (S) Admin UI for feeds, last sync, errors, manual sync.

## Channel manager
- [ ] P4-10 (M) Vendor selection and contract (open question 17); sandbox access.
- [ ] P4-11 (L) Channel connection and mapping model (property, unit, rate plan to channel IDs) with admin UI. *FR-071.*
- [ ] P4-12 (L) Outbound sync: availability and rates from outbox events, batching, rate limiting, retries, dead-letter queue, sync log.
- [ ] P4-13 (L) Inbound reservations through the same BookingService and inventory constraints, with source tagging and commission handling.
- [ ] P4-14 (M) Nightly reconciliation of our inventory against channel-reported inventory; mismatch alerts.
- [ ] P4-15 (M) Overbooking safeguards: close-out buffer, walk-out procedure and incident record.
- [ ] P4-16 (M) Channel revenue and commission posting in the ledger; channel performance report.

## Quality
- [ ] P4-20 (M) Sync simulation tests: delayed feeds, duplicate events, cancellations and modifications.
- [ ] P4-21 (S) Two-week soak test on a live test listing; checklist and sign-off.
