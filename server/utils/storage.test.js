const test = require('node:test');
const assert = require('node:assert/strict');
const { detectImageType, MAX_BYTES, SIGNED_URL_TTL_SECONDS } = require('./storage');

test('mendeteksi signature JPEG', () => {
  assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0x00])), 'image/jpeg');
});

test('mendeteksi signature PNG', () => {
  assert.equal(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
});

test('mendeteksi signature WebP', () => {
  const bytes = Buffer.alloc(12);
  bytes.write('RIFF', 0, 'ascii');
  bytes.write('WEBP', 8, 'ascii');
  assert.equal(detectImageType(bytes), 'image/webp');
});

test('menolak data yang bukan gambar', () => {
  assert.equal(detectImageType(Buffer.from('not an image')), null);
});

test('batas ukuran upload dan masa berlaku URL ditetapkan', () => {
  assert.equal(MAX_BYTES, 2 * 1024 * 1024);
  assert.equal(SIGNED_URL_TTL_SECONDS, 3600);
});
