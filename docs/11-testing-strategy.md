# 11. Testing Strategy

## Pyramid
| Level | Scope | Tooling | Gate |
|---|---|---|---|
| Unit | Pricing, tax, refund policy, state machine, money and date utils, permission checks | Jest/Vitest, fast-check (property tests) | every PR; 80 percent coverage on core domain |
| Integration | Modules with real Postgres and Redis (service containers), RLS, constraints, outbox, queues | Jest + Testcontainers | every PR |
| Concurrency | Booking races, hold expiry vs payment, duplicate webhooks | custom harness, 100 to 500 parallel clients | every PR touching inventory or payments; nightly |
| Contract | Paystack/Stripe adapters against recorded sandbox responses; webhook signature fixtures | Nock/Polly, provider sandboxes | nightly |
| End to end | Critical journeys in a browser | Playwright | staging, before release |
| Load | Search, booking and webhook throughput | k6 | before launch and campaigns |
| Security | Dependency, secret, SAST, DAST, penetration test | CI scanners, ZAP, external tester | CI + pre-launch |
| Accessibility | WCAG 2.1 AA checks | axe in Playwright | releases |

## Must-have automated checks
1. **No double booking:** N parallel bookings of one unit and date range yield exactly one success.
2. **Back-to-back stays** accepted; any overlap rejected.
3. **Ledger:** every journal balances; ledger rows cannot be updated or deleted by the app role; daily payments equal ledger.
4. **Idempotency:** replaying a create-booking or webhook request does not duplicate state.
5. **Late payment after hold expiry** results in auto-refund and no conflicting booking.
6. **RLS:** a query under tenant A never returns tenant B rows (test with two tenants).
7. **Permissions:** each route denies users without the permission and out-of-scope properties.
8. **Pricing golden files:** a table of 100+ stays with expected totals reviewed by finance.
9. **Refund policy boundaries** at exact threshold times across time zones and DST-free Ghana time plus a foreign-time-zone property fixture.

## Critical end-to-end journeys
Search and pay by MTN MoMo (sandbox); pay by card; international card; payment abandoned and hold expires; cancel with partial refund; staff manual booking with cash; check-in with balance due; check-out creating a housekeeping task; night audit; refund requiring approval.

## Test data
Seed script creates 3 properties, 20 units, rate rules, taxes (clearly fake test rates), policies, users for every role, and a month of bookings. Provider mocks run locally in Docker.

## UAT
Real front-desk, housekeeping and finance staff run scripted scenarios on staging for one week per phase; defects triaged by severity; sign-off required to proceed.

## Definition of release readiness
All gates green, no open severity 1 or 2 defects, migration rehearsed on production-size data, rollback tested, runbooks updated, monitoring and alerts verified.
