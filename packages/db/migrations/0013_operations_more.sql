-- 0013_operations_more.sql
-- P3 scaffolds: check-in/out fields, KPI daily, privacy requests.

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checked_in_at timestamptz;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS checked_out_at timestamptz;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS no_show_at timestamptz;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS door_code_note text;

CREATE TABLE IF NOT EXISTS kpi_daily (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  business_date date NOT NULL,
  occupancy_pct numeric,
  adr_minor bigint,
  revpar_minor bigint,
  revenue_minor bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (property_id, business_date)
);

CREATE TABLE IF NOT EXISTS privacy_requests (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guest_id uuid REFERENCES guests(id) ON DELETE SET NULL,
  type text NOT NULL, -- export | erase
  status text NOT NULL DEFAULT 'requested',
  requested_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  notes text
);

SELECT app.enable_tenant_rls('kpi_daily');
SELECT app.enable_tenant_rls('privacy_requests');