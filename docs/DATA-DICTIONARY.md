# Kamus database Ruang OSIM

Workbook `OSIM_Workspace_Database_Template.xlsx` berisi tab kosong dengan header yang disamakan dengan `SCHEMA` di `apps-script/Code.gs`.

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

## Aturan penting

1. Gunakan ID unik yang dibuat backend, jangan memakai nomor baris sebagai identitas.
2. Data periode lama jangan dihapus; gunakan status arsip.
3. `Proker` menggunakan satu baris per kegiatan. Jika satu nama program mempunyai beberapa kegiatan, ulangi nama program pada baris kegiatan terkait atau gunakan ID relasi saat skema lanjutan ditambahkan.
4. Nilai `budget` dan `amount` adalah angka, bukan teks berformat rupiah.
5. Kolom `is_archived` dikelola backend. Jangan mengubahnya secara manual untuk data aktif.
6. `Users.password_hash` dan `Users.password_salt` hanya dikelola backend dan tidak boleh diisi manual.
7. `Activity_Log` bersifat append-only dari backend.
8. Pada backend Cloudflare, biner file disimpan privat di R2; `File_Registry` menyimpan metadata dan object key pada `drive_file_id` dengan awalan `r2:`. Record legacy yang masih berisi ID Google Drive perlu dimigrasikan terpisah.

Kolom `photo_thumbnail_file_id` ditambahkan di ujung tab `Members` oleh migrasi aman `migrateMemberPhotoThumbnails()`. Foto asli berada di folder aplikasi; thumbnail privat berada di subfolder `Thumbnails`.
Nilai `File_Registry.access_level` untuk kedua file foto adalah `member_photo`, sehingga API selalu memeriksa izin `Members.can_view`, termasuk ketika foto sudah tidak lagi terhubung ke baris anggota.

## Field Manager

`Field_Config` mendefinisikan kolom tambahan:

- `module`: nama sheet/modul, misalnya `Members` atau `Proker`.
- `field_key`: ID kolom yang stabil, huruf kecil dan garis bawah.
- `label`: judul yang ditampilkan.
- `field_type`: `text`, `textarea`, `number`, `date`, atau `select`.
- `options_json`: array JSON untuk pilihan, misalnya `["Pilihan A","Pilihan B"]`.
- `required`: `TRUE` atau `FALSE`.
- `is_visible`: `TRUE` atau `FALSE`.

`Field_Values` menyimpan isi kolom tambahan per record. Jangan mengganti `field_key` setelah kolom digunakan karena nilai lama mengacu pada key tersebut.
