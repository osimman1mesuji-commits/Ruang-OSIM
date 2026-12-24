# Keamanan Ruang OSIM (Cloudflare)

Dokumen ini menjelaskan kontrol yang dibuat pada backend baru. Keamanan belum dianggap terjamin hanya karena memakai Cloudflare; konfigurasi akun, pengujian, dan pemeliharaan tetap diperlukan.

## Kontrol yang sudah disiapkan di kode

- Tidak ada pendaftaran publik; akun dibuat oleh Super Admin.
- Bootstrap Super Admin memakai kunci satu kali, disimpan sebagai hash di D1, berlaku 30 menit, lalu dihapus setelah berhasil.
- Password baru di-hash menggunakan PBKDF2-HMAC-SHA-256 melalui Web Crypto, dengan salt acak per akun dan 600.000 iterasi.
- Token sesi acak 256-bit disimpan dalam bentuk hash di D1; masa sesi 8 jam.
- Token frontend disimpan di `sessionStorage`, bukan `localStorage`; penyimpanan lama Apps Script dibersihkan saat `auth.js` dimuat.
- Login salah dibatasi 7 percobaan per kombinasi username dan alamat IP dalam jendela 15 menit.
- API memeriksa sesi dan permission pada operasi yang dilindungi.
- Hak akses Super Admin tidak dapat diubah dari editor permission.
- Data sistem (akun, role, permission, pengaturan global, log dan backup) hanya dapat dibaca Super Admin.
- Pengguna Ketua Sekbid mendapat pembatasan baris pada modul yang memiliki relasi data sekbid/anggota.
- Semua query database memakai prepared statement; ID dan isi record bukan bagian dari string SQL.
- Bucket R2 hanya diakses melalui binding Worker; tidak ada public bucket URL pada frontend.
- Akses API dibatasi ke origin yang tercantum pada `ALLOWED_ORIGINS`.
- File upload dibatasi 4 MB per file; backend memetakan pasangan modul/kolom yang diizinkan ke prefix R2 yang tetap, menggunakan ID file acak, dan menyimpan metadata serta checksum di `File_Registry`.
- Foto asli dan thumbnail disimpan pada prefix terpisah; unggahan foto asli dan thumbnail dibersihkan bila salah satu penyimpanan gagal.
- Lampiran surat, dokumen, laporan, bukti transaksi, dan tugas memiliki prefix R2 terpisah. Backend memeriksa permission modul sebelum unggah dan unduh.
- Aktivitas utama dicatat ke `Activity_Log`.
- Backup logis D1 disimpan di `backups/database/YYYY/MM/` pada R2.

## Batasan yang perlu diketahui

- Token yang dibaca JavaScript dari `sessionStorage` tetap dapat dicuri oleh XSS. Karena itu jangan menyisipkan HTML mentah dari input pengguna, selalu gunakan fungsi escaping UI, dan audit setiap penggunaan `innerHTML`.
- CORS bukan pengganti autentikasi. Klien non-browser masih dapat mengirim request; kontrol akses utama tetap sesi, validasi, dan permission backend.
- Pembatasan percobaan login saat ini disimpan di D1. Aturan rate limiting tambahan pada Cloudflare dashboard tetap disarankan untuk endpoint API secara umum.
- Worker tidak memakai Cloudflare Turnstile saat ini karena halaman frontend belum memiliki alur challenge. Jangan menganggap bot protection sudah aktif.
- Pembatasan Ketua Sekbid bergantung pada relasi `sekbid_id`, `member_id`, dan `proker_id` dalam data. Data lama yang relasinya kosong perlu ditinjau.
- Backup JSON D1 berada pada bucket R2 yang sama. Untuk perlindungan bencana, salin backup secara berkala ke lokasi terpisah yang dikelola organisasi.
- File lama dengan `storage_provider=google_drive_legacy` dan `migration_status=pending` belum tersedia dari Worker sampai file binernya dipindahkan ke R2 dan `storage_key` diperbarui; ID lama di `drive_file_id` dipertahankan untuk rollback.
- Pengujian lokal belum membuktikan performa, availability, atau keamanan deployment Cloudflare yang sebenarnya.

## Aturan operasional

1. Jangan commit `wrangler.toml` dengan token/secret, file `.dev.vars`, ekspor data, atau SQL hasil migrasi berisi data organisasi.
2. Jangan masukkan password, token sesi, bootstrap key, atau token Cloudflare ke `config.js`.
3. Gunakan akun Cloudflare yang dikelola organisasi, aktifkan MFA pada akun pengelola, dan batasi siapa yang dapat mengubah Worker/D1/R2.
4. Tinjau permission bersama pembina sebelum data resmi dimasukkan.
5. Reset password akun yang dibagikan saat masa kepengurusan berubah.
6. Buat backup sebelum migrasi, perubahan skema, atau perubahan permission besar.
7. Jangan menonaktifkan Apps Script dan Google Drive lama sampai cutover selesai.
