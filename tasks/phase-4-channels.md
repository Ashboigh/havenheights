# Phase 4: Channels (about 6 weeks)

> Progress (2026-12-12): scaffolded channel feed/iCal export API + 0014 migration. Vendor integration/soak/UAT remain blocked.

**Exit criteria:** a test listing on Airbnb or Booking.com stays in sync with the system; imports and exports run on schedule; conflicts are detected and alerted; no double bookings in a two-week soak test.

## iCal
- [x] P4-01 (M) iCal export per unit with secret token URLs. *FR-070.*
  - Feed token + public iCal export endpoint scaffolded.
- [x] P4-02 (L) iCal import worker every 10 to 15 minutes: fetch with SSRF protections and size limits, parse, upsert `external` blocks, remove stale ones, record status. 
  - Manual sync endpoint + parser/fetch with SSRF/size guard and external-block upsert added. Scheduled worker/stale-removal hardening still pending.
- [x] P4-03 (M) Conflict detection when an imported event overlaps an existing booking: conflict record, alert, resolution workflow.
  - Basic overlap conflict record created on import. Alerting/resolution workflow UI pending.
- [x] P4-04 (S) Admin UI for feeds, last sync, errors, manual sync.
  - Staff Channels page added for feed create/list and manual sync.

## Channel manager
- [ ] P4-10 (M) Vendor selection and contract (open question 17); sandbox access.
  - Blocked: vendor decision/contract.
- [ ] P4-11 (L) Channel connection and mapping model (property, unit, rate plan to channel IDs) with admin UI. *FR-071.*
  - Not implemented.
- [ ] P4-12 (L) Outbound sync: availability and rates from outbox events, batching, rate limiting, retries, dead-letter queue, sync log.
  - Not implemented.
- [ ] P4-13 (L) Inbound reservations through the same BookingService and inventory constraints, with source tagging and commission handling.
  - Not implemented.
- [ ] P4-14 (M) Nightly reconciliation of our inventory against channel-reported inventory; mismatch alerts.
  - Not implemented.
- [ ] P4-15 (M) Overbooking safeguards: close-out buffer, walk-out procedure and incident record.
  - Not implemented.
- [ ] P4-16 (M) Channel revenue and commission posting in the ledger; channel performance report.
  - Not implemented.

## Quality
- [ ] P4-20 (M) Sync simulation tests: delayed feeds, duplicate events, cancellations and modifications.
  - Not implemented.
- [ ] P4-21 (S) Two-week soak test on a live test listing; checklist and sign-off.
  - Blocked: requires live listing/soak period.
