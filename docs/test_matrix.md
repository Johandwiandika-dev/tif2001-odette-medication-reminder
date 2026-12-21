# Test Matrix - Odette Medication Reminder

Dokumen ini memetakan skenario pengujian awal untuk membantu tim memverifikasi fungsi utama aplikasi Odette Medication Reminder. Matriks ini menjadi acuan QA pada Sprint 1 dan diperbarui ketika implementasi atau kebutuhan aplikasi berubah.

## Informasi Pengujian

| Atribut | Keterangan |
|---|---|
| Proyek | Odette Medication Reminder |
| Tahap | Sprint 1 |
| Penanggung jawab | Role 3 - QA, DevOps & Integration Specialist |
| Jenis pengujian | Unit, integrasi, fungsional, dan validasi keamanan dasar |
| Lingkungan | Lokal dan staging/deployment bila tersedia |

## Matriks Skenario Pengujian

| ID | Area/Fitur | Skenario | Langkah / Data Uji | Hasil yang Diharapkan | Prioritas | Status |
|---|---|---|---|---|---|---|
| TC-01 | Validasi email | Memasukkan email dengan format valid | Masukkan `cia@gmail.com` pada fungsi validasi email | Fungsi mengembalikan nilai valid | Tinggi | Automated - tersedia |
| TC-02 | Validasi email | Memasukkan email tanpa tanda @ atau domain | Masukkan `ciagmail.com` | Fungsi menolak format email | Tinggi | Automated - tersedia |
| TC-03 | Registrasi | Mengirim data registrasi lengkap dan valid | Isi nama, email valid, password minimal 6 karakter, dan konfirmasi yang sama | Validasi registrasi berhasil | Tinggi | Automated - tersedia |
| TC-04 | Registrasi | Nama wajib diisi | Kirim data dengan nama kosong | Registrasi ditolak dengan pesan nama wajib diisi | Sedang | Automated - tersedia |
| TC-05 | Registrasi | Password kurang dari 6 karakter | Isi password dengan 3 karakter | Registrasi ditolak | Tinggi | Automated - tersedia |
| TC-06 | Registrasi | Konfirmasi password tidak cocok | Isi password dan konfirmasi berbeda | Registrasi ditolak | Tinggi | Automated - tersedia |
| TC-07 | Registrasi | Email sudah terdaftar | Berikan daftar pengguna yang memiliki email sama | Registrasi ditolak sebagai email duplikat | Tinggi | Automated - tersedia |
| TC-08 | Login | Login dengan kredensial valid | Masukkan email dan password yang cocok dengan data uji | Fungsi validasi login mengembalikan valid | Tinggi | Automated - tersedia |
| TC-09 | Login | Password salah | Masukkan email terdaftar dengan password yang salah | Login ditolak dengan pesan kesalahan umum | Tinggi | Automated - tersedia |
| TC-10 | Login | Email tidak terdaftar | Masukkan email yang tidak ada pada data pengguna | Login ditolak | Tinggi | Automated - tersedia |
| TC-11 | API / Backend | Memeriksa server aktif | Jalankan server dan akses endpoint pemeriksaan kesehatan yang tersedia | Server memberikan respons sukses sesuai kontrak API | Tinggi | Manual - perlu dijalankan |
| TC-12 | Database | Memeriksa koneksi PostgreSQL Neon | Jalankan endpoint uji database dengan `DATABASE_URL` yang valid pada environment lokal | Query sederhana berhasil dan tidak membocorkan kredensial | Tinggi | Manual - perlu dijalankan |
| TC-13 | Keamanan konfigurasi | Memastikan file rahasia tidak masuk repository | Periksa file terlacak dan jalankan workflow pemeriksaan repository | Tidak ada file bernama `.env` yang terlacak; file contoh tetap tersedia | Tinggi | CI - tersedia |
| TC-14 | Kualitas kode frontend | Menjalankan lint dan pemeriksaan format | Jalankan `npm run lint` dan `npm run format:check` dari folder `client` | Kedua perintah selesai tanpa error | Sedang | CI - tersedia |
| TC-15 | Backend | Memeriksa sintaks server | Jalankan `node --check index.js` dari folder `server` | Tidak ditemukan kesalahan sintaks | Sedang | CI - tersedia |

## Ringkasan Status

- Skenario TC-01 sampai TC-10 memiliki pengujian unit pada `client/validation.test.js`.
- TC-13 sampai TC-15 diperiksa melalui GitHub Actions sesuai workflow repository.
- TC-11 dan TC-12 masih memerlukan eksekusi manual pada lingkungan yang memiliki konfigurasi server dan database.
- Status "tersedia" menunjukkan skrip atau skenario sudah ada di repository, bukan klaim bahwa seluruh pengujian end-to-end aplikasi telah selesai.

## Catatan QA

1. Jangan menaruh nilai asli `DATABASE_URL`, `JWT_SECRET`, atau kredensial lain pada dokumen, screenshot, maupun repository.
2. Pengujian login pada modul validasi frontend merupakan pengujian logika validasi terhadap data uji, bukan bukti bahwa autentikasi backend telah terintegrasi.
3. Setelah fitur CRUD obat, upload gambar, jadwal pengingat, dan riwayat konsumsi terintegrasi dengan API, tambahkan skenario positif, negatif, dan batas input untuk setiap fitur.
4. Perbarui kolom status berdasarkan hasil eksekusi aktual dan sertakan tautan run GitHub Actions atau bukti pengujian yang relevan.
