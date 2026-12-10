# @stayhub/db

Database package: typed Prisma client, forward-only SQL migrations and the
migration runner.

## Layout

| Path | Purpose |
|---|---|
| `prisma/schema.prisma` | Query-layer types (ADR-013); kept in sync with the SQL by hand |
| `migrations/` | Forward-only `NNNN_name.sql` migrations |
| `src/migrate.ts` | Migration runner (`pnpm db:migrate`) |
| `src/client.ts` | `createDbClient(databaseUrl)` factory |
| `src/generated/prisma/` | Generated Prisma client; gitignored, rebuilt by install/build |

Prisma 7 is Rust-free and connects through the node-postgres driver adapter
(`@prisma/adapter-pg`), the same `pg` used by the migration runner (ADR-014).

## Commands (run from the repository root)

```bash
pnpm db:migrate          # apply pending migrations
pnpm db:migrate:status   # show applied and pending migrations
pnpm db:generate         # regenerate the Prisma client
```

`DATABASE_URL` is read from the repository `.env` (see `.env.example`) or the
process environment.

## Adding a migration

1. Add `packages/db/migrations/0002_<name>.sql` (expand, migrate, contract).
2. Update `prisma/schema.prisma` in the same pull request if the change affects
   the query layer.
3. Run `pnpm db:migrate` and commit the SQL, the schema and the task/docs update.

Migrations run one per transaction and are recorded in `schema_migrations` with
a SHA-256 checksum. Never edit an applied migration: the runner refuses to run
if a checksum changes. Statements that cannot run inside a transaction (for
example `CREATE INDEX CONCURRENTLY`) need the runner to grow an opt-out first.

## Tests

`pnpm test` covers the runner's filename and checksum handling. `pnpm test:int`
creates a throwaway database, migrates it from empty, checks the Phase 0 schema,
verifies the runner is idempotent and tamper-evident, and reads/writes through
the generated Prisma client. The role in `DATABASE_URL` needs `CREATEDB`.
