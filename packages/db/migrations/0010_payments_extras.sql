-- 0010_payments_extras.sql
-- P2: payment schedules, receipts, disputes (minimal scaffold).

CREATE TABLE payment_schedules (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  type text NOT NULL, -- full | deposit
  due_at timestamptz NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  status text NOT NULL DEFAULT 'due',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE receipts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  receipt_no text NOT NULL,
  url text,
  issued_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, receipt_no)
);

CREATE TABLE disputes (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  payment_id uuid REFERENCES payments(id) ON DELETE SET NULL,
  provider text NOT NULL,
  provider_ref text,
  amount_minor bigint,
  currency char(3),
  status text NOT NULL,
  reason text,
  opened_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  raw jsonb
);

SELECT app.enable_tenant_rls('payment_schedules');
SELECT app.enable_tenant_rls('receipts');
SELECT app.enable_tenant_rls('disputes');