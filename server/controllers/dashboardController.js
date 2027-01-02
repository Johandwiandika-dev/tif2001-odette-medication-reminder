
const pool = require('../config/db');

// GET: Mengambil statistik dashboard pengguna
const getDashboardStats = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `
      WITH user_reminders AS (
        SELECT r.id, r.is_active
        FROM reminders r
        JOIN medications m ON m.id = r.medication_id
        WHERE m.user_id = $1
      )
      SELECT
        (
          SELECT COUNT(*)::int
          FROM medications
          WHERE user_id = $1
        ) AS total_medications,

        (
          SELECT COUNT(*)::int
          FROM user_reminders
        ) AS total_reminders,

        (
          SELECT COALESCE(
            SUM(CASE WHEN is_active = TRUE THEN 1 ELSE 0 END),
            0
          )::int
          FROM user_reminders
        ) AS active_reminders,

        (
          SELECT COALESCE(
            SUM(CASE WHEN is_active = FALSE THEN 1 ELSE 0 END),
            0
          )::int
          FROM user_reminders
        ) AS inactive_reminders
      `,
      [userId]
    );

    res.status(200).json({
      message: 'Statistik dashboard berhasil diambil.',
      stats: result.rows[0],
    });

  } catch (error) {
    console.error('Dashboard statistics error:', error);

    res.status(500).json({
      message: 'Gagal mengambil statistik dashboard.',
    });
  }
};

module.exports = { getDashboardStats };