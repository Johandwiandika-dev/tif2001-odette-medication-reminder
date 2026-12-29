const crypto = require('node:crypto');

const BUCKET = process.env.NEON_STORAGE_BUCKET || 'medication-images';
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SIGNED_URL_TTL_SECONDS = 3600;

function config() {
  const { AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION } = process.env;
  if (!AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY || !AWS_ENDPOINT_URL_S3 || !AWS_REGION) {
    throw new Error('Konfigurasi Neon Object Storage belum lengkap.');
  }
  return { accessKey: AWS_ACCESS_KEY_ID, secretKey: AWS_SECRET_ACCESS_KEY, endpoint: AWS_ENDPOINT_URL_S3, region: AWS_REGION };
}

function hash(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hmac(key, value, encoding) {
  return crypto.createHmac('sha256', key).update(value).digest(encoding);
}

function encode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
}

function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function signedUrl(method, key) {
  const cfg = config();
  const endpoint = new URL(cfg.endpoint);
  const path = '/' + [BUCKET, ...key.split('/')].map(encode).join('/');
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\\.\\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const scope = date + '/' + cfg.region + '/s3/aws4_request';
  const params = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': cfg.accessKey + '/' + scope,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(SIGNED_URL_TTL_SECONDS),
    'X-Amz-SignedHeaders': 'host'
  };
  const canonicalQuery = Object.keys(params).sort().map(k => encode(k) + '=' + encode(params[k])).join('&');
  const canonicalHeaders = 'host:' + endpoint.host + '\\n';
  const canonicalRequest = [method, path, canonicalQuery, canonicalHeaders, 'host', 'UNSIGNED-PAYLOAD'].join('\\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, hash(canonicalRequest)].join('\\n');
  const kDate = hmac('AWS4' + cfg.secretKey, date);
  const kRegion = hmac(kDate, cfg.region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  params['X-Amz-Signature'] = hmac(kSigning, stringToSign, 'hex');
  const finalQuery = Object.keys(params).sort().map(k => encode(k) + '=' + encode(params[k])).join('&');
  return endpoint.origin + path + '?' + finalQuery;
}

async function uploadImage(key, buffer, contentType) {
  if (!ALLOWED_TYPES.has(contentType)) throw new Error('Format gambar harus JPG, PNG, atau WebP.');
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_BYTES) {
    throw new Error('Ukuran gambar maksimal 2 MB.');
  }
  if (detectImageType(buffer) !== contentType) {
    throw new Error('Isi file tidak sesuai dengan format gambar yang dipilih.');
  }
  const response = await fetch(signedUrl('PUT', key), {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: buffer
  });
  if (!response.ok) throw new Error('Upload ke Neon Object Storage gagal (HTTP ' + response.status + ').');
}

async function deleteImage(key) {
  if (!key) return;
  const response = await fetch(signedUrl('DELETE', key), { method: 'DELETE' });
  if (!response.ok && response.status !== 404) throw new Error('Gagal menghapus gambar lama dari penyimpanan cloud.');
}

function imageUrl(key) {
  return key ? signedUrl('GET', key) : null;
}

module.exports = { ALLOWED_TYPES, MAX_BYTES, SIGNED_URL_TTL_SECONDS, detectImageType, uploadImage, deleteImage, imageUrl };
