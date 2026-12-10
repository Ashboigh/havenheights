# 00. Vision and Scope

## Vision
One system that lets the operator sell every property directly online, take payment in Ghana Cedis (and foreign currency), and run front desk, housekeeping, maintenance and finance from a single source of truth with no double bookings.

## Goals
- G1. Guests search, see real availability, pay (Mobile Money or card) and receive confirmation in under three minutes on a mobile phone.
- G2. Zero double bookings, enforced in the database.
- G3. Staff see arrivals, departures, occupancy, cleaning and balances for all 20+ properties in one place, scoped by role.
- G4. Finance can trust the numbers: every payment, refund and revenue line is in an auditable double-entry ledger and reconciles to provider settlements.
- G5. The platform can later connect to Airbnb/Booking.com without redesign.

## Non-goals (for now)
- Third-party host marketplace, owner statements and payouts.
- Selling the platform to other operators (kept possible via `tenant_id`, not built).
- Native mobile apps (PWA instead).
- Dynamic pricing with machine learning (rule-based only).

## Users
Guest, Super Admin, Finance Manager, Revenue Manager, Property Manager, Front Desk, Housekeeping Supervisor, Housekeeping Staff, Maintenance, Auditor (read only), API client.

## Success metrics
| Metric | Target |
|---|---|
| Double bookings | 0 |
| Booking completion rate (search to paid) | Track from launch; target to be set after baseline |
| Payment success rate | Above 95 percent of attempted payments |
| Booking API p95 latency | Under 800 ms |
| Reconciliation exceptions unresolved after 3 days | 0 |
| Staff time to create a manual booking | Under 90 seconds |
| Availability | 99.9 percent monthly for guest flows |

## Assumptions
- 20+ properties and several hundred units; up to 150,000 reservations per year at maturity.
- GHS is the primary currency; USD, EUR, GBP shown and charged where the provider allows.
- Staff work on phones and laptops, sometimes on weak connections.
