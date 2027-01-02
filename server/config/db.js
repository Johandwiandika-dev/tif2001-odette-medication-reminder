
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  // Maksimal koneksi database secara bersamaan
  max: 5,

  // Koneksi idle ditutup setelah 30 detik
  idleTimeoutMillis: 30000,

  // Maksimal menunggu koneksi selama 10 detik
  connectionTimeoutMillis: 10000,
});

// Menangani error pada koneksi idle
pool.on('error', (err) => {
  console.error('Unexpected database error:', err);
});

module.exports = pool;