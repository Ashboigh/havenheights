# 13. Architecture Decision Records

Format: status (Accepted/Proposed/Superseded), context, decision, consequences. Add new records at the bottom.

## ADR-001 Modular monolith first (Accepted)
Context: small team, need speed and operational simplicity. Decision: one NestJS deployable with enforced module boundaries. Consequences: simple deploys and transactions; must police boundaries; extraction later through outbox events.

## ADR-002 PostgreSQL as system of record (Accepted)
Decision: PostgreSQL 16 for exclusion constraints, RLS, JSONB, transactions. Consequences: no second primary store; search stays in Postgres until proven insufficient.

## ADR-003 Database-enforced inventory integrity (Accepted)
Decision: GiST exclusion constraint on `(unit_id, stay)` in `unit_blocks`. Consequences: double booking impossible regardless of caller; conflicts surface as SQLSTATE 23P01.

## ADR-004 Home-style units, specific-unit selling (Accepted, 2026-12-10)
Context: owner sells apartments and houses individually. Decision: bookable item is a unit; no room-type pooling. Consequences: simpler inventory; room-type pooling can be added later as a new table without changing `unit_blocks`.

## ADR-005 Single operator, tenant-ready (Accepted, 2026-12-10)
Decision: no owner payouts and no tenant management UI now; keep `tenant_id` and RLS. Consequences: small cost now, SaaS path preserved.

## ADR-006 Double-entry append-only ledger (Accepted)
Decision: all money movement as balanced journals, corrections by reversal. Consequences: auditable and explainable; requires accounting input on chart of accounts and revenue recognition.

## ADR-007 Transactional outbox, idempotent consumers (Accepted)
Decision: events written with state changes, relayed at least once. Consequences: no lost notifications or postings; consumers must be idempotent.

## ADR-008 Provider abstraction for payments, SMS, email (Accepted)
Decision: adapter interfaces; Paystack primary for GHS and Mobile Money; Stripe or USD-capable provider for international. Consequences: swap or add providers without touching booking logic.

## ADR-009 Money as integer minor units (Accepted)
Decision: `bigint` plus currency code everywhere. Consequences: no float errors; careful rounding rules (doc 06).

## ADR-010 Channels deferred; iCal then channel manager (Accepted, 2026-12-10)
Decision: launch with direct bookings; add iCal, then integrate through a certified channel manager rather than direct OTA APIs. Consequences: faster and lower risk; inventory design already supports `external` blocks.

## ADR-011 Staff app as PWA, no native apps (Accepted)
Decision: Next.js PWA with offline tolerance for housekeeping. Consequences: one codebase; revisit native apps after launch if needed.

## ADR-012 Infrastructure as code and CI/CD (Accepted)
Decision: Terraform and GitHub Actions for all environments. Consequences: reproducible environments; no console changes.

## ADR-013 Prisma for the query layer, SQL for migrations (Accepted, 2026-12-10)
Context: the team wants typed queries and a familiar schema tool, while exclusion constraints, RLS and partitioning must be expressed in PostgreSQL itself.
Decision: Prisma is the ORM/query layer; schema changes are authored as hand-written, forward-only SQL migrations in `packages/db/migrations`, with the Prisma schema kept in sync for types. `prisma migrate` is not the migration authoring tool.
Consequences: good TypeScript DX and tooling; extra step to regenerate the client after migrations; anything Prisma cannot express still goes through raw SQL, which we already require for ADR-003 and RLS.

## ADR-014 Prisma 7 with the node-postgres driver adapter (Accepted, 2026-12-10)
Context: Prisma 7 removed the Rust query engine; clients connect through a driver adapter and generate TypeScript into the repository instead of `node_modules`.
Decision: use Prisma 7 (`prisma-client` generator, CommonJS output for NestJS) with `@prisma/adapter-pg`, sharing `pg` with the SQL migration runner. The generated client lives in `packages/db/src/generated/prisma`, is gitignored and is regenerated on install/build. IDs are client-generated UUIDv7 (`@default(uuid(7))`) while ADR-P2 remains formally open; this is reversible before production data exists.
Consequences: one Postgres driver for queries and migrations; no engine binary at runtime; `citext` typing needs the `postgresqlExtensions` preview feature until it is generally available; every schema edit requires regenerating the client.

## ADR-015 Non-owner runtime role and RLS helper (Accepted, 2026-12-10)
Context: tenant isolation must survive application bugs, and the table owner bypasses Row Level Security in PostgreSQL.
Decision: the API connects as `stayhub_app`, a non-owner cluster role with `NOSUPERUSER` and `NOBYPASSRLS`; migrations, bootstrap and seed use a separate owner connection (`MIGRATION_DATABASE_URL`). `0002_rls.sql` defines `app.current_tenant_id()`, `app.enable_tenant_rls(regclass)` and a `tenant_isolation` policy on every Phase 0 table (including an `id`-based policy on `tenants`). The app role receives only the grants it needs, and `audit_logs` is append-only. `withTenant()` sets `app.tenant_id` for the transaction with `set_config(..., true)`.
Consequences: a missing tenant setting returns no rows; cross-tenant reads, writes, updates and deletes are blocked by the database; tenant creation and seeding must use the owner role; every new tenant table must call the RLS helper in its migration; the role name is fixed in SQL, so renaming it requires a migration.

## ADR-P4 Revenue recognition timing (Proposed, pending accountant)
Context: the ledger must record revenue in a way that matches accounting/tax practice for Ghana short-stay accommodation (see `docs/06-accounting-money-tax.md` and `docs/14-open-questions.md`).
Options:
- **A (booking-time):** recognize revenue when a booking is confirmed/paid; simpler operations, but can misstate period revenue for stays crossing month-end.
- **B (stay/nightly):** recognize revenue per night stayed (or at night audit/check-in) with unearned revenue liability until earned; better period matching, more moving parts.
- **C (check-out):** recognize at check-out; simple but weak for long stays/month-end.
Decision: **pending accountant confirmation** (required before production ledger posting rules are finalized).
Consequences: until decided, ledger posting code must keep recognition rules configurable/data-driven; reports must label revenue as provisional.

## ADR-016 Phase 1 start with deferred P0 items (Accepted, owner override 2026-12-11)
Context: Phase 0 exit criteria were not fully evidenced (P0-01/02/03/42/50-53 partially blocked).
Decision: owner approved proceeding to Phase 1 now; deferred P0 items remain open and must be
completed before production launch.
Consequences: faster product progress, but staging/infra/observability/email-deliverability/
accounting sign-off risks remain until deferred items are closed.

## Proposed (decide before production)
- ADR-P4 accountant sign-off on option A/B/C and chart-of-accounts mapping.
