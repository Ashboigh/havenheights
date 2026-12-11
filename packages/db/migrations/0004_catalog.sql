-- 0004_catalog.sql
-- Properties, units and unit photos (P1-01/P1-02 foundation).

CREATE TABLE properties (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  company_id uuid NOT NULL REFERENCES companies(id),
  name text NOT NULL,
  address text,
  city text,
  region text,
  country char(2) NOT NULL DEFAULT 'GH',
  lat numeric(9,6),
  lng numeric(9,6),
  timezone text NOT NULL DEFAULT 'Africa/Accra',
  check_in_time time NOT NULL DEFAULT '14:00',
  check_out_time time NOT NULL DEFAULT '11:00',
  house_rules text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX properties_tenant_idx ON properties (tenant_id);
CREATE INDEX properties_company_idx ON properties (tenant_id, company_id);

CREATE TABLE units (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  property_id uuid NOT NULL REFERENCES properties(id),
  name text NOT NULL,
  unit_type text NOT NULL,
  max_guests int NOT NULL CHECK (max_guests > 0),
  included_guests int NOT NULL DEFAULT 2 CHECK (included_guests > 0),
  bedrooms int CHECK (bedrooms IS NULL OR bedrooms >= 0),
  bathrooms numeric(3,1) CHECK (bathrooms IS NULL OR bathrooms >= 0),
  amenities jsonb NOT NULL DEFAULT '[]'::jsonb,
  base_rate_minor bigint NOT NULL CHECK (base_rate_minor >= 0),
  currency char(3) NOT NULL DEFAULT 'GHS',
  booking_mode text NOT NULL DEFAULT 'instant' CHECK (booking_mode IN ('instant', 'request')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'out_of_service')),
  cancellation_policy_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (property_id, name)
);

CREATE INDEX units_tenant_idx ON units (tenant_id);
CREATE INDEX units_property_idx ON units (tenant_id, property_id);

CREATE TABLE unit_photos (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  url text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX unit_photos_unit_idx ON unit_photos (tenant_id, unit_id, sort_order);

SELECT app.enable_tenant_rls('properties');
SELECT app.enable_tenant_rls('units');
SELECT app.enable_tenant_rls('unit_photos');

GRANT SELECT, INSERT, UPDATE, DELETE ON
  properties,
  units,
  unit_photos
TO stayhub_app;
