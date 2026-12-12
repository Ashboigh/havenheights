# Phase 3: Operations (about 5 weeks)

> Progress (2026-12-12): started P3 scaffold. 0012_operations_core migration + operations module (dashboard/housekeeping/work-orders endpoints). Most ACs remain open.

**Exit criteria:** one pilot property runs entirely on the system for a full week (bookings, check-in/out, housekeeping, maintenance, night audit, notifications, reports) with staff sign-off.

## Front desk
- [ ] P3-01 (M) Daily dashboard: arrivals, departures, in-house, balances due. *FR-080.*
- [ ] P3-02 (L) Check-in workflow: ID capture (policy-driven), registration card with signature, balance rule and override with reason, door code or key note. *FR-050.*
- [ ] P3-03 (M) Check-out workflow: folio settlement, extras, invoice, status change, triggers.
- [ ] P3-04 (S) No-show handling and policy application.

## Housekeeping and maintenance
- [ ] P3-10 (L) Housekeeping tasks auto-created at check-out with due times before next arrival; statuses, checklists with photos, supervisor inspection; mobile board. *FR-051.*
- [ ] P3-11 (M) Work orders with priority, assignee, cost, optional date blocking through inventory (fails if booked). *FR-052.*
- [ ] P3-12 (M) Stock and linen levels with reorder alerts (optional). *FR-054.*

## Night audit
- [ ] P3-20 (L) Night audit per property: post revenue, flag no-shows, expire holds, produce daily report, close business date, lock postings. *FR-053.*

## Communications
- [ ] P3-30 (L) Notification service with templates (variables, language), provider adapters for email and SMS, delivery status, fallback chain. *FR-061.*
- [ ] P3-31 (M) Notification catalogue from `docs/15` implemented with scheduling (reminders, pre-arrival, review request).
- [ ] P3-32 (S) Staff alerts (approvals, exceptions, overdue tasks).

## Reporting
- [ ] P3-40 (M) Read model `kpi_daily` and refresh job; occupancy, ADR, RevPAR. *FR-081.*
- [ ] P3-41 (M) Finance and operations reports, CSV and Excel export with audit logging. *FR-082, FR-083.*
- [ ] P3-42 (S) Read replica configured for reporting queries.

## Migration and readiness
- [ ] P3-50 (L) Import tools for properties, units, guests, future bookings and historical stays from CSV; dry-run, validation, reconciliation of totals.
- [ ] P3-51 (M) Staff training material (short guides per role) and in-app help.
- [ ] P3-52 (M) Pilot property rollout, daily feedback, defect triage, one-week sign-off.
- [ ] P3-53 (S) Guest privacy features: consent capture, data export and erase workflow. *FR-064.*
