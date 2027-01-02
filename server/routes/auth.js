
const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { createToken } = require('../utils/token');

const router = express.Router();

function validEmail(value) {
  return typeof value === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

// POST: Register
router.post('/register', async (req, res, next) => {
  try {
    const body = req.body || {};
    const username = typeof body.name === 'string'
      ? body.name.trim()
      : typeof body.username === 'string'
        ? body.username.trim()
        : '';

    const email = typeof body.email === 'string'
      ? body.email.trim().toLowerCase()
      : '';

    const password = body.password;

    if (!username || username.length > 100) {
      return res.status(400).json({
        message: 'Nama wajib diisi dan maksimal 100 karakter.',
      });
    }

    if (!validEmail(email) || email.length > 150) {
      return res.status(400).json({
        message: 'Alamat email tidak valid.',
      });
    }

    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return res.status(400).json({
        message: 'Kata sandi harus terdiri dari minimal 8 karakter dan maksimal 72 byte.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (username, email, password)
       VALUES ($1, $2, $3)
       RETURNING id, username AS name, email, created_at`,
      [username, email, passwordHash],
    );

    const user = result.rows[0];
    const token = createToken({
      sub: user.id,
      email: user.email,
    });

    return res.status(201).json({
      message: 'Pendaftaran berhasil.',
      user,
      token,
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        message: 'Email sudah terdaftar.',
      });
    }

    return next(error);
  }
});

// POST: Login
router.post('/login', async (req, res, next) => {
  try {
    const body = req.body || {};

    const email = typeof body.email === 'string'
      ? body.email.trim().toLowerCase()
      : '';

    const password = body.password;

    if (!validEmail(email) || typeof password !== 'string' || !password) {
      return res.status(400).json({
        message: 'Email dan kata sandi wajib diisi dengan benar.',
      });
    }

    const result = await pool.query(
      `SELECT id, username AS name, email, password, created_at
       FROM users
       WHERE lower(email) = $1
       LIMIT 1`,
      [email],
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        message: 'Email atau kata sandi salah.',
      });
    }

    const token = createToken({
      sub: user.id,
      email: user.email,
    });

    delete user.password;

    return res.json({
      message: 'Berhasil masuk.',
      user,
      token,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;