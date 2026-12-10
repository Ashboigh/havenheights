# @stayhub/db

Database package: Prisma schema, SQL migrations, seed and query helpers.

- ORM: **Prisma** (ADR-P1). Migrations stay hand-written SQL so PostgreSQL
  exclusion constraints (ADR-003) and Row Level Security (invariant 7) are
  expressed in the database, not only in the ORM.
- The Prisma schema is introduced with the base migration in **P0-20**, which
  is why this package currently only holds its build shell.
- `prisma migrate` is not used to author schema changes; `packages/db/migrations`
  is forward-only, expand/migrate/contract, per `CLAUDE.md`.
