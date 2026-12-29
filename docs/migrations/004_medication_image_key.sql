-- Menambahkan referensi gambar pada data obat.
-- File fisik disimpan di Neon Object Storage, bukan di PostgreSQL.
ALTER TABLE medications
  ADD COLUMN IF NOT EXISTS image_key TEXT;

CREATE INDEX IF NOT EXISTS medications_image_key_idx
  ON medications(image_key)
  WHERE image_key IS NOT NULL;
