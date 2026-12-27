
const request = require('supertest');
const jwt = require('jsonwebtoken');

// Mock database
jest.mock('../config/db', () => ({
  query: jest.fn(),
  on: jest.fn(),
}));

const pool = require('../config/db');
const app = require('../app');

// JWT untuk pengguna pengujian
const token = jwt.sign(
  { id: 1, username: 'Test User' },
  process.env.JWT_SECRET,
  { expiresIn: '1h' }
);

// Data pengingat untuk pengujian
const reminderData = {
  id: 10,
  medication_id: 2,
  medication_name: 'Vitamin C',
  reminder_time: '08:00:00',
  reminder_date: '2026-12-27',
  is_active: true,
  created_at: new Date(),
};

describe('Pengujian API Reminder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('GET seluruh pengingat berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [reminderData],
    });

    const response = await request(app)
      .get('/api/v1/reminders')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.total).toBe(1);
    expect(response.body.reminders[0].medication_name)
      .toBe('Vitamin C');
  });

  test('GET detail pengingat berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [reminderData],
    });

    const response = await request(app)
      .get('/api/v1/reminders/10')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.reminder.id).toBe(10);
    expect(response.body.reminder.medication_name)
      .toBe('Vitamin C');
  });

  test('POST membuat pengingat berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        ...reminderData,
        medication_name: undefined,
      }],
    });

    const response = await request(app)
      .post('/api/v1/reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        medication_id: 2,
        reminder_time: '08:00',
        reminder_date: '2026-12-27',
        is_active: true,
      });

    expect(response.statusCode).toBe(201);
    expect(response.body.message)
      .toBe('Pengingat berhasil ditambahkan.');
    expect(response.body.reminder.medication_id).toBe(2);
  });

  test('POST gagal jika ID obat tidak valid', async () => {
    const response = await request(app)
      .post('/api/v1/reminders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        medication_id: 'abc',
        reminder_time: '08:00',
      });

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe('ID obat tidak valid.');
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('PUT memperbarui pengingat berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        ...reminderData,
        reminder_time: '09:30:00',
      }],
    });

    const response = await request(app)
      .put('/api/v1/reminders/10')
      .set('Authorization', `Bearer ${token}`)
      .send({
        reminder_time: '09:30',
        reminder_date: '2026-12-27',
        is_active: true,
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.message)
      .toBe('Pengingat berhasil diperbarui.');
    expect(response.body.reminder.reminder_time)
      .toBe('09:30:00');
  });

  test('DELETE menghapus pengingat berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 10,
        medication_id: 2,
      }],
    });

    const response = await request(app)
      .delete('/api/v1/reminders/10')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.message)
      .toBe('Pengingat berhasil dihapus.');
  });

  test('GET pengingat yang tidak ditemukan mengembalikan 404', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [],
    });

    const response = await request(app)
      .get('/api/v1/reminders/99')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(404);
    expect(response.body.message)
      .toBe('Data pengingat tidak ditemukan.');
  });

  test('GET tanpa JWT ditolak', async () => {
    const response = await request(app)
      .get('/api/v1/reminders');

    expect(response.statusCode).toBe(401);
    expect(response.body.message)
      .toBe('Token autentikasi tidak ditemukan.');

    expect(pool.query).not.toHaveBeenCalled();
  });
});