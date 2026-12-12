-- 0011_invoices_scaffold.sql
-- P2-24 scaffold ONLY. GRA/tax fields/numbering rules require accountant sign-off before production use.

CREATE TABLE invoice_sequences (
  company_id uuid PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  next_number bigint NOT NULL DEFAULT 1
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
  payment_id uuid REFERENCES payments(id) ON DELETE SET NULL,
  invoice_no text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('invoice','credit_note')),
  status text NOT NULL DEFAULT 'issued',
  currency char(3) NOT NULL,
  subtotal_minor bigint NOT NULL DEFAULT 0,
  tax_minor bigint NOT NULL DEFAULT 0,
  total_minor bigint NOT NULL DEFAULT 0,
  issued_at timestamptz NOT NULL DEFAULT now(),
  pdf_url text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (company_id, invoice_no)
);

SELECT app.enable_tenant_rls('invoices');
ALTER TABLE invoice_sequences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON invoice_sequences;
CREATE POLICY tenant_isolation ON invoice_sequences
  USING (EXISTS (SELECT 1 FROM companies c WHERE c.id = company_id AND c.tenant_id = app.current_tenant_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM companies c WHERE c.id = company_id AND c.tenant_id = app.current_tenant_id()));