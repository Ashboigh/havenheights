# 14. Open Questions

Owner: product owner. Resolve before the phase noted. Answered items move to `docs/13`.

## Answered
| Question | Answer |
|---|---|
| Sell room types or specific units? | Specific units (home-style) |
| Listed on Airbnb/Booking.com? | Not yet, planned |
| Properties managed today | 20+ |
| Manage for other owners? | No, only own business |
| Sell platform to others? | No, only own business (tenant_id kept anyway) |
| Payments | Mobile Money, cards, international |

## Open
| # | Question | Needed by | Status |
|---|---|---|---|
| 1 | Exact property and unit list (names, cities, capacities, photos, current rates) for seed and migration | Phase 0 | **Blocking P0-01/P0-50.** Asked in dev chat; no list provided yet. |
| 2 | Standard cancellation, deposit and damage-deposit policies; same across properties or per property? | Phase 1 | **Blocking P0-01.** No answer yet. |
| 3 | Instant booking vs request-to-book for each unit | Phase 1 | Open. |
| 4 | Which taxes and levies apply and how prices are displayed (inclusive or exclusive); GRA invoicing requirements | Phase 1 (tables), Phase 2 (invoices) | Open; must be confirmed with accountant before production. |
| 5 | Revenue recognition timing and chart of accounts; accounting software in use | Phase 2 | **Blocking P0-02 (P4).** Technical ADRs recorded (P1-P3); accountant answer still required. |
| 6 | Paystack account status; Stripe eligibility; need for USD pricing or only display | Phase 0 (apply now) | **Blocking P0-03.** Asked in dev chat; no status provided. |
| 7 | SMS and WhatsApp providers and sender ID | Phase 3 | **Blocking P0-03.** Asked in dev chat; no decision. |
| 8 | Staff structure per property (roles, who approves refunds, limits) | Phase 1 | **Blocking P0-01.** Initial RBAC matrix exists in docs/09; property-level staffing/limits still needed. |
| 9 | Check-in model: staffed front desk, self check-in, door codes? | Phase 3 | **Blocking P0-01.** No answer yet. |
| 10 | Current booking records (WhatsApp, spreadsheets) to migrate: format and volume | Phase 3 | **Blocking P0-01.** No answer yet. |
| 11 | Languages needed (English only at launch?) | Phase 1 | Open. |
| 12 | Brand name, domain, logo, design direction | Phase 0 | **Blocking P0-03.** Brand conflict unresolved: repo is `havenheights`, docs/product name is **Stayhub**. Domain/logo/design direction not provided. |
| 13 | Data retention periods for guest ID data and financial records (legal advice) | Phase 3 | Open; needs legal advice. |
| 14 | Budget, team size and decision makers | Phase 0 | **Blocking P0-03.** Asked in dev chat; no answer yet. |
| 15 | FX source and whether foreign guests are charged in USD or GHS | Phase 2 | Open. |
| 16 | Combined listings (one big home made of several units)? | Phase 4 | Open. |
| 17 | Channel manager vendor shortlist | Phase 4 | Open. |
| 18 | Staging deployment target/access (Vercel/Fly/Render/AWS) and who can deploy | Phase 0 | **Blocking P0-42 AC.** Guest/staff shells are deploy-ready; no staging target or credentials provided. |
| 19 | Who can set GitHub branch protection / required checks for `main`? | Phase 0 | **Blocking P0-13.** `gh` CLI not installed and no admin API access from this environment. |

## Phase 0 blockers (actionable now)
- P0-01: answer #1, #2, #8, #9, #10.
- P0-02: answer #5 (accountant) for ADR-P4; P1-P3 already recorded.
- P0-03: answer #6, #7, #12, #14 and confirm brand name (`havenheights` vs `Stayhub`).
- P0-13: a repo admin must configure branch protection on `main`.
- P0-41: run Lighthouse PWA + accessibility checks on the staff app build.
- P0-42: provide staging target/credentials and deploy `apps/web` (+ optionally `apps/staff`).
