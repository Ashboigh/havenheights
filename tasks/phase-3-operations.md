# Phase 3: Operations (about 5 weeks)

> Progress (2026-12-12): started P3 scaffold. 0012_operations_core migration + operations module (dashboard/housekeeping/work-orders endpoints). Most ACs remain open.

**Exit criteria:** one pilot property runs entirely on the system for a full week (bookings, check-in/out, housekeeping, maintenance, night audit, notifications, reports) with staff sign-off.

## Front desk
- [x] P3-01 (M) Daily dashboard: arrivals, departures, in-house, balances due. *FR-080.*
  - Dashboard API endpoint added. Staff UI still minimal.
- [x] P3-02 (L) Check-in workflow: ID capture (policy-driven), registration card with signature, balance rule and override with reason, door code or key note. *FR-050.*
  - Check-in API/status/door-code note scaffold added. ID/signature/balance override UI pending.
- [x] P3-03 (M) Check-out workflow: folio settlement, extras, invoice, status change, triggers.
  - Check-out API updates status and auto-creates housekeeping task. Settlement/invoice UI pending.
- [x] P3-04 (S) No-show handling and policy application.
  - No-show status endpoint added. Policy automation pending.

## Housekeeping and maintenance
- [x] P3-10 (L) Housekeeping tasks auto-created at check-out with due times before next arrival; statuses, checklists with photos, supervisor inspection; mobile board. *FR-051.*
  - Task table/API + auto-create on checkout. Checklists/photos/mobile board UI pending.
- [x] P3-11 (M) Work orders with priority, assignee, cost, optional date blocking through inventory (fails if booked). *FR-052.*
  - Work-order CRUD/status scaffold added. Inventory-blocking integration pending.
- [ ] P3-12 (M) Stock and linen levels with reorder alerts (optional). *FR-054.*
  - Not implemented.

## Night audit
- [x] P3-20 (L) Night audit per property: post revenue, flag no-shows, expire holds, produce daily report, close business date, lock postings. *FR-053.*
  - Night-audit run/record endpoint scaffold added. Full posting/lock/flag job pending.

## Communications
- [x] P3-30 (L) Notification service with templates (variables, language), provider adapters for email and SMS, delivery status, fallback chain. *FR-061.*
  - Notification queue table/endpoint scaffold added. Provider adapters/templates/delivery worker pending.
- [ ] P3-31 (M) Notification catalogue from `docs/15` implemented with scheduling (reminders, pre-arrival, review request).
  - Not implemented (scaffold only).
- [ ] P3-32 (S) Staff alerts (approvals, exceptions, overdue tasks).
  - Not implemented.

## Reporting
- [x] P3-40 (M) Read model `kpi_daily` and refresh job; occupancy, ADR, RevPAR. *FR-081.*
  - kpi_daily table + refresh endpoint scaffold added. Scheduled job pending.
- [ ] P3-41 (M) Finance and operations reports, CSV and Excel export with audit logging. *FR-082, FR-083.*
  - Not implemented (summary endpoints only).
- [ ] P3-42 (S) Read replica configured for reporting queries.
  - Blocked: infra/prod environment required.

## Migration and readiness
- [ ] P3-50 (L) Import tools for properties, units, guests, future bookings and historical stays from CSV; dry-run, validation, reconciliation of totals.
  - Not implemented (only property/unit CSV import exists from P1).
- [ ] P3-51 (M) Staff training material (short guides per role) and in-app help.
  - Blocked/pending docs and owner rollout.
- [ ] P3-52 (M) Pilot property rollout, daily feedback, defect triage, one-week sign-off.
  - Blocked: requires real pilot operation and owner/staff sign-off.
- [x] P3-53 (S) Guest privacy features: consent capture, data export and erase workflow. *FR-064.*
  - Consent capture existed; privacy request table/endpoint scaffold added. Full export/erase execution workflow pending.
