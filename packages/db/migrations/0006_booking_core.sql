-- 0006_booking_core.sql
-- P1-10/P1-20: pricing, guests, bookings, and inventory blocks.

CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE rate_rules (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  period daterange NOT NULL,
  nightly_rate_minor bigint NOT NULL CHECK (nightly_rate_minor >= 0),
  weekend_rate_minor bigint CHECK (weekend_rate_minor IS NULL OR weekend_rate_minor >= 0),
  min_nights int,
  max_nights int,
  closed_to_arrival boolean NOT NULL DEFAULT false,
  closed_to_departure boolean NOT NULL DEFAULT false,
  priority int NOT NULL DEFAULT 0,
  label text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rate_rules_unit_period_idx ON rate_rules USING gist (unit_id, period);

CREATE TABLE fees (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scope_type text NOT NULL CHECK (scope_type IN ('tenant','property','unit')),
  scope_id uuid,
  name text NOT NULL,
  calc text NOT NULL CHECK (calc IN ('per_stay','per_night','per_guest_night','percent')),
  amount_minor bigint,
  percent numeric(6,3),
  taxable boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tax_rates (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  percent numeric(6,3) NOT NULL,
  applies_to text NOT NULL DEFAULT 'room_fee_taxable',
  compound_order int NOT NULL DEFAULT 1,
  effective daterange NOT NULL,
  inclusive boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cancellation_policies (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  rules jsonb NOT NULL,
  nonrefundable_fees jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE promo_codes (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code citext NOT NULL,
  kind text NOT NULL CHECK (kind IN ('percent','fixed')),
  value numeric(12,2) NOT NULL,
  valid daterange,
  max_uses int,
  used_count int NOT NULL DEFAULT 0,
  min_nights int,
  unit_scope uuid[],
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE guests (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email citext,
  phone text,
  nationality char(2),
  id_type text,
  id_number_enc bytea,
  blacklisted boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE guest_consents (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guest_id uuid NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  granted boolean NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  source text
);

CREATE TABLE bookings (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  reference text NOT NULL,
  unit_id uuid NOT NULL REFERENCES units(id),
  guest_id uuid NOT NULL REFERENCES guests(id),
  stay daterange NOT NULL,
  adults int NOT NULL,
  children int NOT NULL DEFAULT 0,
  status text NOT NULL,
  source text NOT NULL DEFAULT 'direct',
  currency char(3) NOT NULL,
  subtotal_minor bigint NOT NULL,
  tax_minor bigint NOT NULL,
  total_minor bigint NOT NULL,
  paid_minor bigint NOT NULL DEFAULT 0,
  refunded_minor bigint NOT NULL DEFAULT 0,
  price_snapshot jsonb NOT NULL,
  policy_snapshot jsonb NOT NULL,
  fx_rate numeric(18,8),
  special_requests text,
  cancelled_at timestamptz,
  cancel_reason text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, reference)
);
CREATE INDEX bookings_tenant_unit_stay_idx ON bookings USING gist (unit_id, stay);

CREATE TABLE folio_items (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('room','fee','tax','discount','extra','payment','refund')),
  description text NOT NULL,
  amount_minor bigint NOT NULL,
  currency char(3) NOT NULL,
  posted_at timestamptz NOT NULL DEFAULT now(),
  business_date date
);

CREATE TABLE unit_blocks (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  stay daterange NOT NULL,
  kind text NOT NULL CHECK (kind IN ('booking','hold','maintenance','owner','external')),
  booking_id uuid REFERENCES bookings(id) ON DELETE CASCADE,
  expires_at timestamptz,
  note text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hold_has_expiry CHECK ((kind = 'hold') = (expires_at IS NOT NULL)),
  CONSTRAINT unit_blocks_no_overlap EXCLUDE USING gist (unit_id WITH =, stay WITH &&)
);
CREATE INDEX unit_blocks_unit_idx ON unit_blocks USING gist (unit_id, stay);
CREATE INDEX unit_blocks_hold_expires_idx ON unit_blocks (expires_at) WHERE kind = 'hold';

SELECT app.enable_tenant_rls('rate_rules');
SELECT app.enable_tenant_rls('fees');
SELECT app.enable_tenant_rls('tax_rates');
SELECT app.enable_tenant_rls('cancellation_policies');
SELECT app.enable_tenant_rls('promo_codes');
SELECT app.enable_tenant_rls('guests');
SELECT app.enable_tenant_rls('guest_consents');
SELECT app.enable_tenant_rls('bookings');
SELECT app.enable_tenant_rls('folio_items');
SELECT app.enable_tenant_rls('unit_blocks');