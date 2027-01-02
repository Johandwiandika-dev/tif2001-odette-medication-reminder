
const app = require('./app');
const pool = require('./config/db');

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});

// Menutup server dan koneksi database secara tertib
let isShuttingDown = false;

const shutdown = (signal) => {
  if (isShuttingDown) return;

  isShuttingDown = true;
  console.log(`${signal} diterima. Menutup server...`);

  server.close(async () => {
    try {
      await pool.end();
      console.log('Koneksi database berhasil ditutup.');
      process.exit(0);
    } catch (error) {
      console.error('Gagal menutup koneksi database:', error);
      process.exit(1);
    }
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));