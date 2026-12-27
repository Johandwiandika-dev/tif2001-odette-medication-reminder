
const request = require('supertest');
const app = require('../app');

describe('Pengujian dasar aplikasi Express', () => {
  test('GET / harus mengembalikan status 200', async () => {
    const response = await request(app).get('/');

    expect(response.statusCode).toBe(200);
    expect(response.text).toBe(
      'Server Express.js & Neon PostgreSQL berjalan dengan baik!'
    );
  });
});