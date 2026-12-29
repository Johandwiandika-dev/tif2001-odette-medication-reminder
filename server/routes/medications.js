const express = require('express');
const pool = require('../db');
const crypto = require('node:crypto');
const { uploadImage, deleteImage, imageUrl, ALLOWED_TYPES } = require('../utils/storage');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, image_key, created_at FROM medications WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user.id],
    );
    res.json({ data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })) });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string') {
      return res.status(400).json({ message: 'Data dosis atau deskripsi tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description) VALUES ($1, $2, $3, $4) RETURNING id, user_id, name, dosage, description, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim()],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string') {
      return res.status(400).json({ message: 'Data obat tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3 WHERE id = $4 AND user_id = $5 RETURNING id, user_id, name, dosage, description, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), id, req.user.id],
    );
    if (!result.rowCount) return res.status(404).json({ message: 'Obat tidak ditemukan.' });
    res.json({ message: 'Data obat berhasil diperbarui.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.post('/:id/image', express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '2mb' }), async (req, res, next) => {
  let newKey;
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.has(contentType)) return res.status(415).json({ message: 'Format gambar harus JPG, PNG, atau WebP.' });
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ message: 'Pilih file gambar terlebih dahulu.' });
    if (req.body.length > 2 * 1024 * 1024) return res.status(413).json({ message: 'Ukuran gambar maksimal 2 MB.' });

    const current = await pool.query('SELECT image_key FROM medications WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    if (!current.rowCount) return res.status(404).json({ message: 'Obat tidak ditemukan.' });

    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[contentType];
    newKey = 'medications/' + req.user.id + '/' + id + '/' + crypto.randomUUID() + '.' + extension;
    await uploadImage(newKey, req.body, contentType);

    const updated = await pool.query(
      'UPDATE medications SET image_key = $1 WHERE id = $2 AND user_id = $3 RETURNING id, image_key',
      [newKey, id, req.user.id]
    );
    if (current.rows[0].image_key) {
      deleteImage(current.rows[0].image_key).catch(error => console.error('Gagal membersihkan gambar lama:', error.message));
    }
    return res.json({ message: 'Foto obat berhasil diunggah.', data: { ...updated.rows[0], image_url: imageUrl(newKey) } });
  } catch (error) {
    if (newKey) deleteImage(newKey).catch(() => {});
    if (/Konfigurasi Neon Object Storage/.test(error.message)) return res.status(503).json({ message: 'Penyimpanan gambar belum dikonfigurasi pada server.' });
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    const result = await pool.query('DELETE FROM medications WHERE id = $1 AND user_id = $2 RETURNING id, image_key', [id, req.user.id]);
    if (!result.rowCount) return res.status(404).json({ message: 'Obat tidak ditemukan.' });
    if (result.rows[0].image_key) deleteImage(result.rows[0].image_key).catch(error => console.error('Gagal menghapus gambar obat:', error.message));
    res.json({ message: 'Obat berhasil dihapus.' });
  } catch (error) { next(error); }
});

module.exports = router;
