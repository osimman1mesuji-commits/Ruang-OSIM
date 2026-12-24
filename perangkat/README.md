# Perangkat tambahan (dijalankan di komputer pengelola)

Folder ini bukan bagian dari website yang ditampilkan ke anggota. Isinya hanya alat sekali jalan untuk migrasi dan bootstrap.

## Perangkat yang dibutuhkan

- Node.js LTS dan npm/npx.
- Python 3.10 atau lebih baru.
- Koneksi internet saat menjalankan Wrangler.
- Akun Cloudflare yang memiliki akses ke Worker, D1, dan R2.

## Ekspor database Google Sheets tanpa Apps Script

1. Buka spreadsheet database OSIM yang benar (bukan template kosong).
2. Pilih **File → Download → Microsoft Excel (.xlsx)**.
3. Simpan hasilnya di folder proyek, misalnya `migration/OSIM-live-export.xlsx`.
4. Pasang dependensi lokal: `python -m pip install -r perangkat/requirements.txt`.
5. Jalankan: `python perangkat/xlsx_to_json.py migration/OSIM-live-export.xlsx --out migration/legacy-export.json`.
6. Buat SQL impor: `node perangkat/import_legacy.mjs --in migration/legacy-export.json --out migration/import-legacy.sql`.
7. Tinjau jumlah tab/baris dan SQL sebelum mengirim data ke Cloudflare.
8. Jalankan impor hanya setelah D1 kosong atau setelah ada backup dan rencana rekonsiliasi.

Jalankan dari folder utama proyek. Jangan unggah `legacy-export.json`, `import-legacy.sql`, XLSX berisi data organisasi, atau file hasil ekspor ke repository GitHub publik.

## Membuat kunci Super Admin pertama

Setelah database D1 dibuat dan migrasi skema diterapkan, jalankan:

`node perangkat/create_bootstrap_key.mjs --database osim-workspace`

Skrip akan menulis hash kunci ke D1 melalui Wrangler dan menampilkan kunci satu kali di terminal. Tempel kunci di halaman bootstrap website. Kunci kedaluwarsa setelah 30 menit.

## Jangan jalankan dari perangkat anggota

Skrip bootstrap dan impor hanya dijalankan di komputer pengelola yang tepercaya. Jangan bagikan token Cloudflare, token Wrangler, kunci bootstrap, atau ekspor data.
