
const express = require('express');
const router = express.Router();

const {
  getAllReminders,
  getReminderById,
  createReminder,
  updateReminder,
  deleteReminder,
} = require('../controllers/reminderController');

const {
  authenticateToken,
} = require('../middleware/authMiddleware');

// Semua endpoint reminder wajib menggunakan JWT
router.use(authenticateToken);

// GET: Mengambil seluruh pengingat
router.get('/', getAllReminders);

// GET: Mengambil detail pengingat
router.get('/:id', getReminderById);

// POST: Menambahkan pengingat
router.post('/', createReminder);

// PUT: Memperbarui pengingat
router.put('/:id', updateReminder);

// DELETE: Menghapus pengingat
router.delete('/:id', deleteReminder);

module.exports = router;