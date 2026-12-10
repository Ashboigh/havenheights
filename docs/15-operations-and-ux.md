# 15. Operations and UX Workflows

## Guest journey
Landing and search -> results (cards, map, filters) -> unit page (gallery, amenities, rules, calendar, price) -> checkout (details, promo, payment method) -> payment (MoMo prompt or card) -> confirmation page, email and SMS -> pre-arrival message with check-in details 48 h before -> arrival -> stay -> check-out -> review request.
UX rules: mobile first; price total visible before checkout; payment method choice shows MoMo prominently for Ghana IPs; clear hold timer; "checking payment" state for pending MoMo; pages light (images WebP, lazy loading) for slow data; WCAG 2.1 AA.

## Staff apps (role-driven home screens)
- **Front desk:** today's arrivals, departures, in-house, balances due, quick manual booking, calendar, search guest.
- **Property manager:** occupancy, issues, tasks overdue, approvals, staff assignment, daily flash.
- **Revenue manager:** rate calendar grid (units x dates), bulk edit, restrictions, promo management, pickup report.
- **Finance:** payments feed, refunds awaiting approval, reconciliation exceptions, ledger explorer, invoices, tax report, period close.
- **Housekeeping:** mobile task board by status, checklist with photos, report issue, "ready" toggle.
- **Maintenance:** work orders, parts, unit out-of-service.

## Key workflows
| Workflow | Steps |
|---|---|
| Manual booking | Find unit and dates -> guest search or create -> quote -> record payment method (cash, MoMo reference, transfer) -> confirm; audit logged |
| Check-in | Open booking -> verify ID (capture number or image per policy) -> registration card and signature -> settle balance or override with reason -> issue key or door code -> status CHECKED_IN |
| Check-out | Inspect and add extras -> settle folio -> issue invoice -> status CHECKED_OUT -> housekeeping task auto-created -> review request queued |
| Change dates | Quote difference -> staff or guest confirms -> atomic swap of blocks -> collect or refund difference |
| Refund | Staff proposes amount (policy suggested) -> within limit executes, else awaits approver -> provider refund -> ledger reversal -> guest notified |
| Night audit | Run per property: post room revenue for the date, flag no-shows, expire stale holds, produce daily report, close business date |
| Housekeeping turnover | Check-out -> task `dirty` due before next arrival -> `in_progress` -> `cleaned` -> supervisor `inspected` -> unit `ready` |
| Maintenance block | Report issue -> work order -> optionally block dates (fails if booked, so reassign guest first) -> close and release |

## Notification catalogue
Booking confirmation, payment receipt, payment failed or pending, hold expiring, balance reminder (7 days and 1 day before due), pre-arrival instructions, check-in day, post-stay thanks and review request, cancellation and refund confirmation, staff alerts (new booking, refund approval needed, reconciliation exception, task overdue). Channel order: WhatsApp (when enabled), SMS, email; fall back on failure; templates editable with variables and approved per language.

## Reporting list
Daily flash; occupancy and ADR and RevPAR by property and unit; pickup; revenue by source and property; cancellations and no-shows; payments and refunds; tax summary; aged receivables; reconciliation status; housekeeping turnaround; maintenance cost; guest repeat rate.

## Data migration plan
Inventory current properties and bookings; map to import templates (CSV); dry-run into staging; validate counts and totals with staff; migrate future bookings first, then past stays for history; freeze legacy edits at cutover; reconcile balances; keep legacy as read-only for one quarter.
