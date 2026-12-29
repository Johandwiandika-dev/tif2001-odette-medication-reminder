-- Tambahkan kategori obat untuk pencarian dan filter daftar obat.
-- Aman dijalankan berulang kali pada database pengembangan.
ALTER TABLE medications
  ADD COLUMN IF NOT EXISTS category VARCHAR(60) NOT NULL DEFAULT 'Lainnya';

CREATE INDEX IF NOT EXISTS medications_user_category_idx
  ON medications(user_id, category);
