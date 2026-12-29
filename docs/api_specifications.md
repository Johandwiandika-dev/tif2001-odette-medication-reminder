# Spesifikasi API Odette

Alamat dasar lokal: `http://localhost:5000/api/v1`.

Semua endpoint privat memerlukan header `Authorization: Bearer <token>`.
Tanggal menggunakan format `YYYY-MM-DD`, waktu menggunakan `HH:mm`, dan payload menggunakan JSON kecuali endpoint upload gambar.

## Pemeriksaan layanan

| Metode | Alamat | Akses | Keterangan |
|---|---|---|---|
| GET | `/health` | Publik | Memeriksa API dan koneksi PostgreSQL. |

## Autentikasi

### POST `/auth/register`

Isi: `{ "name": "Nama", "email": "nama@email.com", "password": "minimal-8-karakter" }`.

Mengembalikan data pengguna tanpa hash kata sandi dan token akses.

### POST `/auth/login`

Isi: `{ "email": "nama@email.com", "password": "kata-sandi" }`.

Mengembalikan data pengguna dan token akses apabila kredensial benar. Token berlaku selama 24 jam. Kata sandi disimpan sebagai hash scrypt dengan salt acak.

## Obat

Semua alamat berikut memerlukan autentikasi.

### GET `/medications`

Mengambil daftar obat milik pengguna. Parameter query:
- `page`: nomor halaman, default 1.
- `limit`: jumlah data per halaman, default 10 dan maksimum 100.
- `search`: pencarian pada nama atau deskripsi obat.
- `category`: filter kategori `Obat Bebas`, `Resep Dokter`, `Vitamin`, `Suplemen`, atau `Lainnya`.

Respons memuat `data` dan `pagination` yang berisi `page`, `limit`, `total`, serta `totalPages`.

Contoh: `GET /medications?page=2&limit=10&search=vitamin&category=Vitamin`.

### POST `/medications`

Isi: `{ "name": "Vitamin C", "dosage": "1 tablet", "description": "Catatan", "category": "Vitamin" }`.

Kategori yang didukung: `Obat Bebas`, `Resep Dokter`, `Vitamin`, `Suplemen`, dan `Lainnya`.

### PUT `/medications/:id`

Mengubah nama, dosis, deskripsi, dan kategori obat milik pengguna.

### DELETE `/medications/:id`

Menghapus obat milik pengguna. Pengingat dan riwayat terkait mengikuti aturan penghapusan berantai pada basis data.

### POST `/medications/:id/image`

Mengunggah gambar sebagai raw request body dengan `Content-Type` `image/jpeg`, `image/png`, atau `image/webp`. Ukuran maksimal 2 MB. Server memeriksa signature file sebelum menyimpan ke Neon Object Storage.

## Dashboard

### GET `/dashboard/stats`

Mengembalikan jumlah obat dan ringkasan jadwal hari ini: total jadwal, Diminum, Terlewat, dan Belum diminum. Perhitungan dilakukan di PostgreSQL dan dibatasi untuk pengguna yang sedang masuk.

## Pengingat

### GET `/reminders`

Mengambil jadwal pengingat milik pengguna.

### POST `/reminders`

Isi: `{ "medication_id": 1, "reminder_time": "08:00", "dose": "1 tablet", "frequency": "Setiap Hari", "start_date": "2026-11-18", "end_date": null }`.

Frekuensi yang didukung: `Setiap Hari`, `Hari kerja`, dan `Satu kali`.

### PUT `/reminders/:id`

Mengubah pengingat. Isi data mengikuti format pembuatan pengingat dan dapat menyertakan `is_active`.

### DELETE `/reminders/:id`

Menghapus pengingat milik pengguna.

## Riwayat konsumsi

### GET `/history`

Mengambil riwayat konsumsi milik pengguna.

### POST `/history/reminders/:id/logs`

Isi: `{ "taken_on": "2026-11-18", "status": "Diminum", "notes": "" }`.

Status yang didukung: `Diminum` atau `Terlewat`. Satu pengingat hanya memiliki satu catatan per tanggal; pengiriman ulang pada tanggal yang sama memperbarui catatan.

### DELETE `/history/reminders/:id/logs`

Menghapus catatan status konsumsi pada tanggal yang dikirim.

### DELETE `/history`

Menghapus seluruh riwayat konsumsi milik pengguna.

## Format kesalahan

Kesalahan dikembalikan sebagai JSON dengan properti `message`. Kode umum: 400 (data tidak valid), 401 (belum masuk atau token tidak valid), 404 (data tidak ditemukan), 409 (email sudah digunakan), dan 500 (kesalahan server).

## Catatan keamanan

- Jangan mengirim kata sandi database atau rahasia token ke frontend.
- API membatasi akses data berdasarkan ID pengguna dari token, bukan ID pengguna yang dikirim browser.
- Gunakan HTTPS saat aplikasi dipasang di lingkungan produksi.
- Jangan gunakan connection string production untuk pengembangan atau pengujian.
