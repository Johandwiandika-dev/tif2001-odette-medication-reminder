const express = require('express');
const router = express.Router();

const {
  register,
  login
} = require('../controllers/authController');

const {
  authenticateToken
} = require('../middleware/authMiddleware');

// Register
router.post('/register', register);

// Login
router.post('/login', login);

// Endpoint untuk menguji JWT
router.get('/verify', authenticateToken, (req, res) => {
  res.status(200).json({
    message: 'Token valid. Autentikasi berhasil.',
    user: req.user,
  });
});

module.exports = router;