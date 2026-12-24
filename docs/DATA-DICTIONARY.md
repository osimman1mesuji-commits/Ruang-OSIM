# Kamus database Ruang OSIM

Workbook `database/OSIM_Workspace_Database_Template.xlsx` berisi struktur tabel. Workbook aktif yang berisi data organisasi disimpan terpisah di perangkat pengelola dan tidak di-commit ke GitHub.

## Kelompok tab

| Kelompok | Tab | Tujuan |
|---|---|---|
| System | Users, Roles, Permissions, Periods, Settings | Akun, hak akses, periode, konfigurasi |
| Organisasi | Members, Sekbid, Member_Roles | Pengurus, bidang, riwayat jabatan |
| Program | Proker, Calendar, Tasks | Program kerja, agenda, penugasan |
| Kegiatan | Meetings, Attendance, Announcements | Rapat, presensi, pengumuman |
| Administrasi | Letters, Documents, Reports | Surat, arsip digital, laporan |
| Keuangan | Transactions, Finance_Categories | Pemasukan dan pengeluaran |
| Inventaris | Inventory, Inventory_Movements, Inventory_Loans | Barang, mutasi, peminjaman |
| Konfigurasi | Page_Config, Field_Config, Field_Values, Lookup_Options | Menu, kolom tambahan, nilai dinamis |
| Sistem Log | File_Registry, Activity_Log, Backup_Log | Metadata file, audit, backup |

## Relasi utama

- `Members.sekbid_id` → `Sekbid.sekbid_id`
- `Members.period_id` → `Periods.period_id`
- `Members.photo_file_id` → ID file foto asli pada `File_Registry`; jangan mengganti ID lama.
- `Members.photo_thumbnail_file_id` → ID file thumbnail opsional pada `File_Registry`.
- `Sekbid.leader_member_id` → `Members.member_id`
- `Proker.sekbid_id` → `Sekbid.sekbid_id`
- `Proker.period_id` → `Periods.period_id`
- `Calendar.proker_id` → `Proker.proker_id`
- `Tasks.proker_id` → `Proker.proker_id`
- `Attendance.event_id` → `Calendar.event_id`
- `Attendance.member_id` → `Members.member_id`
- `Transactions.proker_id` → `Proker.proker_id`
- `Documents.file_id`, `Letters.file_id`, dan `Reports.file_id` → `File_Registry.file_id`
- `Users.member_id` → `Members.member_id`; `Users.role_id` → `Roles.role_id`

## Aturan data umum

1. Gunakan ID unik yang dibuat backend, jangan memakai nomor baris sebagai identitas.
2. Data periode lama jangan dihapus; gunakan status arsip.
3. `Proker` menggunakan satu baris per kegiatan. Jika satu nama program mempunyai beberapa kegiatan, ulangi nama program pada baris kegiatan terkait atau gunakan ID relasi saat skema lanjutan ditambahkan.
4. Nilai `budget` dan `amount` adalah angka, bukan teks berformat rupiah.
5. Kolom `is_archived` dikelola backend. Jangan mengubahnya secara manual untuk data aktif.
6. `Users.password_hash` dan `Users.password_salt` hanya dikelola backend dan tidak boleh diisi manual.
7. `Activity_Log` bersifat append-only dari backend.

## File_Registry dan Cloudflare R2

Kolom lama tetap dipertahankan agar hubungan file dalam data OSIM tidak berubah:

- `file_id`: ID tetap yang direferensikan tabel lain.
- `drive_file_id`: ID Google Drive lama saja, untuk migrasi/rollback. Jangan mengisinya dengan object key R2.
- `storage_provider`: penyedia aktual (`r2` atau `google_drive_legacy`).
- `storage_bucket`: nama bucket R2 (`osim-workspace-files`).
- `storage_key`: lokasi object lengkap di R2.
- `file_category`: `profile_photo`, `profile_thumbnail`, `letter`, `document`, `report`, `finance_proof`, atau `task_attachment`.
- `checksum_sha256`: checksum file untuk verifikasi integritas.
- `migration_status`: status pemindahan (`pending`, `uploaded`, `verified`, `error`, `not_required`).
- `migrated_at`: waktu pemindahan/verifikasi selesai.

Prefix folder R2 mengikuti `migration/R2-FILES.md`: `profiles/original/`, `profiles/thumbnails/`, `letters/`, `documents/`, `reports/`, `finance/proofs/`, `tasks/attachments/`, serta `backups/database/YYYY/MM/`. Bucket harus privat; file disajikan melalui Worker setelah pemeriksaan role/permission. Folder di R2 adalah prefix object key, bukan folder fisik.

Dua referensi Google Drive yang masih tercatat pada workbook aktif sengaja tetap berstatus `google_drive_legacy` / `pending` sampai file binernya benar-benar disalin dan diverifikasi di R2. Mengubah workbook tidak memindahkan foto atau dokumen.

## Field Manager

`Field_Config` mendefinisikan kolom tambahan:

- `module`: nama sheet/modul, misalnya `Members` atau `Proker`.
- `field_key`: ID kolom yang stabil, huruf kecil dan garis bawah.
- `label`: judul yang ditampilkan.
- `field_type`: `text`, `textarea`, `number`, `date`, atau `select`.
- `options_json`: array JSON untuk pilihan, misalnya `["Pilihan A","Pilihan B"]`.
- `required`: `TRUE` atau `FALSE`.
- `is_visible`: `TRUE` atau `FALSE`.

`Field_Values` menyimpan isi kolom tambahan per record. Jangan mengganti `field_key` setelah dipakai karena nilai lama mengacu pada key tersebut.
