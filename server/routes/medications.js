const express = require('express');
const pool = require('../db');
const crypto = require('node:crypto');
const { uploadImage, deleteImage, imageUrl, ALLOWED_TYPES } = require('../utils/storage');

const router = express.Router();
const CATEGORIES = ['Obat Bebas', 'Resep Dokter', 'Vitamin', 'Suplemen', 'Lainnya'];
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

function parsePagination(query) {
  const page = Number.parseInt(query.page, 10) || 1;
  const limit = Number.parseInt(query.limit, 10) || DEFAULT_LIMIT;
  return {
    page: Math.max(1, page),
    limit: Math.min(MAX_LIMIT, Math.max(1, limit)),
  };
}

router.get('/', async (req, res, next) => {
  try {
    const { page, limit } = parsePagination(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    if (category && !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Kategori obat tidak valid.' });
    }

    const filters = ['user_id = $1'];
    const values = [req.user.id];
    if (search) {
      values.push('%' + search + '%');
      filters.push('(name ILIKE     }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const totalPages = Math.ceil(total / limit);
    const currentPage = Math.min(page, Math.max(1, totalPages));
    const offset = (currentPage - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page: currentPage, limit, total, totalPages },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
 + values.length + ' OR description ILIKE 
    }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
 + values.length + ')');
    }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
 + values.length + ' OR description ILIKE     }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
 + values.length + ' OR description ILIKE 
    }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
 + values.length + ')');
    }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
 + values.length + ')');
    }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
 + values.length + ' OR description ILIKE 
    }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
 + values.length + ')');
    }
    if (category) {
      values.push(category);
      filters.push('category = $' + values.length);
    }
    const where = filters.join(' AND ');
    const count = await pool.query('SELECT COUNT(*)::int AS total FROM medications WHERE ' + where, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * limit;
    const pageValues = [...values, limit, offset];
    const result = await pool.query(
      'SELECT id, user_id, name, dosage, description, category, image_key, created_at FROM medications WHERE ' +
      where + ' ORDER BY created_at DESC, id DESC LIMIT $' + (values.length + 1) +
      ' OFFSET $' + (values.length + 2),
      pageValues,
    );
    res.json({
      data: result.rows.map(row => ({ ...row, image_url: imageUrl(row.image_key) })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
      return res.status(400).json({ message: 'Nama obat wajib diisi dan maksimal 150 karakter.' });
    }
    if (typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'INSERT INTO medications (user_id, name, dosage, description, category) VALUES ($1, $2, $3, $4, $5) RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [req.user.id, name.trim(), dosage.trim(), description.trim(), category],
    );
    res.status(201).json({ message: 'Obat berhasil ditambahkan.', data: result.rows[0] });
  } catch (error) { next(error); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { name, dosage = '', description = '', category = 'Lainnya' } = req.body;
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'ID obat tidak valid.' });
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150 ||
        typeof dosage !== 'string' || dosage.length > 100 || typeof description !== 'string' ||
        description.length > 2000 || !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Data obat atau kategori tidak valid.' });
    }
    const result = await pool.query(
      'UPDATE medications SET name = $1, dosage = $2, description = $3, category = $4 WHERE id = $5 AND user_id = $6 RETURNING id, user_id, name, dosage, description, category, image_key, created_at',
      [name.trim(), dosage.trim(), description.trim(), category, id, req.user.id],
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
