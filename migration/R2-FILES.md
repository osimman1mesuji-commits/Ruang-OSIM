# Migrasi file Google Drive ke Cloudflare R2

File XLSX hanya menyimpan metadata dan ID Drive. Ia tidak mengandung biner foto/dokumen. Worker Cloudflare membaca file dari R2 melalui binding privat `OSIM_FILES`; oleh sebab itu file biner harus dipindahkan sebelum cutover.

## Kondisi yang ditangani Worker

- File baru yang diunggah dari website disimpan langsung ke R2.
- `File_Registry.drive_file_id` untuk file baru disimpan dengan awalan `r2:`.
- Jika record masih menunjuk ke Google Drive, endpoint unduh mengembalikan pesan `File lama masih tersimpan di Google Drive...` dan tidak mencoba membuat file Drive menjadi publik.

## Prosedur aman

1. Jangan menghapus folder Google Drive lama.
2. Dari spreadsheet hasil ekspor, ambil daftar `File_Registry` (minimal `file_id`, `file_name`, `mime_type`, `size_bytes`, `drive_file_id`).
3. Unduh file lama dari Google Drive menggunakan akun pemilik yang memang memiliki akses. Cocokkan satu per satu dengan `file_id` di registry.
4. Unggah objek ke bucket R2 `osim-workspace-files` dengan key sesuai pola `<file_id>/<file_name>`.
5. Setelah objek berhasil diverifikasi, perbarui JSON `File_Registry` di D1 sehingga `drive_file_id` menjadi `r2:<file_id>/<file_name>`.
6. Buka record yang memakai file tersebut (Members, Documents, Letters, Reports, Transactions), lalu uji unduh sebagai role yang berhak dan role yang tidak berhak.
7. Simpan arsip Google Drive lama sebagai cadangan sampai seluruh uji selesai.

## Catatan

Belum ada kredensial Google Drive atau data live dalam paket yang memungkinkan pemindahan biner otomatis dari sini. Jangan menganggap lampiran lama sudah pindah hanya karena record spreadsheet berhasil diimpor. Untuk jumlah file yang banyak, gunakan proses bulk upload R2 yang diaudit (misalnya alat S3-compatible yang dikelola pemilik bucket) dan simpan pemetaan `file_id` ke object key.
