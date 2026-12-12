-- 0014_channels_scaffold.sql
-- P4 scaffold: iCal feeds, imported events, conflicts.

CREATE TABLE channel_feeds (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('import','export')),
  url text,
  token text,
  active boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE imported_events (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  feed_id uuid NOT NULL REFERENCES channel_feeds(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  external_uid text NOT NULL,
  stay daterange NOT NULL,
  summary text,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (feed_id, external_uid)
);

CREATE TABLE channel_conflicts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  imported_event_id uuid REFERENCES imported_events(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open',
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

SELECT app.enable_tenant_rls('channel_feeds');
SELECT app.enable_tenant_rls('imported_events');
SELECT app.enable_tenant_rls('channel_conflicts');