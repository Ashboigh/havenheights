# CLAUDE.md: working rules for this repository

## Project
Single-operator property booking and management platform (home-style units, 20+ properties, Ghana). Read `README.md` for locked decisions and `docs/` for the design. The docs are the source of truth; if code and docs disagree, fix one and log it in `docs/13-decisions-adr.md`.

## Non-negotiable invariants
1. **No double booking.** Enforced by a PostgreSQL exclusion constraint on `unit_blocks`. Application locks are an optimisation only.
2. **Money is integer minor units** (pesewas, cents) plus a currency code. Never floats.
3. **The ledger balances.** Every journal has equal debits and credits per currency. Ledger rows are append-only; corrections are reversing entries.
4. **Webhooks are the source of truth** for payment success, never the browser redirect. Handlers are idempotent.
5. **Prices are computed on the server** and snapshotted on the booking.
6. **Every state change writes an audit event and an outbox event** in the same transaction.
7. **Tenant isolation:** every business table has `tenant_id`; Row Level Security is on.
8. **No card data** touches our servers.

## Stack and conventions
- TypeScript strict mode everywhere. NestJS (API), Next.js (guest site and staff app), PostgreSQL 16, Redis, BullMQ.
- Monorepo (pnpm workspaces): `apps/api`, `apps/web`, `apps/staff`, `packages/shared`, `packages/db`, `infra/`.
- Module boundaries: a module may only call another module through its exported service interface, never its tables. Enforced with lint rules.
- Migrations: SQL files in `packages/db/migrations`, forward-only, backward-compatible (expand, migrate, contract).
- API: REST, `/v1`, OpenAPI generated, cursor pagination, `Idempotency-Key` on creating POSTs.
- Dates: ISO 8601. Stays use half-open ranges `[check_in, check_out)`. Property time zone stored on `properties.timezone`.
- Errors: machine-readable `code`, human `message`, `correlation_id`. No internals leaked.
- Naming: snake_case in the database, camelCase in TypeScript, kebab-case for files.
- Commits: conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).

## Definition of done (every task)
- Acceptance criteria in the task file are met.
- Unit and integration tests added; CI green.
- Migrations reviewed and reversible-in-practice.
- OpenAPI updated if the API changed.
- Docs updated if behaviour or schema changed.
- No new lint, type or security-scan warnings.
- Audit and outbox events emitted for state changes.

## Commands (to be created in Phase 0)
```bash
pnpm install
docker compose up -d          # postgres, redis, mailhog, mock providers
pnpm db:migrate && pnpm db:seed
pnpm dev                      # api + web + staff
pnpm test                     # unit
pnpm test:int                 # integration (needs docker compose)
pnpm test:concurrency         # booking race tests
pnpm lint && pnpm typecheck
```

## How to work
- Pick the next unchecked task in the current `tasks/phase-*.md`. Do not start a later phase early.
- Write the test first for inventory, pricing, tax, refund and ledger logic.
- If a requirement is unclear, check `docs/14-open-questions.md`; if unresolved, ask rather than guess.
- Keep secrets out of the repo. Use `.env.example` for names only.
- Tax rates, levies and GRA invoicing rules are **data, not code**, and must be confirmed with an accountant before production use.
