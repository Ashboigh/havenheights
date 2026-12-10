# @stayhub/db

Database package: typed Prisma client, Row Level Security helpers, forward-only
SQL migrations and the migration runner.

## Layout

| Path | Purpose |
|---|---|
| `prisma/schema.prisma` | Query-layer types (ADR-013); kept in sync with the SQL by hand |
| `migrations/` | Forward-only `NNNN_name.sql` migrations |
| `src/migrate.ts` | Migration runner (`pnpm db:migrate`) |
| `src/bootstrap.ts` | Creates the non-owner runtime role (`pnpm db:bootstrap`) |
| `src/client.ts` | `createDbClient()` and `withTenant()` |
| `src/generated/prisma/` | Generated Prisma client; gitignored, rebuilt by install/build |

Prisma 7 is Rust-free and connects through the node-postgres driver adapter
(`@prisma/adapter-pg`), the same `pg` used by the migration runner (ADR-014).

## Commands (run from the repository root)

```bash
pnpm db:bootstrap        # create/repair the stayhub_app role (once per cluster)
pnpm db:migrate          # apply pending migrations as the owner role
pnpm db:migrate:status   # show applied and pending migrations
pnpm db:generate         # regenerate the Prisma client
```

Configuration comes from the repository `.env` (see `.env.example`) or the
process environment:

| Variable | Used by | Purpose |
|---|---|---|
| `DATABASE_URL` | API, tests | Runtime role `stayhub_app`; non-owner, subject to RLS |
| `MIGRATION_DATABASE_URL` | bootstrap, migrate, seed | Owner role that creates tables and bypasses RLS |
| `APP_DATABASE_PASSWORD` | bootstrap | Password for `stayhub_app` |

## Tenancy: `withTenant`

Every tenant table has the `tenant_isolation` policy from `0002_rls.sql`. A
transaction must set the tenant before querying:

```ts
import { createDbClient, withTenant } from '@stayhub/db';

const db = createDbClient(process.env.DATABASE_URL!);
const users = await withTenant(db, tenantId, (tx) => tx.user.findMany());
```

`withTenant` uses `set_config('app.tenant_id', '<uuid>', true)`, so the setting
is local to that transaction and cannot leak through a pooled connection. It
also rejects malformed tenant IDs. Queries outside `withTenant` see no rows.

Tenant creation and seeding are platform operations: use the owner connection
(`MIGRATION_DATABASE_URL`) because a new tenant's row cannot satisfy its own
policy yet.

## Adding a migration

1. Add `packages/db/migrations/0003_<name>.sql` (expand, migrate, contract).
2. If the new table has `tenant_id`, call `SELECT app.enable_tenant_rls('table_name');`
   and grant the app role the privileges it needs (default privileges already
   cover `SELECT/INSERT/UPDATE/DELETE`; revoke for append-only tables).
3. Update `prisma/schema.prisma` in the same pull request if the change affects
   the query layer.
4. Run `pnpm db:migrate` and commit the SQL, the schema and the task/docs update.

Migrations run one per transaction and are recorded in `schema_migrations` with
a SHA-256 checksum. Never edit an applied migration: the runner refuses to run
if a checksum changes. Statements that cannot run inside a transaction (for
example `CREATE INDEX CONCURRENTLY`) need the runner to grow an opt-out first.

## Tests

`pnpm test` covers the runner's filename and checksum handling. `pnpm test:int`
creates throwaway databases, migrates them from empty, checks the Phase 0 schema,
verifies the runner is idempotent and tamper-evident, and proves two-tenant
isolation for both `pg` and Prisma. The `MIGRATION_DATABASE_URL` role needs
`CREATEDB`, and `DATABASE_URL` must use the non-owner `stayhub_app` role: the
suite fails if the runtime role is a superuser or has `BYPASSRLS`.
