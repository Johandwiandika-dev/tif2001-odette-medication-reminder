-- Migration: Add image_key to medications
-- Purpose: Store the object storage key for medication images.

ALTER TABLE medications
ADD COLUMN IF NOT EXISTS image_key TEXT;
