# Checklist migrasi OSIM ke Cloudflare

## Persiapan

- [ ] Simpan salinan ZIP proyek lama.
- [ ] Simpan backup database Google Sheets aktif.
- [ ] Ekspor Google Sheets aktif ke XLSX (bukan file template kosong).
- [ ] Simpan daftar file Drive yang masih direferensikan oleh `File_Registry`.
- [ ] Pastikan akun Cloudflare dimiliki/dikelola organisasi.

## Backend baru

- [ ] Buat D1 `osim-workspace`.
- [ ] Isi `database_id` di `cloudflare/wrangler.toml`.
- [ ] Buat R2 `osim-workspace-files`.
- [ ] Atur `ALLOWED_ORIGINS`.
- [ ] Jalankan D1 migrations remote.
- [ ] Konversi XLSX ke JSON lalu SQL.
- [ ] Tinjau dan impor SQL ke D1.
- [ ] Migrasikan file biner ke R2 dan perbarui `File_Registry`.
- [ ] Deploy Worker.
- [ ] Buat bootstrap key dan aktifkan Super Admin.
- [ ] Atur ulang password akun lain.

## Frontend

- [ ] Pastikan CSS, logo, gambar, dan struktur HTML tetap sama.
- [ ] Isi `API_URL` dengan URL Worker yang sudah diuji.
- [ ] Push ke GitHub Pages root.
- [ ] Tes direct URL dan refresh route.
- [ ] Tes seluruh modul dari akun dengan role berbeda.
- [ ] Tes browser Android dan desktop.

## Cutover

- [ ] Cocokkan jumlah dan contoh isi data sumber vs D1.
- [ ] Pastikan file foto/dokumen/bukti transaksi bisa diunduh sesuai izin.
- [ ] Pastikan log aktivitas, backup, dan restore diuji.
- [ ] Simpan backup sumber dan target secara terpisah.
- [ ] Minta persetujuan pemilik data/pembina.
- [ ] Baru setelah itu hentikan Apps Script lama.

**Status ZIP yang diserahkan:** kode dan alat migrasi telah disiapkan. Data live Google Sheets, isi Google Drive, serta akun Cloudflare tidak tersedia di ZIP; belum ada data produksi yang benar-benar dipindahkan atau deployment yang dilakukan.
