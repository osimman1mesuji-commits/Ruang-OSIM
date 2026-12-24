# Cloudflare backend

Isi folder ini adalah komponen yang dideploy ke Cloudflare:

- `src/index.js` — kompatibilitas API JSON dengan frontend OSIM saat ini.
- `src/schema.js` — daftar entitas dan primary key mengikuti skema backend lama.
- `migrations/0001_schema.sql` — tabel D1 untuk record, session, percobaan login, dan state bootstrap.
- `wrangler.toml` — binding D1, R2, dan daftar origin frontend.
- `tests/` — uji health, CORS, dan preflight.

Ikuti `../docs/INSTALL.md`. Sebelum deploy, ganti D1 `database_id` dan `ALLOWED_ORIGINS` di `wrangler.toml`.

API mempertahankan nama aksi dan bentuk JSON yang sudah dipanggil oleh `assets/js/api.js`, sehingga tampilan dan modul tidak perlu ditulis ulang.


## Penyimpanan R2

Worker menggunakan bucket privat `osim-workspace-files`. Kategori file dipetakan di `src/storage.js` ke prefix `profiles/original/`, `profiles/thumbnails/`, `letters/`, `documents/`, `reports/`, `finance/proofs/`, dan `tasks/attachments/`. Backup D1 berada di `backups/database/YYYY/MM/`. Jangan mengaktifkan public access pada bucket.
