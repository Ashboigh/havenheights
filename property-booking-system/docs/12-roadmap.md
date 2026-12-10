# 12. Roadmap

Team assumption: about six people (2 backend, 2 frontend, 1 QA, 0.5 DevOps, product owner). With a single developer, expect roughly 2 to 3 times longer; ship Phases 0 to 3 first as an MVP and add the rest incrementally.

| Phase | Weeks | Goal | Exit criteria |
|---|---|---|---|
| 0 Foundations | 3 | Repo, CI, infra baseline, auth, RBAC skeleton, design system | Login with 2FA works; CI green; staging deployed; seed data loads |
| 1 Core booking | 8 | Properties, units, rates, availability, booking and holds, guest site, staff calendar | Concurrency tests pass; guest can book a unit end to end with mock payment |
| 2 Money | 6 | Paystack and international payments, webhooks, folio, refunds, ledger, invoices, reconciliation | Simulated month reconciles to the sandbox with zero ledger imbalance |
| 3 Operations | 5 | Front desk, housekeeping, maintenance, night audit, notifications, reports v1, data migration tooling | Pilot property runs a full week on the system |
| 4 Channels | 6 | iCal import/export, then channel manager integration | No double bookings across a test Airbnb listing; sync monitored |
| 5 Hardening and launch | 4 | Pen test, load test, DR drill, training, phased rollout across the 20+ properties | Sign-off; properties migrated in waves |
| 6 Growth | ongoing | Reviews, messaging, corporate accounts, promos, yield rules, BI warehouse, WhatsApp, loyalty | Per-feature |

Indicative total to first full launch: 32 to 36 weeks (team of six).

## Milestones
- M1 (end of week 3): staging environment with login and CI/CD.
- M2 (week 11): first end-to-end booking in staging with mock payment.
- M3 (week 17): live sandbox payments and balanced ledger.
- M4 (week 22): pilot property live.
- M5 (week 28): iCal sync live.
- M6 (week 34): all properties migrated, hypercare.

## Rollout plan
Pilot with 1 or 2 properties for 2 weeks, then waves of about 5 properties per week. Keep the previous process (WhatsApp, spreadsheets) as read-only fallback for one quarter. Freeze periods around holidays.

## External lead times to start now
Paystack business verification and live keys; Stripe eligibility for a Ghana business (or alternative USD processing); SMS sender ID registration (Hubtel, Arkesel or mNotify); WhatsApp Business API approval; domain and email deliverability setup (SPF, DKIM, DMARC); Data Protection Commission registration; Airbnb or Booking.com partner or channel-manager account; accountant sign-off on taxes and invoicing.

## Risks
Provider approvals slip; tax rules misunderstood; scope growth; migration data quality; staff adoption; unstable connectivity at properties; key-person dependency. Mitigations are in `docs/13` and the phase task files.
