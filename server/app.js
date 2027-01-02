require('dotenv').config();

const express = require('express');
const pool = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const medicationRoutes = require('./routes/medicationRoutes');
const reminderRoutes = require('./routes/reminderRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const cors = require('cors');

const app = express();

app.use(express.json());

const allowedOrigins = [
  'http://localhost:5173',
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Origin tidak diizinkan oleh CORS.'));
  },
}));

// Route autentikasi
app.use('/api/v1/auth', authRoutes);

// Route medication
app.use('/api/v1/medications', medicationRoutes);

// Route reminder
app.use('/api/v1/reminders', reminderRoutes);

app.use('/api/v1/dashboard', dashboardRoutes);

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