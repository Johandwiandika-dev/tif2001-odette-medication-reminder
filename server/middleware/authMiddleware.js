const jwt = require('jsonwebtoken');

// Middleware untuk memverifikasi JWT
const authenticateToken = (req, res, next) => {
  try {
    // Ambil token dari header Authorization
    const authHeader = req.headers.authorization;

    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return res.status(401).json({
        message: 'Token autentikasi tidak ditemukan.',
      });
    }

    // Verifikasi token
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    // Simpan informasi pengguna ke request
    req.user = decoded;

    // Lanjutkan ke endpoint berikutnya
    next();

  } catch (error) {
    return res.status(403).json({
      message: 'Token tidak valid atau sudah kedaluwarsa.',
    });
  }
};

module.exports = { authenticateToken };