# Panduan pemasangan Ruang OSIM — GitHub Pages + Cloudflare

Panduan ini menjelaskan pemisahan frontend dan backend. Jalankan deployment bertahap; jangan menonaktifkan backend Apps Script lama sebelum data dan seluruh lampiran sudah diverifikasi.

## 1. Apa yang dipasang di mana?

- **GitHub Pages:** file di root repository (`index.html`, `404.html`, `assets/`).
- **Cloudflare:** folder `cloudflare/` berisi Worker, D1 migrations, dan binding R2.
- **Komputer pengelola:** folder `perangkat/` untuk migrasi dan bootstrap.
- **Legacy:** `apps-script/` tetap disimpan untuk rollback/pembanding; bukan backend akhir.

## 2. Siapkan Cloudflare

1. Masuk ke akun Cloudflare yang akan dimiliki/dikelola organisasi.
2. Pastikan Node.js LTS tersedia di komputer pengelola.
3. Buka terminal dari folder `cloudflare/`.
4. Login Wrangler:

```bash
npx wrangler login
```

5. Buat D1:

```bash
npx wrangler d1 create osim-workspace --location apac
```

6. Salin `database_id` yang ditampilkan dan ganti `REPLACE_WITH_D1_DATABASE_ID` di `cloudflare/wrangler.toml`.
7. Buat bucket R2 privat:

```bash
npx wrangler r2 bucket create osim-workspace-files
```

8. Buka `cloudflare/wrangler.toml` dan ubah `ALLOWED_ORIGINS` menjadi origin GitHub Pages yang tepat, misalnya `https://USERNAME.github.io`. Origin tidak menyertakan nama repository atau path.
9. Terapkan skema ke database remote:

```bash
npx wrangler d1 migrations apply osim-workspace --remote
```

Periksa hasilnya:

```bash
npx wrangler d1 migrations list osim-workspace --remote
```

Perintah pembuatan database, penerapan migration remote, dan pembuatan R2 bucket mengikuti referensi CLI Cloudflare. Lihat dokumentasi resmi di tautan pada bagian referensi.

## 3. Migrasi data organisasi

**Jangan mengimpor template kosong lalu menganggap data organisasi ikut pindah.** File `database/OSIM_Workspace_Database_Template.xlsx` dalam paket adalah template, bukan salinan database live.

1. Dari Google Sheets yang benar-benar dipakai OSIM, pilih **File → Download → Microsoft Excel (.xlsx)**.
2. Simpan ekspor tersebut di komputer pengelola, bukan di repository publik.
3. Dari root proyek, pasang pustaka konversi:

```bash
python -m pip install -r perangkat/requirements.txt
```

4. Konversi XLSX:

```bash
python perangkat/xlsx_to_json.py "migration/OSIM-live-export.xlsx" --out migration/legacy-export.json
```

5. Bentuk SQL impor:

```bash
node perangkat/import_legacy.mjs --in migration/legacy-export.json --out migration/import-legacy.sql
```

6. Periksa jumlah baris, terutama tab Users, Permissions, Members, Proker, Documents, File_Registry, Activity_Log, dan Settings.
7. Jika D1 remote masih kosong dan skema sudah diterapkan, jalankan dari folder `cloudflare/`:

```bash
npx wrangler d1 execute osim-workspace --remote --file ../migration/import-legacy.sql
```

Skrip sengaja **tidak memindahkan password hash lama**. Akun akan tetap tercatat, tetapi perlu diberi password baru melalui bootstrap (Super Admin) dan menu reset password (akun lain). Ini menghindari membawa format autentikasi lama ke backend baru.

Jika impor sudah pernah dijalankan, jangan jalankan ulang tanpa meninjau dampaknya. SQL impor memakai upsert dan akan menimpa record dengan ID yang sama.

## 4. Lampiran Google Drive

Ekspor XLSX hanya memindahkan nilai dan ID referensi di spreadsheet. File biner foto, dokumen, bukti transaksi, serta lampiran yang masih berada di Google Drive **belum otomatis dipindahkan** ke R2. Baris lama memakai `storage_provider=google_drive_legacy` dan `migration_status=pending`; object key dan checksum baru diisi setelah file benar-benar diunggah dan diverifikasi.

