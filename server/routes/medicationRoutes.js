
const express = require('express');
const router = express.Router();

const {
  getAllMedications,
  getMedicationById,
  createMedication,
  updateMedication,
  deleteMedication,
} = require('../controllers/medicationController');

const {
  authenticateToken,
} = require('../middleware/authMiddleware');

// Semua endpoint medication wajib menggunakan JWT
router.use(authenticateToken);

// GET: Mengambil semua obat
router.get('/', getAllMedications);

// GET: Mengambil detail obat berdasarkan ID
router.get('/:id', getMedicationById);

// POST: Menambahkan obat
router.post('/', createMedication);

// PUT: Memperbarui obat
router.put('/:id', updateMedication);

// DELETE: Menghapus obat
router.delete('/:id', deleteMedication);

module.exports = router;