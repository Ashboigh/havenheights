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

## Proposed (decide in Phase 0)
- ADR-P2 UUID version (v7 recommended for index locality).
- ADR-P3 Search backend (stay on Postgres until measured need).
- ADR-P4 Revenue recognition timing (per night at audit vs at booking), with accountant.

## ADR-014 Prisma 7 with the node-postgres driver adapter (Accepted, 2026-12-10)
Context: Prisma 7 removed the Rust query engine; clients connect through a driver adapter and generate TypeScript into the repository instead of `node_modules`.
Decision: use Prisma 7 (`prisma-client` generator, CommonJS output for NestJS) with `@prisma/adapter-pg`, sharing `pg` with the SQL migration runner. The generated client lives in `packages/db/src/generated/prisma`, is gitignored and is regenerated on install/build. IDs are client-generated UUIDv7 (`@default(uuid(7))`) while ADR-P2 remains formally open; this is reversible before production data exists.
Consequences: one Postgres driver for queries and migrations; no engine binary at runtime; `citext` typing needs the `postgresqlExtensions` preview feature until it is generally available; every schema edit requires regenerating the client.
