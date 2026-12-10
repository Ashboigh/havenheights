-- 0002_rls.sql
-- Tenant isolation for the Phase 0 tables (P0-21).
--
-- The application connects as the non-owner role `stayhub_app` (created by
-- `pnpm db:bootstrap`). Every transaction sets `app.tenant_id` with
-- `set_config('app.tenant_id', '<uuid>', true)`; the API does this through
-- `withTenant()` in packages/db/src/client.ts. When the setting is missing the
-- helper returns NULL and the policies match no rows, so access fails closed.
--
-- The table owner (migration role) still bypasses RLS, which is what lets
-- migrations and the seed script operate. Domain tables added in later phases
-- must call `app.enable_tenant_rls('table_name')` in their migration.

CREATE SCHEMA IF NOT EXISTS app;

CREATE OR REPLACE FUNCTION app.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid;
$$;

-- Apply the standard tenant policy to a table that has a `tenant_id` column.
-- Used by this migration and by later phases; keeps the policy definition in
-- one place so isolation cannot drift between tables.
CREATE OR REPLACE FUNCTION app.enable_tenant_rls(target_table regclass)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target_table);
  EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %s', target_table);
  EXECUTE format(
    'CREATE POLICY tenant_isolation ON %s USING (tenant_id = app.current_tenant_id()) WITH CHECK (tenant_id = app.current_tenant_id())',
    target_table
  );
END;
$$;

REVOKE ALL ON FUNCTION app.enable_tenant_rls(regclass) FROM PUBLIC;

-- The runtime role is cluster-level, so fail with an actionable error instead
-- of a cryptic "role does not exist" halfway through the grants below.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'stayhub_app') THEN
    RAISE EXCEPTION 'Role stayhub_app does not exist. Run `pnpm db:bootstrap` before migrating.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'stayhub_app' AND (rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'stayhub_app must not be a superuser or have BYPASSRLS; it would bypass RLS.';
  END IF;
END;
$$;

-- tenants is keyed by id rather than tenant_id, so it gets its own policy.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON tenants;
CREATE POLICY tenant_isolation ON tenants
  USING (id = app.current_tenant_id())
  WITH CHECK (id = app.current_tenant_id());

SELECT app.enable_tenant_rls('companies');
SELECT app.enable_tenant_rls('users');
SELECT app.enable_tenant_rls('roles');
SELECT app.enable_tenant_rls('role_assignments');
SELECT app.enable_tenant_rls('sessions');
SELECT app.enable_tenant_rls('settings');
SELECT app.enable_tenant_rls('idempotency_keys');

-- The audit trail is append-only for the application.
SELECT app.enable_tenant_rls('audit_logs');
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM stayhub_app;

-- The outbox relay marks rows as published, but never deletes them.
SELECT app.enable_tenant_rls('outbox');
REVOKE DELETE, TRUNCATE ON outbox FROM stayhub_app;

-- Runtime privileges. Nothing is granted on schema_migrations: only the
-- migration role reads or writes the migration ledger.
GRANT USAGE ON SCHEMA public, app TO stayhub_app;
GRANT EXECUTE ON FUNCTION app.current_tenant_id() TO stayhub_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  companies,
  users,
  roles,
  role_assignments,
  sessions,
  settings,
  idempotency_keys
TO stayhub_app;

GRANT SELECT, UPDATE ON tenants TO stayhub_app;
GRANT SELECT, INSERT ON audit_logs TO stayhub_app;
GRANT SELECT, INSERT, UPDATE ON outbox TO stayhub_app;

-- Tables added by later migrations inherit these privileges. Append-only
-- tables must revoke UPDATE/DELETE in their own migration, as above.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO stayhub_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO stayhub_app;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO stayhub_app', current_database());
END;
$$;

COMMENT ON FUNCTION app.current_tenant_id() IS
  'Current tenant for RLS, set per transaction via set_config(''app.tenant_id'', ..., true).';
COMMENT ON FUNCTION app.enable_tenant_rls(regclass) IS
  'Enable RLS and the standard tenant_isolation policy on a table with tenant_id.';
