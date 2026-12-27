require('dotenv').config();

const express = require('express');
const pool = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const medicationRoutes = require('./routes/medicationRoutes');
const reminderRoutes = require('./routes/reminderRoutes');

const app = express();

app.use(express.json());

// Route autentikasi
app.use('/api/v1/auth', authRoutes);

// Route medication
app.use('/api/v1/medications', medicationRoutes);

// Route reminder
app.use('/api/v1/reminders', reminderRoutes);

// Pengujian koneksi database
app.get('/test-db', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');

    res.status(200).json({
      message: 'Koneksi database Neon berhasil!',
      currentTime: result.rows[0].now,
    });
  } catch (error) {
    console.error('Database error:', error);

    res.status(500).json({
      error: 'Gagal terhubung ke database PostgreSQL',
    });
  }
});

// Endpoint utama
app.get('/', (req, res) => {
  res.send('Server Express.js & Neon PostgreSQL berjalan dengan baik!');
});

module.exports = app;