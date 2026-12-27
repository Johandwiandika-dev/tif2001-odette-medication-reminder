
const pool = require('../config/db');

// GET: Mengambil seluruh obat milik pengguna
const getAllMedications = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `SELECT id, user_id, name, dosage, description, created_at
       FROM medications
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );

    return res.status(200).json({
      message: 'Data obat berhasil diambil.',
      total: result.rows.length,
      medications: result.rows,
    });
  } catch (error) {
    console.error('Get medications error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// GET: Mengambil detail satu obat
const getMedicationById = async (req, res) => {
  try {
    const userId = req.user.id;
    const medicationId = Number(req.params.id);

    if (!Number.isInteger(medicationId) || medicationId <= 0) {
      return res.status(400).json({
        message: 'ID obat tidak valid.',
      });
    }

    const result = await pool.query(
      `SELECT id, user_id, name, dosage, description, created_at
       FROM medications
       WHERE id = $1 AND user_id = $2`,
      [medicationId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Data obat tidak ditemukan.',
      });
    }

    return res.status(200).json({
      message: 'Detail obat berhasil diambil.',
      medication: result.rows[0],
    });
  } catch (error) {
    console.error('Get medication detail error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// POST: Menambahkan obat baru
const createMedication = async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, dosage, description } = req.body;

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        message: 'Nama obat wajib diisi.',
      });
    }

    if (name.trim().length > 150) {
      return res.status(400).json({
        message: 'Nama obat maksimal 150 karakter.',
      });
    }

    if (dosage != null && typeof dosage !== 'string') {
      return res.status(400).json({
        message: 'Dosis obat harus berupa teks.',
      });
    }

    if (description != null && typeof description !== 'string') {
      return res.status(400).json({
        message: 'Deskripsi obat harus berupa teks.',
      });
    }

    if (dosage && dosage.length > 100) {
      return res.status(400).json({
        message: 'Dosis obat maksimal 100 karakter.',
      });
    }

    const result = await pool.query(
      `INSERT INTO medications
        (user_id, name, dosage, description)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, name, dosage, description, created_at`,
      [
        userId,
        name.trim(),
        dosage?.trim() || null,
        description?.trim() || null,
      ]
    );

    return res.status(201).json({
      message: 'Obat berhasil ditambahkan.',
      medication: result.rows[0],
    });
  } catch (error) {
    console.error('Create medication error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// PUT: Memperbarui data obat
const updateMedication = async (req, res) => {
  try {
    const userId = req.user.id;
    const medicationId = Number(req.params.id);
    const { name, dosage, description } = req.body;

    if (!Number.isInteger(medicationId) || medicationId <= 0) {
      return res.status(400).json({
        message: 'ID obat tidak valid.',
      });
    }

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        message: 'Nama obat wajib diisi.',
      });
    }

    if (name.trim().length > 150) {
      return res.status(400).json({
        message: 'Nama obat maksimal 150 karakter.',
      });
    }

    if (dosage != null && typeof dosage !== 'string') {
      return res.status(400).json({
        message: 'Dosis obat harus berupa teks.',
      });
    }

    if (description != null && typeof description !== 'string') {
      return res.status(400).json({
        message: 'Deskripsi obat harus berupa teks.',
      });
    }

    if (dosage && dosage.length > 100) {
      return res.status(400).json({
        message: 'Dosis obat maksimal 100 karakter.',
      });
    }

    const result = await pool.query(
      `UPDATE medications
       SET name = $1,
           dosage = $2,
           description = $3
       WHERE id = $4 AND user_id = $5
       RETURNING id, user_id, name, dosage, description, created_at`,
      [
        name.trim(),
        dosage?.trim() || null,
        description?.trim() || null,
        medicationId,
        userId,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Data obat tidak ditemukan.',
      });
    }

    return res.status(200).json({
      message: 'Data obat berhasil diperbarui.',
      medication: result.rows[0],
    });
  } catch (error) {
    console.error('Update medication error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// DELETE: Menghapus obat
const deleteMedication = async (req, res) => {
  try {
    const userId = req.user.id;
    const medicationId = Number(req.params.id);

    if (!Number.isInteger(medicationId) || medicationId <= 0) {
      return res.status(400).json({
        message: 'ID obat tidak valid.',
      });
    }

    const result = await pool.query(
      `DELETE FROM medications
       WHERE id = $1 AND user_id = $2
       RETURNING id, name`,
      [medicationId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Data obat tidak ditemukan.',
      });
    }

    return res.status(200).json({
      message: 'Obat berhasil dihapus.',
      medication: result.rows[0],
    });
  } catch (error) {
    console.error('Delete medication error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

module.exports = {
  getAllMedications,
  getMedicationById,
  createMedication,
  updateMedication,
  deleteMedication,
};