const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePagination } = require('./pagination');

test('pagination memakai nilai default', () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: 10 });
});

test('pagination menerima nomor halaman dan batas valid', () => {
  assert.deepEqual(parsePagination({ page: '3', limit: '25' }), { page: 3, limit: 25 });
});

test('pagination membatasi limit maksimum hingga 100', () => {
  assert.deepEqual(parsePagination({ page: '2', limit: '500' }), { page: 2, limit: 100 });
});

test('pagination menolak nilai nol dan negatif', () => {
  assert.deepEqual(parsePagination({ page: '-2', limit: '0' }), { page: 1, limit: 10 });
});
