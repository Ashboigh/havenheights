# Property Booking and Management System (working name: Stayhub)

A direct-booking and property management platform for a single operator running 20+ short-stay properties in Ghana, with Mobile Money, card and international payments.

## Status
Design complete (v1.0 spec, v2.0 enterprise design). Phase 0 foundations in progress; start at `tasks/phase-0-foundations.md`.

## Local development
Prerequisites: Node 22+, pnpm 12, Docker.

```bash
pnpm install
docker compose up -d
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
pnpm db:bootstrap             # create the non-owner stayhub_app role (once per cluster)
pnpm db:migrate               # forward-only SQL migrations
pnpm db:seed                  # idempotent tenant, company, roles and admin
pnpm dev                      # api :3001, web :3000, staff :3002
```

The API uses `DATABASE_URL` (the non-owner `stayhub_app` role, subject to Row Level Security). Migrations, bootstrap and seed use `MIGRATION_DATABASE_URL` (the owner role).

Useful checks: `pnpm db:migrate:status`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:int`.

## Locked decisions
| Topic | Decision |
|---|---|
| Business model | Single operator, own properties only (no owner payouts) |
| Selling model | Home-style: each bookable thing is a specific **unit** |
| Scale | 20+ properties at launch, design headroom for 10x |
| Channels | Direct bookings first; iCal sync, then channel manager later |
| Tenancy | Single company now; `tenant_id` on every table and Row Level Security kept so SaaS stays possible |
| Payments | Paystack (Mobile Money + cards, GHS) first; international cards via Stripe or provider USD |
| Stack | NestJS, PostgreSQL 16, Redis + BullMQ, Next.js, AWS EC2/RDS, Cloudflare |
| Architecture | Modular monolith, transactional outbox, double-entry ledger |

## How to use this pack
1. Read `CLAUDE.md` (rules for any AI or human contributor).
2. Read `docs/` in numeric order for the full design.
3. Work through `tasks/` one phase at a time; each task has an ID, acceptance criteria and a definition of done.
4. Record any new decision in `docs/13-decisions-adr.md`. Resolve items in `docs/14-open-questions.md` before the phase that needs them.

## Document index
| File | Purpose |
|---|---|
| `CLAUDE.md` | Working rules, conventions, commands |
| `docs/00-vision-and-scope.md` | Goals, non-goals, users, success metrics |
| `docs/01-requirements.md` | Functional and non-functional requirements with IDs |
| `docs/02-architecture.md` | System design, modules, repo layout |
| `docs/03-domain-model.md` | Entities, states, business rules |
| `docs/04-database-schema.md` | PostgreSQL DDL, constraints, RLS |
| `docs/05-inventory-and-booking-engine.md` | Availability, holds, concurrency |
| `docs/06-pricing-and-taxes.md` | Rates, fees, taxes, cancellation policies |
| `docs/07-payments-and-ledger.md` | Payment flows, webhooks, ledger, reconciliation |
| `docs/08-api-spec.md` | REST conventions and endpoint catalogue |
| `docs/09-security-and-compliance.md` | RBAC, data protection, Ghana DPA |
| `docs/10-infrastructure-and-devops.md` | Environments, CI/CD, observability, DR |
| `docs/11-testing-strategy.md` | Test pyramid, concurrency and ledger tests |
| `docs/12-roadmap.md` | Phases, milestones, estimates |
| `docs/13-decisions-adr.md` | Architecture decision records |
| `docs/14-open-questions.md` | Items needing business answers |
| `docs/15-operations-and-ux.md` | Staff workflows, housekeeping, guest journeys |
| `tasks/phase-*.md` | Executable backlog per phase |
