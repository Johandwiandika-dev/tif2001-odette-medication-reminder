
const request = require('supertest');
const jwt = require('jsonwebtoken');

// Mock database
jest.mock('../config/db', () => ({
  query: jest.fn(),
  on: jest.fn(),
}));

const pool = require('../config/db');
const app = require('../app');

// Membuat JWT untuk pengguna pengujian
const token = jwt.sign(
  { id: 1, username: 'Test User' },
  process.env.JWT_SECRET,
  { expiresIn: '1h' }
);

describe('Pengujian API Dashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('GET statistik dashboard berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        total_medications: 5,
        total_reminders: 8,
        active_reminders: 6,
        inactive_reminders: 2,
      }],
    });

    const response = await request(app)
      .get('/api/v1/dashboard/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);

    expect(response.body.message).toBe(
      'Statistik dashboard berhasil diambil.'
    );

    expect(response.body.stats).toEqual({
      total_medications: 5,
      total_reminders: 8,
      active_reminders: 6,
      inactive_reminders: 2,
    });

    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(pool.query.mock.calls[0][1]).toEqual([1]);
  });

  test('GET statistik dashboard ketika belum ada data', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        total_medications: 0,
        total_reminders: 0,
        active_reminders: 0,
        inactive_reminders: 0,
      }],
    });

    const response = await request(app)
      .get('/api/v1/dashboard/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);

    expect(response.body.stats).toEqual({
      total_medications: 0,
      total_reminders: 0,
      active_reminders: 0,
      inactive_reminders: 0,
    });
  });

  test('Permintaan statistik dashboard tanpa JWT ditolak', async () => {
    const response = await request(app)
      .get('/api/v1/dashboard/stats');

    expect(response.statusCode).toBe(401);

    expect(response.body.message).toBe(
      'Token autentikasi tidak ditemukan.'
    );

    expect(pool.query).not.toHaveBeenCalled();
  });
});