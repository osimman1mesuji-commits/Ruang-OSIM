# Ruang OSIM

**Sistem manajemen internal OSIM** dengan frontend yang dipertahankan dan backend yang disiapkan untuk Cloudflare.

## Arsitektur tujuan

- **Frontend:** GitHub Pages (HTML, CSS, JavaScript).
- **Backend API:** Cloudflare Workers.
- **Database:** Cloudflare D1 (SQLite).
- **Penyimpanan berkas privat:** Cloudflare R2.
- **Pengelolaan source code:** GitHub.
- **Cache halaman:** Smart Cache di memori browser, tetap dikelola oleh frontend.

Website ini tidak lagi menggunakan Google Apps Script sebagai backend aktif setelah migrasi dan deployment Cloudflare selesai. Folder `apps-script/` dipertahankan sebagai sumber lama/rollback dan alat pembanding selama transisi; jangan deploy sebagai backend baru.

## Pembagian folder

| Lokasi | Dijalankan / ditempatkan di | Isi dan fungsi |
|---|---|---|
| Root repository (`index.html`, `404.html`, `assets/`) | **GitHub Pages** | Frontend OSIM. Inilah konten yang diterbitkan sebagai website. |
| `cloudflare/` | **Cloudflare** | Worker API, skema D1, konfigurasi Wrangler, dan uji Worker. |
| `perangkat/` | **Komputer pengelola** | Skrip konversi ekspor XLSX, pembuat SQL impor, serta pembuat kunci bootstrap. |
| `migration/` | **Komputer pengelola, sementara** | File ekspor dan SQL migrasi. File data diabaikan Git dan tidak boleh diunggah ke repository. |
| `apps-script/` | **Arsip legacy saja** | Backend lama dipertahankan utuh untuk rollback/pembanding. Tidak digunakan setelah cutover. |
| `database/` | **Arsip/template** | Template XLSX diperbarui dengan kolom metadata R2 dan sheet `Storage_Map`. Workbook aktif harus disimpan terpisah dan tidak di-commit. |
| `docs/` | GitHub | Panduan pemasangan, keamanan, migrasi, dan kamus data. |

## Modul yang dipertahankan

Dashboard, Pengurus, Sekbid, Riwayat Jabatan, Periode Kepengurusan, Program Kerja, Kalender, Tugas, Rapat, Presensi, Pengumuman, Surat, Keuangan, Kategori Keuangan, Inventaris, Peminjaman Inventaris, Riwayat Mutasi, Dokumen, Laporan, Manajemen Akun, dan Pengaturan.

Desain CSS, warna, tipografi, logo, gambar, struktur `index.html`, router URL, dan pola SPA dipertahankan. File frontend yang memang perlu disesuaikan hanya `assets/js/config.js`, `assets/js/api.js`, `assets/js/auth.js`, dan teks/informasi koneksi pada `assets/js/app.js`.

## Status paket ini

Paket ini merupakan **persiapan kode dan backend untuk deployment**, bukan bukti bahwa layanan Cloudflare sudah aktif. Akun Cloudflare milik pemilik proyek belum terhubung dari sini, sehingga database D1, bucket R2, Worker URL, dan data produksi belum dibuat/dipindahkan.

Sebelum dipakai untuk data resmi:

1. Ikuti `docs/INSTALL.md`.
2. Ekspor data Google Sheets aktif ke XLSX dan tinjau hasil konversinya.
3. Migrasikan file biner Google Drive ke R2 atau perbarui referensi file dengan unggahan ulang.
4. Jalankan tes login, hak akses, CRUD, lampiran, backup, dan akses lintas role.
5. Baru setelah semua pemeriksaan lolos, ubah frontend publik ke URL Worker dan hentikan backend lama.

## Folder penyimpanan file

File foto, surat, dokumen, laporan, bukti transaksi, dan lampiran tugas disimpan di prefix terpisah pada bucket privat R2. Daftar lengkap prefix, relasi kolom, dan alur migrasi file lama ada di `migration/R2-FILES.md` serta sheet `Storage_Map` pada workbook. Jangan mengaktifkan public access pada bucket.

## Smart Cache yang dipertahankan

Cache tetap berada di memori tab browser:

| Jenis data | Masa berlaku |
|---|---:|
| Daftar halaman dan ringkasan dashboard | 60 detik |
| Data relasi | 5 menit |
| Konfigurasi field dinamis | 10 menit |

Permintaan yang sama digabung, cache kedaluwarsa memakai pola *stale-while-revalidate*, dan operasi mutasi membersihkan cache aktif. Ini bukan sinkronisasi real-time; perubahan pengguna lain terlihat setelah TTL habis atau refresh manual.

## Uji lokal

Jalankan dari root repository:

```bash
node --test tests/*.test.cjs cloudflare/tests/*.test.mjs
node --check cloudflare/src/index.js
node --check assets/js/api.js
node --check assets/js/app.js
```

Pengujian lokal belum menggantikan uji integrasi di akun Cloudflare dan uji beban dari jaringan/perangkat nyata.
