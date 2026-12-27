
const pool = require('../config/db');

// GET: Mengambil seluruh pengingat milik pengguna
const getAllReminders = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `SELECT
          r.id,
          r.medication_id,
          m.name AS medication_name,
          r.reminder_time,
          r.reminder_date,
          r.is_active,
          r.created_at
       FROM reminders r
       JOIN medications m ON r.medication_id = m.id
       WHERE m.user_id = $1
       ORDER BY r.reminder_time ASC`,
      [userId]
    );

    return res.status(200).json({
      message: 'Data pengingat berhasil diambil.',
      total: result.rows.length,
      reminders: result.rows,
    });
  } catch (error) {
    console.error('Get reminders error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// GET: Mengambil detail pengingat berdasarkan ID
const getReminderById = async (req, res) => {
  try {
    const userId = req.user.id;
    const reminderId = Number(req.params.id);

    if (!Number.isInteger(reminderId) || reminderId <= 0) {
      return res.status(400).json({
        message: 'ID pengingat tidak valid.',
      });
    }

    const result = await pool.query(
      `SELECT
          r.id,
          r.medication_id,
          m.name AS medication_name,
          r.reminder_time,
          r.reminder_date,
          r.is_active,
          r.created_at
       FROM reminders r
       JOIN medications m ON r.medication_id = m.id
       WHERE r.id = $1 AND m.user_id = $2`,
      [reminderId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Data pengingat tidak ditemukan.',
      });
    }

    return res.status(200).json({
      message: 'Detail pengingat berhasil diambil.',
      reminder: result.rows[0],
    });
  } catch (error) {
    console.error('Get reminder detail error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// POST: Membuat pengingat baru
const createReminder = async (req, res) => {
  try {
    const userId = req.user.id;
    const { medication_id, reminder_time, reminder_date, is_active } = req.body;

    const medicationId = Number(medication_id);

    if (!Number.isInteger(medicationId) || medicationId <= 0) {
      return res.status(400).json({
        message: 'ID obat tidak valid.',
      });
    }

    if (
      typeof reminder_time !== 'string' ||
      !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(reminder_time)
    ) {
      return res.status(400).json({
        message: 'Format waktu harus HH:mm atau HH:mm:ss.',
      });
    }

    if (
      reminder_date != null &&
      (typeof reminder_date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(reminder_date))
    ) {
      return res.status(400).json({
        message: 'Format tanggal harus YYYY-MM-DD.',
      });
    }

    if (is_active != null && typeof is_active !== 'boolean') {
      return res.status(400).json({
        message: 'Status pengingat harus berupa boolean.',
      });
    }

    // Obat harus dimiliki oleh pengguna yang sedang login
    const result = await pool.query(
      `INSERT INTO reminders
        (medication_id, reminder_time, reminder_date, is_active)
       SELECT id, $1, $2, $3
       FROM medications
       WHERE id = $4 AND user_id = $5
       RETURNING id, medication_id, reminder_time,
                 reminder_date, is_active, created_at`,
      [
        reminder_time,
        reminder_date || null,
        is_active ?? true,
        medicationId,
        userId,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Obat tidak ditemukan atau bukan milik pengguna.',
      });
    }

    return res.status(201).json({
      message: 'Pengingat berhasil ditambahkan.',
      reminder: result.rows[0],
    });
  } catch (error) {
    console.error('Create reminder error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// PUT: Memperbarui pengingat
const updateReminder = async (req, res) => {
  try {
    const userId = req.user.id;
    const reminderId = Number(req.params.id);
    const { reminder_time, reminder_date, is_active } = req.body;

    if (!Number.isInteger(reminderId) || reminderId <= 0) {
      return res.status(400).json({
        message: 'ID pengingat tidak valid.',
      });
    }

    if (
      typeof reminder_time !== 'string' ||
      !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(reminder_time)
    ) {
      return res.status(400).json({
        message: 'Format waktu harus HH:mm atau HH:mm:ss.',
      });
    }

    if (
      reminder_date != null &&
      (typeof reminder_date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(reminder_date))
    ) {
      return res.status(400).json({
        message: 'Format tanggal harus YYYY-MM-DD.',
      });
    }

    if (is_active != null && typeof is_active !== 'boolean') {
      return res.status(400).json({
        message: 'Status pengingat harus berupa boolean.',
      });
    }

    const result = await pool.query(
      `UPDATE reminders r
       SET reminder_time = $1,
           reminder_date = $2,
           is_active = $3
       FROM medications m
       WHERE r.medication_id = m.id
         AND r.id = $4
         AND m.user_id = $5
       RETURNING r.id, r.medication_id, r.reminder_time,
                 r.reminder_date, r.is_active, r.created_at`,
      [
        reminder_time,
        reminder_date || null,
        is_active ?? true,
        reminderId,
        userId,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Data pengingat tidak ditemukan.',
      });
    }

    return res.status(200).json({
      message: 'Pengingat berhasil diperbarui.',
      reminder: result.rows[0],
    });
  } catch (error) {
    console.error('Update reminder error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// DELETE: Menghapus pengingat
const deleteReminder = async (req, res) => {
  try {
    const userId = req.user.id;
    const reminderId = Number(req.params.id);

    if (!Number.isInteger(reminderId) || reminderId <= 0) {
      return res.status(400).json({
        message: 'ID pengingat tidak valid.',
      });
    }

    const result = await pool.query(
      `DELETE FROM reminders r
       USING medications m
       WHERE r.medication_id = m.id
         AND r.id = $1
         AND m.user_id = $2
       RETURNING r.id, r.medication_id`,
      [reminderId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Data pengingat tidak ditemukan.',
      });
    }

    return res.status(200).json({
      message: 'Pengingat berhasil dihapus.',
      reminder: result.rows[0],
    });
  } catch (error) {
    console.error('Delete reminder error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

module.exports = {
  getAllReminders,
  getReminderById,
  createReminder,
  updateReminder,
  deleteReminder,
};