# Struktur penyimpanan file OSIM di Cloudflare R2

Bucket R2 yang dipakai adalah `osim-workspace-files` dan harus tetap **PRIVATE**. Folder pada tabel ini adalah prefix object key (R2 tidak membuat direktori fisik).

## Peta folder R2

| Jenis file | Prefix object key | Sumber data/permission |
|---|---|---|
| Foto profil asli | `profiles/original/{file_id}/{nama-file}` | `Members.photo_file_id`; izin `Members` |
| Thumbnail foto profil | `profiles/thumbnails/{file_id}/{nama-file}` | `Members.photo_thumbnail_file_id`; izin `Members` |
| Surat | `letters/{file_id}/{nama-file}` | `Letters.file_id`; izin `Letters` |
| Dokumen | `documents/{file_id}/{nama-file}` | `Documents.file_id`; izin `Documents` |
| Laporan | `reports/{file_id}/{nama-file}` | `Reports.file_id`; izin `Reports` |
| Bukti transaksi | `finance/proofs/{file_id}/{nama-file}` | `Transactions.proof_file_id`; izin `Transactions` |
| Lampiran tugas | `tasks/attachments/{file_id}/{nama-file}` | `Tasks.attachment_file_id`; izin `Tasks` |
| Unggahan umum yang diizinkan | `uploads/misc/{file_id}/{nama-file}` | Hanya jika targetnya ditambahkan secara eksplisit di backend |
| Backup database | `backups/database/{YYYY}/{MM}/{backup_id}.json` | Hanya Super Admin |
| File sementara | `temporary/` | Tidak untuk arsip permanen; harus punya proses pembersihan |

## Kolom `File_Registry`

Kolom lama `drive_file_id` **dipertahankan hanya sebagai referensi Google Drive lama** agar migrasi dan rollback tetap dapat ditelusuri. File baru tidak menulis object key R2 ke kolom tersebut.

Kolom R2 yang baru:

- `storage_provider`: `r2` atau `google_drive_legacy`.
- `storage_bucket`: nama bucket, saat ini `osim-workspace-files`.
- `storage_key`: object key lengkap, misalnya `profiles/original/<file_id>/foto.jpg`.
- `file_category`: kategori dari peta folder di atas.
- `checksum_sha256`: checksum SHA-256 untuk verifikasi integritas.
- `migration_status`: `pending`, `uploaded`, `verified`, `error`, atau `not_required`.
- `migrated_at`: waktu file berhasil dipindahkan/diverifikasi.

## Kondisi dua file yang masih ada di workbook

Jika `storage_provider` berisi `google_drive_legacy` dan `migration_status` berisi `pending`, file biner masih berada di Google Drive. Jangan menghapus file Drive atau mengubah baris menjadi `r2` sebelum object di R2 berhasil diunggah, ukuran dan checksum diverifikasi, serta akses dari website diuji.

## Alur migrasi file lama

1. Simpan backup XLSX dan ekspor daftar `File_Registry`.
2. Gunakan `Members.photo_file_id` dan `Members.photo_thumbnail_file_id` untuk mengenali file profil. Gunakan foreign key `file_id` lain untuk surat, dokumen, laporan, bukti transaksi, dan lampiran tugas.
3. Unduh file dari Google Drive menggunakan akun pemilik yang memiliki akses. File XLSX hanya berisi metadata/ID, bukan isi file.
4. Unggah file ke bucket privat `osim-workspace-files` mengikuti prefix kategori di atas. Jangan membuat bucket publik.
5. Perbarui `storage_provider=r2`, `storage_bucket=osim-workspace-files`, `storage_key`, `checksum_sha256`, `migration_status=verified`, dan `migrated_at`. Pertahankan `drive_file_id` lama sampai masa rollback berakhir.
6. Uji foto dan lampiran sebagai role yang memang berhak, lalu uji bahwa role yang tidak berhak menerima penolakan.
7. Simpan salinan Google Drive sampai seluruh pengujian dan cutover disetujui.

Belum ada transfer biner Google Drive otomatis dalam paket ini karena kredensial dan isi file sumber tidak tersedia. Mengubah metadata di XLSX saja **tidak memindahkan file**.
