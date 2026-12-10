# 04. Database Schema (PostgreSQL 16)

Conventions: `uuid` primary keys (UUIDv7 preferred), `tenant_id` on every business table, `created_at`/`updated_at` timestamptz, money as `bigint` minor units with `char(3)` currency, soft delete only where noted. All tables have RLS enabled.

## Extensions and tenancy
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- Example RLS policy (run AFTER the table exists; a migration helper applies it to every tenant table)
ALTER TABLE units ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON units
  USING (tenant_id = current_setting('app.tenant_id')::uuid);
```
The application connects as a non-owner role so RLS cannot be bypassed; the API sets `SET LOCAL app.tenant_id = '<uuid>'` at the start of every transaction.

Implementation (P0-21): `pnpm db:bootstrap` creates the cluster role `stayhub_app` (`NOSUPERUSER`, `NOBYPASSRLS`), while `MIGRATION_DATABASE_URL` uses the schema owner (`stayhub` locally). `0002_rls.sql` adds `app.current_tenant_id()` and `app.enable_tenant_rls(regclass)`, enables the `tenant_isolation` policy on every Phase 0 table, and grants the app role only the privileges it needs (`audit_logs` stays append-only). `withTenant()` in `packages/db/src/client.ts` wraps a Prisma transaction and calls `set_config('app.tenant_id', '<uuid>', true)`. Later domain tables must call `SELECT app.enable_tenant_rls('table_name');` in their migration.

## Organisation
```sql
CREATE TABLE tenants   (id uuid PRIMARY KEY, name text NOT NULL, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE companies (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants(id),
  legal_name text NOT NULL, tin text, vat_number text,
  base_currency char(3) NOT NULL DEFAULT 'GHS', created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE properties (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, company_id uuid NOT NULL REFERENCES companies(id),
  name text NOT NULL, address text, city text, region text, country char(2) DEFAULT 'GH',
  lat numeric(9,6), lng numeric(9,6), timezone text NOT NULL DEFAULT 'Africa/Accra',
  check_in_time time NOT NULL DEFAULT '14:00', check_out_time time NOT NULL DEFAULT '11:00',
  house_rules text, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE units (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, property_id uuid NOT NULL REFERENCES properties(id),
  name text NOT NULL, unit_type text NOT NULL, max_guests int NOT NULL CHECK (max_guests > 0),
  included_guests int NOT NULL DEFAULT 2, bedrooms int, bathrooms numeric(3,1),
  amenities jsonb NOT NULL DEFAULT '[]', base_rate_minor bigint NOT NULL CHECK (base_rate_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'GHS', booking_mode text NOT NULL DEFAULT 'instant'
    CHECK (booking_mode IN ('instant','request')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','out_of_service')),
  cancellation_policy_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  UNIQUE (property_id, name));
CREATE TABLE unit_photos (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, unit_id uuid NOT NULL REFERENCES units(id),
  url text NOT NULL, sort_order int NOT NULL DEFAULT 0);
```

## Identity and access
```sql
CREATE TABLE users (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, email citext, phone text, name text NOT NULL,
  password_hash text, kind text NOT NULL CHECK (kind IN ('staff','guest','api')),
  status text NOT NULL DEFAULT 'active', totp_secret_enc bytea, totp_confirmed_at timestamptz, last_login_at timestamptz,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), UNIQUE (tenant_id, email), UNIQUE (tenant_id, phone));
CREATE TABLE roles (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text NOT NULL,
  permissions text[] NOT NULL, max_refund_minor bigint, max_discount_pct numeric(5,2),
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), UNIQUE (tenant_id, name));
CREATE TABLE role_assignments (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, user_id uuid NOT NULL REFERENCES users(id),
  role_id uuid NOT NULL REFERENCES roles(id), scope_type text NOT NULL CHECK (scope_type IN ('all','company','property')),
  scope_id uuid, created_at timestamptz DEFAULT now(),
  CHECK ((scope_type = 'all') = (scope_id IS NULL)));
CREATE TABLE sessions (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, user_id uuid NOT NULL,
  refresh_hash text NOT NULL UNIQUE, user_agent text, ip inet, expires_at timestamptz NOT NULL, revoked_at timestamptz,
  two_factor_verified_at timestamptz, created_at timestamptz DEFAULT now());
CREATE TABLE user_recovery_codes (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, user_id uuid NOT NULL REFERENCES users(id),
  code_hash text NOT NULL, used_at timestamptz, created_at timestamptz DEFAULT now());
```

## Inventory (the critical table)
```sql
CREATE TABLE unit_blocks (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, unit_id uuid NOT NULL REFERENCES units(id),
  stay daterange NOT NULL,                       -- [check_in, check_out)
  kind text NOT NULL CHECK (kind IN ('booking','hold','maintenance','owner','external')),
  booking_id uuid, expires_at timestamptz, note text, created_by uuid,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT hold_has_expiry CHECK ((kind = 'hold') = (expires_at IS NOT NULL)),
  CONSTRAINT unit_blocks_no_overlap EXCLUDE USING gist (unit_id WITH =, stay WITH &&)
);
CREATE INDEX unit_blocks_unit_idx ON unit_blocks USING gist (unit_id, stay);
```
Expired holds must be deleted promptly by the expiry job; as a safety net, availability queries and inserts also treat `kind='hold' AND expires_at < now()` as free (see doc 05 for the delete-then-insert pattern inside one transaction).

## Rates, taxes, policies
```sql
CREATE TABLE rate_rules (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, unit_id uuid NOT NULL REFERENCES units(id),
  period daterange NOT NULL, nightly_rate_minor bigint NOT NULL, weekend_rate_minor bigint,
  min_nights int, max_nights int, closed_to_arrival boolean DEFAULT false,
  closed_to_departure boolean DEFAULT false, priority int NOT NULL DEFAULT 0, label text);
CREATE TABLE fees (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, scope_type text NOT NULL, scope_id uuid,
  name text NOT NULL, calc text NOT NULL CHECK (calc IN ('per_stay','per_night','per_guest_night','percent')),
  amount_minor bigint, percent numeric(6,3), taxable boolean DEFAULT true, active boolean DEFAULT true);
CREATE TABLE tax_rates (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, company_id uuid NOT NULL, name text NOT NULL,
  percent numeric(6,3) NOT NULL, applies_to text NOT NULL, compound_order int NOT NULL DEFAULT 1,
  effective daterange NOT NULL, inclusive boolean NOT NULL DEFAULT false);
CREATE TABLE cancellation_policies (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, name text NOT NULL,
  rules jsonb NOT NULL,   -- [{"hours_before_checkin":168,"refund_pct":100},{"hours_before_checkin":48,"refund_pct":50},{"hours_before_checkin":0,"refund_pct":0}]
  nonrefundable_fees jsonb DEFAULT '[]');
CREATE TABLE promo_codes (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, code citext NOT NULL, kind text NOT NULL,
  value numeric(12,2) NOT NULL, valid daterange, max_uses int, used_count int NOT NULL DEFAULT 0,
  min_nights int, unit_scope uuid[], UNIQUE (tenant_id, code));
```

## Guests and bookings
```sql
CREATE TABLE guests (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, user_id uuid, full_name text NOT NULL, email citext, phone text,
  nationality char(2), id_type text, id_number_enc bytea, blacklisted boolean DEFAULT false, notes text,
  created_at timestamptz DEFAULT now());
CREATE TABLE guest_consents (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, guest_id uuid NOT NULL REFERENCES guests(id),
  purpose text NOT NULL, granted boolean NOT NULL, at timestamptz DEFAULT now(), source text);
CREATE TABLE bookings (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, reference text NOT NULL, unit_id uuid NOT NULL REFERENCES units(id),
  guest_id uuid NOT NULL REFERENCES guests(id), stay daterange NOT NULL,
  adults int NOT NULL, children int NOT NULL DEFAULT 0,
  status text NOT NULL, source text NOT NULL DEFAULT 'direct',
  currency char(3) NOT NULL, subtotal_minor bigint NOT NULL, tax_minor bigint NOT NULL, total_minor bigint NOT NULL,
  paid_minor bigint NOT NULL DEFAULT 0, refunded_minor bigint NOT NULL DEFAULT 0,
  price_snapshot jsonb NOT NULL, policy_snapshot jsonb NOT NULL, fx_rate numeric(18,8),
  special_requests text, cancelled_at timestamptz, cancel_reason text, created_by uuid,
  version int NOT NULL DEFAULT 1, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  UNIQUE (tenant_id, reference));
CREATE TABLE folio_items (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, booking_id uuid NOT NULL REFERENCES bookings(id),
  kind text NOT NULL CHECK (kind IN ('room','fee','tax','discount','extra','payment','refund')),
  description text NOT NULL, amount_minor bigint NOT NULL, currency char(3) NOT NULL, posted_at timestamptz DEFAULT now(), business_date date);
```

## Payments and finance
```sql
CREATE TABLE payment_intents (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, booking_id uuid NOT NULL REFERENCES bookings(id),
  provider text NOT NULL, provider_ref text, idempotency_key text NOT NULL, amount_minor bigint NOT NULL,
  currency char(3) NOT NULL, method text, status text NOT NULL, checkout_url text, expires_at timestamptz,
  created_at timestamptz DEFAULT now(), UNIQUE (tenant_id, idempotency_key));
CREATE TABLE payments (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, booking_id uuid NOT NULL REFERENCES bookings(id),
  intent_id uuid REFERENCES payment_intents(id), provider text NOT NULL, provider_ref text NOT NULL,
  method text NOT NULL, amount_minor bigint NOT NULL, fee_minor bigint, currency char(3) NOT NULL,
  status text NOT NULL, raw jsonb, paid_at timestamptz, UNIQUE (provider, provider_ref));
CREATE TABLE refunds (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, payment_id uuid NOT NULL REFERENCES payments(id),
  amount_minor bigint NOT NULL, reason text, status text NOT NULL, requested_by uuid, approved_by uuid,
  provider_ref text, created_at timestamptz DEFAULT now());
CREATE TABLE disputes (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, payment_id uuid NOT NULL REFERENCES payments(id),
  provider_ref text, amount_minor bigint, reason text, status text NOT NULL DEFAULT 'open', evidence jsonb, opened_at timestamptz DEFAULT now(), resolved_at timestamptz);
CREATE TABLE webhook_events (id uuid PRIMARY KEY, provider text NOT NULL, event_id text NOT NULL, payload jsonb NOT NULL,
  received_at timestamptz DEFAULT now(), processed_at timestamptz, UNIQUE (provider, event_id));
CREATE TABLE ledger_accounts (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, company_id uuid NOT NULL,
  code text NOT NULL, name text NOT NULL, type text NOT NULL CHECK (type IN ('asset','liability','revenue','expense','equity')),
  UNIQUE (company_id, code));
CREATE TABLE ledger_entries (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, company_id uuid NOT NULL, journal_id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES ledger_accounts(id), direction char(1) NOT NULL CHECK (direction IN ('D','C')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0), currency char(3) NOT NULL,
  booking_id uuid, payment_id uuid, business_date date NOT NULL, posted_at timestamptz DEFAULT now(), memo text);
-- Append-only: REVOKE UPDATE, DELETE on ledger_entries from the app role.
-- Balance check: a DEFERRABLE INITIALLY DEFERRED constraint trigger asserts
-- SUM(D) = SUM(C) per (journal_id, currency) at commit.
CREATE TABLE invoices (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, company_id uuid NOT NULL, number text NOT NULL,
  booking_id uuid, kind text NOT NULL CHECK (kind IN ('invoice','credit_note')), total_minor bigint NOT NULL,
  currency char(3) NOT NULL, issued_at timestamptz DEFAULT now(), pdf_url text, UNIQUE (company_id, number));
CREATE TABLE settlements (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, provider text NOT NULL, period daterange NOT NULL,
  gross_minor bigint, fees_minor bigint, net_minor bigint, currency char(3), status text, raw jsonb);
```

## Operations, comms, platform
```sql
CREATE TABLE housekeeping_tasks (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, unit_id uuid NOT NULL, booking_id uuid,
  kind text NOT NULL DEFAULT 'turnover', status text NOT NULL DEFAULT 'dirty'
    CHECK (status IN ('dirty','in_progress','cleaned','inspected','blocked')),
  assigned_to uuid, due_at timestamptz, checklist jsonb, notes text, completed_at timestamptz);
CREATE TABLE work_orders (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, unit_id uuid NOT NULL, title text NOT NULL,
  priority text NOT NULL DEFAULT 'normal', status text NOT NULL DEFAULT 'open', assigned_to uuid,
  cost_minor bigint, blocks_unit boolean DEFAULT false, opened_at timestamptz DEFAULT now(), closed_at timestamptz);
CREATE TABLE night_audits (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, property_id uuid NOT NULL,
  business_date date NOT NULL, closed_by uuid, closed_at timestamptz, summary jsonb, UNIQUE (property_id, business_date));
CREATE TABLE reviews (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, booking_id uuid NOT NULL UNIQUE, rating int CHECK (rating BETWEEN 1 AND 5),
  comment text, reply text, status text NOT NULL DEFAULT 'pending');
CREATE TABLE messages (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, booking_id uuid NOT NULL, sender_user_id uuid, body text NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE outbound_messages (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, channel text NOT NULL, to_addr text NOT NULL,
  template text NOT NULL, payload jsonb, status text NOT NULL DEFAULT 'queued', provider_ref text, attempts int DEFAULT 0, sent_at timestamptz);
CREATE TABLE ical_feeds (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, unit_id uuid NOT NULL, url text NOT NULL,
  last_synced_at timestamptz, last_status text);
CREATE TABLE outbox (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, type text NOT NULL, payload jsonb NOT NULL,
  created_at timestamptz DEFAULT now(), published_at timestamptz);
CREATE INDEX outbox_unpublished ON outbox (created_at) WHERE published_at IS NULL;
CREATE TABLE audit_logs (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, actor_id uuid, actor_ip inet, action text NOT NULL,
  entity text NOT NULL, entity_id uuid, before jsonb, after jsonb, at timestamptz DEFAULT now());
CREATE TABLE idempotency_keys (tenant_id uuid NOT NULL, key text NOT NULL, request_hash text NOT NULL,
  response jsonb, status_code int, created_at timestamptz DEFAULT now(), PRIMARY KEY (tenant_id, key));
CREATE TABLE settings (tenant_id uuid NOT NULL, key text NOT NULL, value jsonb NOT NULL, updated_at timestamptz DEFAULT now(), PRIMARY KEY (tenant_id, key));
```

## Key indexes to add
`bookings (unit_id, stay)` GiST, `bookings (guest_id)`, `bookings (status, created_at)`, `payments (booking_id)`, `ledger_entries (journal_id)`, `ledger_entries (account_id, business_date)`, `housekeeping_tasks (unit_id, status)`, `outbound_messages (status, created_at)`.

## Migration rules
Forward-only SQL migrations; add nullable column, backfill, then enforce; never rename in place in one release; every migration tested on a production-size copy.

Migrations live in `packages/db/migrations` as `<version>_<name>.sql` and are applied by `packages/db/src/migrate.ts` (`pnpm db:migrate`). Each migration runs in its own transaction and is recorded in `schema_migrations` with a SHA-256 checksum, so editing an applied migration is rejected. Prisma is the query layer only (ADR-013); `prisma migrate` is not the authoring tool.
