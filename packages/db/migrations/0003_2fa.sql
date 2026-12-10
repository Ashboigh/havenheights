-- 0003_2fa.sql
-- Staff 2FA (P0-31): TOTP enrolment state, session 2FA verification, recovery codes.
--
-- `users.totp_secret_enc` already exists (0001). This migration adds confirmation
-- state and recovery codes. Secrets are encrypted by the application (AES-256-GCM);
-- recovery codes are stored as SHA-256 hashes.
--
-- Forward-only. Run after 0002_rls.sql.

ALTER TABLE users
  ADD COLUMN totp_confirmed_at timestamptz;

ALTER TABLE sessions
  ADD COLUMN two_factor_verified_at timestamptz;

CREATE TABLE user_recovery_codes (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX user_recovery_codes_user_idx ON user_recovery_codes (tenant_id, user_id);
CREATE INDEX user_recovery_codes_unused_idx
  ON user_recovery_codes (user_id)
  WHERE used_at IS NULL;

-- RLS (same pattern as 0002). The helper is created by 0002_rls.sql.
SELECT app.enable_tenant_rls('user_recovery_codes');

GRANT SELECT, INSERT, UPDATE ON user_recovery_codes TO stayhub_app;

COMMENT ON COLUMN users.totp_confirmed_at IS
  'Set when a staff member confirms a TOTP code; null means 2FA is not enrolled.';
COMMENT ON COLUMN sessions.two_factor_verified_at IS
  'Set when the session has satisfied 2FA (or 2FA was not required at login).';
COMMENT ON TABLE user_recovery_codes IS
  'Single-use recovery codes for staff 2FA. Only hashes are stored.';
