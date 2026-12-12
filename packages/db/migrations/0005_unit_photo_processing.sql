-- 0005_unit_photo_processing.sql
-- P1-02: photo processing metadata.

ALTER TABLE unit_photos
  ADD COLUMN storage_key text,
  ADD COLUMN status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','ready','failed')),
  ADD COLUMN content_type text,
  ADD COLUMN width int,
  ADD COLUMN height int;

CREATE INDEX unit_photos_status_idx ON unit_photos (tenant_id, status);