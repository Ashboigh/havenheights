-- 0009_ledger.sql
-- P2-20/21: ledger accounts and append-only balanced journal entries.

CREATE TABLE ledger_accounts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('asset','liability','revenue','expense','equity')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, code)
);

CREATE TABLE ledger_entries (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  journal_id uuid NOT NULL,
  account_id uuid NOT NULL REFERENCES ledger_accounts(id),
  direction char(1) NOT NULL CHECK (direction IN ('D','C')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
  payment_id uuid REFERENCES payments(id) ON DELETE SET NULL,
  business_date date NOT NULL,
  posted_at timestamptz NOT NULL DEFAULT now(),
  memo text
);

CREATE INDEX ledger_entries_journal_idx ON ledger_entries (journal_id);
CREATE INDEX ledger_entries_account_idx ON ledger_entries (account_id, business_date);

CREATE OR REPLACE FUNCTION app.assert_balanced_journal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_journal_id uuid;
  unbalanced record;
BEGIN
  v_journal_id := COALESCE(NEW.journal_id, OLD.journal_id);
  FOR unbalanced IN
    SELECT currency,
           SUM(CASE WHEN direction = 'D' THEN amount_minor ELSE 0 END) AS debits,
           SUM(CASE WHEN direction = 'C' THEN amount_minor ELSE 0 END) AS credits
    FROM ledger_entries
    WHERE journal_id = v_journal_id
    GROUP BY currency
    HAVING SUM(CASE WHEN direction = 'D' THEN amount_minor ELSE 0 END)
        <> SUM(CASE WHEN direction = 'C' THEN amount_minor ELSE 0 END)
  LOOP
    RAISE EXCEPTION 'Ledger journal % is unbalanced for currency % (D=%, C=%)', v_journal_id, unbalanced.currency, unbalanced.debits, unbalanced.credits;
  END LOOP;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS ledger_entries_balanced ON ledger_entries;
CREATE CONSTRAINT TRIGGER ledger_entries_balanced
AFTER INSERT OR UPDATE ON ledger_entries
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION app.assert_balanced_journal();

SELECT app.enable_tenant_rls('ledger_accounts');
SELECT app.enable_tenant_rls('ledger_entries');

REVOKE UPDATE, DELETE, TRUNCATE ON ledger_entries FROM stayhub_app;