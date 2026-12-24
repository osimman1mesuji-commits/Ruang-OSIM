# Halaman Ruang OSIM

Aplikasi menggunakan pola Single Page Application (SPA): setiap menu dirender sebagai halaman berdasarkan rute, sementara sidebar, header, tabel, modal, formulir, dan notifikasi dipakai ulang.

## Lokasi pengeditan halaman

- Definisi kolom, label, ikon, field formulir, relasi, dan grup menu: `assets/js/modules.js`.
- Perilaku halaman, tabel, modal, formulir, dashboard, pengaturan, akun: `assets/js/app.js`.
- Komponen antarmuka yang dipakai bersama: `assets/js/ui.js`.
- Panggilan backend: `assets/js/api.js`.
- Hak akses di browser (untuk menyembunyikan menu/tombol) dan verifikasi otoritatif di backend: `assets/js/auth.js` dan `apps-script/Code.gs`.

## Modul yang telah disiapkan

Dashboard, Pengurus, Sekbid, Riwayat Jabatan, Periode Kepengurusan, Program Kerja, Kalender, Tugas, Rapat, Presensi, Pengumuman, Surat, Keuangan, Kategori Keuangan, Inventaris, Peminjaman Inventaris, Riwayat Mutasi, Dokumen, Laporan, Manajemen Akun, dan Pengaturan.

Folder ini disediakan sebagai tempat dokumentasi dan perluasan halaman khusus bila nanti ada halaman yang membutuhkan tata letak unik. Jangan membuat salinan HTML dari komponen utama tanpa alasan, agar tampilan bersama tetap konsisten.
