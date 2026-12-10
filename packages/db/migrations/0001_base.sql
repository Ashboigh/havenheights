-- 0001_base.sql
-- Phase 0 base schema: extensions, tenancy and platform tables (docs/04).
--
-- Applied by packages/db/src/migrate.ts. Migrations are forward-only: never edit
-- a migration that has run outside your machine; add a new one instead.
-- Row Level Security policies for every tenant table land in P0-21.

CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE tenants (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE companies (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  legal_name text NOT NULL,
  tin text,
  vat_number text,
  base_currency char(3) NOT NULL DEFAULT 'GHS',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX companies_tenant_idx ON companies (tenant_id);

CREATE TABLE users (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  email citext,
  phone text,
  name text NOT NULL,
  password_hash text,
  kind text NOT NULL CHECK (kind IN ('staff', 'guest', 'api')),
  status text NOT NULL DEFAULT 'active',
  totp_secret_enc bytea,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email),
  UNIQUE (tenant_id, phone)
);

CREATE INDEX users_tenant_idx ON users (tenant_id);

CREATE TABLE roles (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL,
  permissions text[] NOT NULL,
  max_refund_minor bigint,
  max_discount_pct numeric(5, 2),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE role_assignments (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  scope_type text NOT NULL CHECK (scope_type IN ('all', 'company', 'property')),
  scope_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT role_assignments_scope_check CHECK (
    (scope_type = 'all' AND scope_id IS NULL)
    OR (scope_type <> 'all' AND scope_id IS NOT NULL)
  )
);

CREATE INDEX role_assignments_user_idx ON role_assignments (user_id);
CREATE INDEX role_assignments_role_idx ON role_assignments (role_id);
CREATE INDEX role_assignments_tenant_idx ON role_assignments (tenant_id);

CREATE TABLE sessions (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  refresh_hash text NOT NULL UNIQUE,
  user_agent text,
  ip inet,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_active_expiry_idx ON sessions (expires_at) WHERE revoked_at IS NULL;

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_id uuid,
  actor_ip inet,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id uuid,
  before jsonb,
  after jsonb,
  at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_tenant_at_idx ON audit_logs (tenant_id, at DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity, entity_id);

CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  type text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);

CREATE INDEX outbox_unpublished_idx ON outbox (created_at) WHERE published_at IS NULL;

CREATE TABLE idempotency_keys (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  key text NOT NULL,
  request_hash text NOT NULL,
  response jsonb,
  status_code int,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, key)
);

CREATE INDEX idempotency_keys_created_at_idx ON idempotency_keys (created_at);

CREATE TABLE settings (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  key text NOT NULL,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, key)
);

-- Append-only tables. Grants for the non-owner application role are applied in
-- P0-21 alongside RLS; the owner here is the migration role.
COMMENT ON TABLE audit_logs IS 'Append-only audit trail: every privileged action or state change.';
COMMENT ON TABLE outbox IS 'Transactional outbox: written with state changes, relayed at least once.';
