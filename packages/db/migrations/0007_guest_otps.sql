-- 0007_guest_otps.sql
-- P1-31: guest OTP verification codes (hashed).

CREATE TABLE guest_otps (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  phone text,
  email citext,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX guest_otps_lookup_idx ON guest_otps (tenant_id, phone, email, created_at DESC);

SELECT app.enable_tenant_rls('guest_otps');