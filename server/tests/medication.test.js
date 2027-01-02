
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

const medicationData = {
  id: 10,
  user_id: 1,
  name: 'Paracetamol',
  dosage: '500 mg',
  description: 'Obat pereda demam',
  created_at: new Date(),
};

describe('Pengujian API Medication', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('GET seluruh obat berhasil', async () => {
  // Query pertama: mengambil daftar obat
  pool.query.mockResolvedValueOnce({
    rows: [medicationData],
  });

  // Query kedua: menghitung total obat
  pool.query.mockResolvedValueOnce({
    rows: [{ total: '1' }],
  });

  const response = await request(app)
    .get('/api/v1/medications')
    .set('Authorization', `Bearer ${token}`);

  expect(response.statusCode).toBe(200);
  expect(response.body.pagination.total).toBe(1);
  expect(response.body.pagination.page).toBe(1);
  expect(response.body.pagination.limit).toBe(10);
  expect(response.body.medications[0].name).toBe('Paracetamol');
});

test('GET obat dengan pencarian dan pagination berhasil', async () => {
  pool.query.mockResolvedValueOnce({
    rows: [medicationData],
  });

  pool.query.mockResolvedValueOnce({
    rows: [{ total: '15' }],
  });

  const response = await request(app)
    .get('/api/v1/medications?search=para&page=2&limit=5')
    .set('Authorization', `Bearer ${token}`);

  expect(response.statusCode).toBe(200);
  expect(response.body.pagination.total).toBe(15);
  expect(response.body.pagination.page).toBe(2);
  expect(response.body.pagination.limit).toBe(5);
  expect(response.body.pagination.totalPages).toBe(3);
  expect(response.body.pagination.hasNextPage).toBe(true);
  expect(response.body.pagination.hasPreviousPage).toBe(true);

  expect(pool.query).toHaveBeenCalledTimes(2);
  expect(pool.query.mock.calls[0][1]).toEqual([1, '%para%', 5, 5]);
});

test('GET obat menolak parameter pagination tidak valid', async () => {
  const response = await request(app)
    .get('/api/v1/medications?page=0&limit=10')
    .set('Authorization', `Bearer ${token}`);

  expect(response.statusCode).toBe(400);
  expect(pool.query).not.toHaveBeenCalled();
});

  test('GET detail obat berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [medicationData],
    });

    const response = await request(app)
      .get('/api/v1/medications/10')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.medication.id).toBe(10);
    expect(response.body.medication.name).toBe('Paracetamol');
  });

  test('POST menambahkan obat berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [medicationData],
    });

    const response = await request(app)
      .post('/api/v1/medications')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Paracetamol',
        dosage: '500 mg',
        description: 'Obat pereda demam',
      });

    expect(response.statusCode).toBe(201);
    expect(response.body.message).toBe('Obat berhasil ditambahkan.');
    expect(response.body.medication.name).toBe('Paracetamol');
  });

  test('POST gagal jika nama obat kosong', async () => {
    const response = await request(app)
      .post('/api/v1/medications')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: '',
        dosage: '500 mg',
      });

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe('Nama obat wajib diisi.');
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('PUT memperbarui obat berhasil', async () => {
    const updatedMedication = {
      ...medicationData,
      dosage: '650 mg',
    };

    pool.query.mockResolvedValueOnce({
      rows: [updatedMedication],
    });

    const response = await request(app)
      .put('/api/v1/medications/10')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Paracetamol',
        dosage: '650 mg',
        description: 'Obat pereda demam',
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.medication.dosage).toBe('650 mg');
  });

  test('DELETE menghapus obat berhasil', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 10,
        name: 'Paracetamol',
      }],
    });

    const response = await request(app)
      .delete('/api/v1/medications/10')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.message).toBe('Obat berhasil dihapus.');
  });

  test('GET obat yang tidak dimiliki pengguna mengembalikan 404', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [],
    });

    const response = await request(app)
      .get('/api/v1/medications/99')
      .set('Authorization', `Bearer ${token}`);

    expect(response.statusCode).toBe(404);
    expect(response.body.message).toBe('Data obat tidak ditemukan.');
  });

  test('Permintaan tanpa JWT ditolak', async () => {
    const response = await request(app)
      .get('/api/v1/medications');

    expect(response.statusCode).toBe(401);
    expect(response.body.message).toBe(
      'Token autentikasi tidak ditemukan.'
    );

    expect(pool.query).not.toHaveBeenCalled();
  });
});