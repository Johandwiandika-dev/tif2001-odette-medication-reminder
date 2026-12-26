
const request = require('supertest');
const bcrypt = require('bcryptjs');

// Mock database sebelum aplikasi dimuat
jest.mock('../config/db', () => ({
  query: jest.fn(),
  on: jest.fn(),
}));

const pool = require('../config/db');
const app = require('../app');

describe('Pengujian API Autentikasi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Register berhasil dengan data valid', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          id: 10,
          username: 'Test User',
          email: 'jest@example.com',
          created_at: new Date(),
        }],
      });

    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Test User',
        email: 'jest@example.com',
        password: 'Password123!',
      });

    expect(response.statusCode).toBe(201);
    expect(response.body.message).toBe('Registrasi berhasil.');
    expect(response.body.user.email).toBe('jest@example.com');
  });

  test('Register gagal jika input kosong', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: '',
        email: '',
        password: '',
      });

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe(
      'Nama, email, dan password wajib diisi.'
    );
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('Register gagal jika password kurang dari 8 karakter', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Test User',
        email: 'jest@example.com',
        password: '12345',
      });

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe(
      'Password minimal 8 karakter.'
    );
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('Login berhasil dengan kredensial valid', async () => {
    const hashedPassword = await bcrypt.hash('Password123!', 12);

    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 10,
        username: 'Test User',
        email: 'jest@example.com',
        password: hashedPassword,
      }],
    });

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'jest@example.com',
        password: 'Password123!',
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.message).toBe('Login berhasil.');
    expect(response.body.token).toBeDefined();
    expect(response.body.user.email).toBe('jest@example.com');
  });

  test('Login gagal jika password salah', async () => {
    const hashedPassword = await bcrypt.hash('Password123!', 12);

    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 10,
        username: 'Test User',
        email: 'jest@example.com',
        password: hashedPassword,
      }],
    });

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'jest@example.com',
        password: 'PasswordSalah!',
      });

    expect(response.statusCode).toBe(401);
    expect(response.body.message).toBe(
      'Email atau password salah.'
    );
  });
});