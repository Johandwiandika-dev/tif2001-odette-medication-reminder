const pool = require('../config/db');
const bcrypt = require('bcryptjs');

// Register pengguna baru
const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Validasi input
    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: 'Nama, email, dan password wajib diisi.',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password minimal 8 karakter.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Periksa email yang sudah terdaftar
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [normalizedEmail]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        message: 'Email sudah terdaftar.',
      });
    }

    // Hash password menggunakan bcrypt
    const passwordHash = await bcrypt.hash(password, 12);

    // Simpan pengguna ke database
    const result = await pool.query(
      `INSERT INTO users (username, email, password)
       VALUES ($1, $2, $3)
       RETURNING id, username, email, created_at`,
      [name.trim(), normalizedEmail, passwordHash]
    );

    return res.status(201).json({
      message: 'Registrasi berhasil.',
      user: result.rows[0],
    });

  } catch (error) {
    console.error('Register error:', error);

    if (error.code === '23505') {
      return res.status(409).json({
        message: 'Email sudah terdaftar.',
      });
    }

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

// Login pengguna
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validasi input
    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: 'Email dan password wajib diisi.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Cari pengguna berdasarkan email
    const result = await pool.query(
      `SELECT id, username, email, password
       FROM users
       WHERE email = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: 'Email atau password salah.',
      });
    }

    const user = result.rows[0];

    // Bandingkan password dengan hash bcrypt
    const isPasswordValid = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        message: 'Email atau password salah.',
      });
    }

    // Periksa konfigurasi JWT
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET belum dikonfigurasi.');
    }

    // Buat JWT
    const token = require('jsonwebtoken').sign(
      {
        id: user.id,
        username: user.username,
        email: user.email,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: '1d',
      }
    );

    return res.status(200).json({
      message: 'Login berhasil.',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
      },
    });

  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      message: 'Terjadi kesalahan pada server.',
    });
  }
};

module.exports = { register, login };