Baca `../migration/R2-FILES.md`. Jangan cutover sebelum file penting dipindahkan atau diunggah ulang dan seluruh record menunjuk ke ID file baru. Worker sengaja menolak file lama dengan pesan yang jelas, bukan membuka Drive secara publik.

## 5. Deploy Worker

Dari folder `cloudflare/`:

```bash
npx wrangler deploy
```

Simpan URL Worker yang ditampilkan. Uji endpoint health dengan membuka:

`https://NAMA-WORKER.NAMA-AKUN.workers.dev/?action=health`

Jawaban yang diharapkan adalah JSON dengan `status: "online"`.

## 6. Hubungkan GitHub Pages

1. Pastikan GitHub Pages menerbitkan **root repository** karena `index.html` dan `404.html` berada di root.
2. Periksa `BASE_PATH` di `assets/js/config.js`. Untuk repo bernama `OSIM_Workspace_Database` pada GitHub Pages project site, nilainya `/OSIM_Workspace_Database`. Sesuaikan jika nama repo berbeda.
3. Setelah Worker lolos tes health dan CORS, isi `API_URL` pada `assets/js/config.js` dengan URL Worker, tanpa garis miring tambahan.
4. Commit dan push frontend ke GitHub. Jangan mengubah CSS, aset visual, atau modul hanya untuk mengganti backend.
5. Buka halaman GitHub Pages dari browser. Tes koneksi, bootstrap/login, perpindahan halaman, Back/Forward, tambah/edit/arsip, pencarian, upload, unduh, dan backup.

Pengaturan `API_URL` di `config.js` membuat semua perangkat memakai URL backend yang sama. Nilai lama Apps Script di `localStorage` tidak dipakai lagi; API client menggunakan key baru khusus Cloudflare.

## 7. Buat Super Admin pertama

Setelah skema dan impor selesai, jalankan dari root proyek:

```bash
node perangkat/create_bootstrap_key.mjs --database osim-workspace
```

Skrip menyimpan hash kunci bootstrap ke D1 melalui Wrangler dan menampilkan kunci satu kali di terminal. Kunci berlaku 30 menit. Tempel di halaman bootstrap dan buat password pribadi minimal 12 karakter.

Jika akun Super Admin dari ekspor lama ada di D1, bootstrap akan memperbarui akun yang sama dan menetapkan password baru. Jika belum ada, akun akan dibuat.

## 8. GitHub Pages

1. Unggah/commit file frontend yang berada di root repository.
2. Buka **Settings → Pages**.
3. Pilih **Deploy from a branch**, branch produksi (umumnya `main`), folder `/ (root)`.
4. Tunggu proses penerbitan selesai, lalu uji URL utama dan direct link seperti `/pengurus`.

## 9. Checklist sebelum cutover

- [ ] D1 database dan R2 bucket terikat ke Worker yang benar.
- [ ] `ALLOWED_ORIGINS` hanya berisi origin frontend resmi.
- [ ] Database diekspor dan jumlah record diverifikasi.
- [ ] Password Super Admin baru berhasil dibuat.
- [ ] Password seluruh akun lain diatur ulang secara pribadi.
- [ ] File biner dan referensi `File_Registry` sudah dipindahkan atau diunggah ulang.
- [ ] Login gagal dibatasi dan sesi kedaluwarsa diuji.
- [ ] Role yang berbeda tidak dapat membaca/mengubah data di luar izinnya.
- [ ] Ketua Sekbid hanya melihat lingkup data sekbid yang terkait pada modul yang memiliki relasi sekbid.
- [ ] Uji tambah/edit/arsip, field dinamis, transaksi, foto, dokumen, dan backup.
- [ ] Uji Android dan desktop pada jaringan yang biasa digunakan anggota.
- [ ] Buat backup terpisah sebelum menonaktifkan Apps Script lama.

**Jangan hapus spreadsheet, Drive, atau deployment Apps Script lama sampai seluruh checklist selesai dan pembina/pemilik data menyetujui cutover.**
