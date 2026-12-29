const express = require('express');
const pool = require('../db');

const router = express.Router();

router.get('/stats', async (req, res, next) => {
  try {
    const result = await pool.query(
      `WITH today_reminders AS (
         SELECT r.id, l.status
         FROM reminders r
         JOIN medications m ON m.id = r.medication_id
         LEFT JOIN medication_logs l
           ON l.reminder_id = r.id
          AND l.user_id = $1
          AND l.taken_on = CURRENT_DATE
         WHERE m.user_id = $1
           AND r.is_active = TRUE
           AND r.start_date <= CURRENT_DATE
           AND (r.end_date IS NULL OR r.end_date >= CURRENT_DATE)
           AND (
             r.frequency = 'Setiap Hari'
             OR (r.frequency = 'Hari kerja' AND EXTRACT(ISODOW FROM CURRENT_DATE) BETWEEN 1 AND 5)
             OR (r.frequency = 'Satu kali' AND r.start_date = CURRENT_DATE)
           )
       )
       SELECT
         (SELECT COUNT(*)::int FROM medications WHERE user_id = $1) AS medication_count,
         COUNT(*)::int AS total_schedules,
         COUNT(*) FILTER (WHERE status = 'Diminum')::int AS taken,
         COUNT(*) FILTER (WHERE status = 'Terlewat')::int AS missed,
         COUNT(*) FILTER (WHERE status IS NULL)::int AS pending
       FROM today_reminders`,
      [req.user.id],
    );
    res.json({ data: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
