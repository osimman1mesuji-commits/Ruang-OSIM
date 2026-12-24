(function () {
  const opts = (source, value, label) => ({ source, value, label });
  const text = (key, label, required = false, type = 'text', extra = {}) => ({ key, label, required, type, ...extra });
  const status = (key = 'status') => ({ key, label: 'Status', type: 'select', options: ['Aktif','Berjalan','Persiapan','Menunggu Persetujuan','Selesai','Ditunda','Tidak Aktif','Arsip'] });
  const active = { key:'status',label:'Status',type:'select',options:['Aktif','Tidak Aktif','Arsip'] };
  const modules = {
    Members: {
      title:'Pengurus', singular:'Pengurus', description:'Kelola identitas, jabatan, bidang, dan status seluruh pengurus.', icon:'users', group:'Organisasi', id:'member_id',
      columns:[['full_name','Nama'],['position','Jabatan'],['sekbid_id','Sekbid'],['period_id','Periode'],['notes','Deskripsi'],['status','Status']],
      fields:[text('full_name','Nama lengkap',true),text('position','Jabatan',true),{key:'sekbid_id',label:'Sekbid',type:'relation',source:'Sekbid',value:'sekbid_id',labelKey:'name'}, {key:'period_id',label:'Periode',type:'relation',source:'Periods',value:'period_id',labelKey:'period_name'},text('phone','Nomor telepon',false,'tel'),text('email','Email',false,'email'),text('photo_file_id','Foto pengurus',false,'file'),active,text('notes','Deskripsi',false,'textarea')]
    },
    Sekbid: {
      title:'Sekbid', singular:'Seksi bidang', description:'Atur daftar seksi bidang dan penanggung jawabnya.', icon:'network', group:'Organisasi', id:'sekbid_id',
      columns:[['name','Nama bidang'],['leader_member_id','Ketua bidang'],['period_id','Periode'],['sort_order','Urutan'],['status','Status']],
      fields:[text('name','Nama sekbid',true),text('description','Deskripsi',false,'textarea'),{key:'leader_member_id',label:'Ketua sekbid',type:'relation',source:'Members',value:'member_id',labelKey:'full_name'}, {key:'period_id',label:'Periode',type:'relation',source:'Periods',value:'period_id',labelKey:'period_name'},text('sort_order','Urutan tampil',false,'number'),active]
    },
    Proker: {
      title:'Program Kerja', singular:'Program kerja / kegiatan', description:'Catat program, kegiatan, sasaran, pelaksana, anggaran, waktu, dan tempat.', icon:'target', group:'Program', id:'proker_id',
      columns:[['program_name','Program'],['activity_name','Kegiatan'],['target','Sasaran'],['executor','Pelaksana'],['budget','Anggaran'],['execution_time','Waktu'],['place','Tempat'],['status','Status']],
      fields:[text('program_name','Program',true),text('activity_name','Kegiatan',true),text('target','Sasaran'),text('executor','Pelaksana'),text('budget','Anggaran (Rp)',false,'number'),text('execution_time','Waktu pelaksanaan'),text('start_date','Tanggal mulai',false,'date'),text('end_date','Tanggal selesai',false,'date'),text('place','Tempat'),{key:'sekbid_id',label:'Sekbid pelaksana',type:'relation',source:'Sekbid',value:'sekbid_id',labelKey:'name'}, {key:'period_id',label:'Periode',type:'relation',source:'Periods',value:'period_id',labelKey:'period_name'}, {key:'status',label:'Status',type:'select',options:['Rencana','Persiapan','Berjalan','Selesai','Ditunda','Dibatalkan']},text('progress','Progres (%)',false,'number'),text('notes','Catatan',false,'textarea')]
    },
    Calendar: {
      title:'Kalender', singular:'Agenda', description:'Kelola agenda rapat, kegiatan, tenggat, dan jadwal organisasi.', icon:'calendar', group:'Program', id:'event_id',
      columns:[['title','Agenda'],['category','Kategori'],['start_datetime','Mulai'],['end_datetime','Selesai'],['place','Tempat'],['person_in_charge','Penanggung jawab'],['status','Status']],
      fields:[text('title','Nama agenda',true),{key:'category',label:'Kategori',type:'select',options:['Rapat','Kegiatan','Persiapan','Evaluasi','Lainnya']},text('start_datetime','Tanggal dan waktu mulai',true,'datetime-local'),text('end_datetime','Tanggal dan waktu selesai',false,'datetime-local'),text('place','Tempat'),text('person_in_charge','Penanggung jawab'),{key:'sekbid_id',label:'Sekbid',type:'relation',source:'Sekbid',value:'sekbid_id',labelKey:'name'}, {key:'proker_id',label:'Program kerja',type:'relation',source:'Proker',value:'proker_id',labelKey:'program_name'},text('description','Keterangan',false,'textarea'),status()]
    },
    Tasks: {
      title:'Tugas', singular:'Tugas', description:'Bagikan tanggung jawab, tenggat, dan pantau penyelesaian tugas.', icon:'check', group:'Program', id:'task_id',
      columns:[['title','Tugas'],['assigned_to_member_id','Ditugaskan kepada'],['assigned_to_sekbid_id','Sekbid'],['priority','Prioritas'],['deadline','Tenggat'],['status','Status']],
      fields:[text('title','Nama tugas',true),text('description','Deskripsi',false,'textarea'),{key:'assigned_to_member_id',label:'Pengurus',type:'relation',source:'Members',value:'member_id',labelKey:'full_name'},{key:'assigned_to_sekbid_id',label:'Sekbid',type:'relation',source:'Sekbid',value:'sekbid_id',labelKey:'name'},{key:'priority',label:'Prioritas',type:'select',options:['Rendah','Sedang','Tinggi','Mendesak']},text('start_date','Tanggal mulai',false,'date'),text('deadline','Tenggat',false,'date'),{key:'status',label:'Status',type:'select',options:['Belum Dikerjakan','Berjalan','Menunggu Pemeriksaan','Selesai','Dibatalkan']},{key:'proker_id',label:'Program kerja',type:'relation',source:'Proker',value:'proker_id',labelKey:'program_name'},text('attachment_file_id','ID lampiran')]
    },
    Meetings: {
      title:'Rapat', singular:'Rapat', description:'Kelola jadwal rapat, agenda, notulen, keputusan, dan tindak lanjut.', icon:'messages', group:'Kegiatan', id:'meeting_id',
      columns:[['title','Nama rapat'],['meeting_type','Jenis'],['meeting_date','Tanggal'],['place','Tempat'],['leader_member_id','Pimpinan'],['status','Status']],
      fields:[text('title','Nama rapat',true),{key:'meeting_type',label:'Jenis rapat',type:'select',options:['Koordinasi','Evaluasi','Persiapan','Pleno','Lainnya']},text('meeting_date','Tanggal',true,'date'),text('start_time','Waktu mulai',false,'time'),text('end_time','Waktu selesai',false,'time'),text('place','Tempat'),{key:'leader_member_id',label:'Pimpinan rapat',type:'relation',source:'Members',value:'member_id',labelKey:'full_name'},{key:'note_taker_member_id',label:'Notulis',type:'relation',source:'Members',value:'member_id',labelKey:'full_name'},text('agenda','Agenda pembahasan',false,'textarea'),text('discussion_result','Hasil pembahasan',false,'textarea'),text('decisions','Keputusan',false,'textarea'),text('follow_up','Tindak lanjut',false,'textarea'),status()]
    },
    Attendance: {
      title:'Presensi', singular:'Presensi', description:'Catat kehadiran pengurus pada rapat dan kegiatan.', icon:'clipboard', group:'Kegiatan', id:'attendance_id',
      columns:[['member_id','Nama pengurus'],['event_id','Kegiatan'],['attendance_date','Tanggal'],['checkin_time','Waktu'],['attendance_status','Kehadiran'],['notes','Keterangan']],
      fields:[{key:'member_id',label:'Pengurus',type:'relation',source:'Members',value:'member_id',labelKey:'full_name',required:true},text('event_id','ID agenda / kegiatan'),text('attendance_date','Tanggal',true,'date'),text('checkin_time','Waktu hadir',false,'time'),{key:'attendance_status',label:'Status kehadiran',type:'select',options:['Hadir','Izin','Sakit','Alpa','Terlambat']},text('notes','Keterangan',false,'textarea')]
    },
    Letters: {
      title:'Surat', singular:'Surat', description:'Kelola surat masuk dan keluar, nomor surat, persetujuan, dan arsip.', icon:'mail', group:'Administrasi', id:'letter_id',
      columns:[['letter_type','Jenis'],['letter_number','Nomor surat'],['letter_date','Tanggal'],['sender','Pengirim'],['recipient','Penerima'],['subject','Perihal'],['status','Status']],
      fields:[{key:'letter_type',label:'Jenis surat',type:'select',options:['Masuk','Keluar'],required:true},text('letter_number','Nomor surat'),text('letter_date','Tanggal surat',false,'date'),text('sender','Pengirim'),text('recipient','Penerima'),text('subject','Perihal',true),text('body','Isi / ringkasan',false,'textarea'),{key:'status',label:'Status',type:'select',options:['Draft','Menunggu Persetujuan','Disetujui','Dikirim','Diterima','Diarsipkan']},text('file_id','Lampiran surat',false,'file'),text('approved_by','ID penyetuju')]
    },
    Transactions: {
      title:'Keuangan', singular:'Transaksi', description:'Catat kas masuk, pengeluaran, kategori, anggaran, dan bukti transaksi.', icon:'wallet', group:'Administrasi', id:'transaction_id',
      columns:[['transaction_date','Tanggal'],['transaction_type','Jenis'],['category_id','Kategori'],['description','Keterangan'],['amount','Nominal'],['status','Status']],
      fields:[text('transaction_date','Tanggal transaksi',true,'date'),{key:'transaction_type',label:'Jenis transaksi',type:'select',options:['Masuk','Keluar'],required:true},text('category_id','ID kategori'),text('description','Keterangan',true),text('amount','Nominal (Rp)',true,'number'),text('proker_id','ID program kerja'),text('proof_file_id','Bukti transaksi',false,'file'),{key:'status',label:'Status',type:'select',options:['Dicatat','Menunggu Persetujuan','Disetujui','Ditolak','Void']}]
    },
    Inventory: {
      title:'Inventaris', singular:'Barang inventaris', description:'Data barang OSIM, kondisi, lokasi, jumlah, dan penanggung jawab.', icon:'package', group:'Administrasi', id:'inventory_id',
      columns:[['item_name','Nama barang'],['category','Kategori'],['quantity','Jumlah'],['unit','Satuan'],['condition','Kondisi'],['location','Lokasi'],['status','Status']],
      fields:[text('item_name','Nama barang',true),text('category','Kategori'),text('quantity','Jumlah',true,'number'),text('unit','Satuan'),{key:'condition',label:'Kondisi',type:'select',options:['Baik','Rusak Ringan','Rusak Berat','Perlu Pemeriksaan']},text('location','Lokasi'),{key:'responsible_member_id',label:'Penanggung jawab',type:'relation',source:'Members',value:'member_id',labelKey:'full_name'},active,text('notes','Catatan',false,'textarea')]
    },
    Documents: {
      title:'Dokumen', singular:'Dokumen', description:'Pustaka digital untuk SK, proposal, LPJ, panduan, template, dan arsip.', icon:'folder', group:'Administrasi', id:'document_id',
      columns:[['title','Nama dokumen'],['category','Kategori'],['file_type','Jenis file'],['upload_date','Tanggal unggah'],['access_level','Akses']],
      fields:[text('title','Nama dokumen',true),{key:'category',label:'Kategori',type:'select',options:['SK','Proposal','LPJ','Panduan','Template','Dokumentasi','Arsip Periode','Lainnya']},text('file_id','File dokumen',true,'file'),text('file_type','Jenis file'),text('upload_date','Tanggal unggah',false,'date'),{key:'owner_member_id',label:'Pemilik dokumen',type:'relation',source:'Members',value:'member_id',labelKey:'full_name'}, {key:'access_level',label:'Hak akses',type:'select',options:['private','members','admin'],required:true}, {key:'period_id',label:'Periode',type:'relation',source:'Periods',value:'period_id',labelKey:'period_name'},text('proker_id','ID program kerja'),text('description','Deskripsi',false,'textarea')]
    },
    Reports: {
      title:'Laporan', singular:'Laporan', description:'Susun laporan kegiatan, evaluasi, laporan keuangan, dan LPJ.', icon:'chart', group:'Administrasi', id:'report_id',
      columns:[['title','Nama laporan'],['report_type','Jenis'],['period_id','Periode'],['proker_id','Program kerja'],['approval_status','Status']],
      fields:[text('title','Nama laporan',true),{key:'report_type',label:'Jenis laporan',type:'select',options:['Laporan Kegiatan','LPJ','Laporan Bulanan','Laporan Keuangan','Evaluasi','Laporan Akhir Periode']},{key:'period_id',label:'Periode',type:'relation',source:'Periods',value:'period_id',labelKey:'period_name'},text('proker_id','ID program kerja'),text('summary','Ringkasan',false,'textarea'),text('results','Hasil kegiatan',false,'textarea'),text('recommendations','Evaluasi / rekomendasi',false,'textarea'),text('file_id','File laporan',false,'file'),{key:'approval_status',label:'Status pemeriksaan',type:'select',options:['Draft','Diperiksa','Disetujui','Perlu Revisi']}]
    },
    Announcements: {
      title:'Pengumuman', singular:'Pengumuman', description:'Bagikan informasi dan pengumuman internal kepada pengurus.', icon:'megaphone', group:'Kegiatan', id:'announcement_id',
      columns:[['title','Judul'],['audience','Ditujukan kepada'],['publish_at','Terbit'],['expire_at','Berakhir'],['status','Status']],
      fields:[text('title','Judul pengumuman',true),text('content','Isi pengumuman',true,'textarea'),{key:'audience',label:'Audiens',type:'select',options:['Semua Pengurus','Ketua dan Wakil','Sekretariat','Bendahara','Sekbid Tertentu']},text('publish_at','Tanggal terbit',false,'datetime-local'),text('expire_at','Tanggal berakhir',false,'datetime-local'),status()]
    },
    Member_Roles: {
      title:'Riwayat Jabatan', singular:'Riwayat jabatan', description:'Simpan riwayat jabatan pengurus dari satu periode ke periode berikutnya.', icon:'users', group:'Organisasi', id:'member_role_id',
      columns:[['member_id','Pengurus'],['role_name','Jabatan'],['sekbid_id','Sekbid'],['period_id','Periode'],['start_date','Mulai'],['end_date','Selesai'],['status','Status']],
      fields:[{key:'member_id',label:'Pengurus',type:'relation',source:'Members',value:'member_id',labelKey:'full_name',required:true},text('role_name','Jabatan',true),{key:'sekbid_id',label:'Sekbid',type:'relation',source:'Sekbid',value:'sekbid_id',labelKey:'name'},{key:'period_id',label:'Periode',type:'relation',source:'Periods',value:'period_id',labelKey:'period_name'},text('start_date','Tanggal mulai',false,'date'),text('end_date','Tanggal selesai',false,'date'),active]
    },
    Finance_Categories: {
      title:'Kategori Keuangan', singular:'Kategori', description:'Kelola kategori untuk pemasukan dan pengeluaran organisasi.', icon:'wallet', group:'Administrasi', id:'category_id',
      columns:[['category_name','Nama kategori'],['transaction_type','Jenis transaksi'],['description','Keterangan'],['status','Status']],
      fields:[text('category_name','Nama kategori',true),{key:'transaction_type',label:'Jenis transaksi',type:'select',options:['Masuk','Keluar','Keduanya']},text('description','Keterangan',false,'textarea'),active]
    },
    Inventory_Movements: {
      title:'Riwayat Mutasi', singular:'Mutasi inventaris', description:'Catat penambahan, pengurangan, dan perubahan kondisi barang.', icon:'package', group:'Administrasi', id:'movement_id',
      columns:[['inventory_id','Barang'],['movement_type','Jenis mutasi'],['quantity','Jumlah'],['movement_date','Tanggal'],['condition_after','Kondisi setelah'],['notes','Keterangan']],
      fields:[{key:'inventory_id',label:'Barang',type:'relation',source:'Inventory',value:'inventory_id',labelKey:'item_name',required:true},{key:'movement_type',label:'Jenis mutasi',type:'select',options:['Saldo Awal','Penambahan','Pengurangan','Penyesuaian','Rusak','Hilang','Perbaikan']},text('quantity','Jumlah',true,'number'),text('movement_date','Tanggal',true,'date'),{key:'condition_after',label:'Kondisi setelah',type:'select',options:['Baik','Rusak Ringan','Rusak Berat','Perlu Pemeriksaan']},text('notes','Keterangan',false,'textarea')]
    },
    Inventory_Loans: {
      title:'Peminjaman Inventaris', singular:'Peminjaman', description:'Catat peminjaman dan pengembalian barang milik organisasi.', icon:'package', group:'Administrasi', id:'loan_id',
      columns:[['inventory_id','Barang'],['borrower_member_id','Peminjam'],['quantity','Jumlah'],['borrow_date','Tanggal pinjam'],['due_date','Batas kembali'],['return_date','Tanggal kembali'],['status','Status']],
      fields:[{key:'inventory_id',label:'Barang',type:'relation',source:'Inventory',value:'inventory_id',labelKey:'item_name',required:true},{key:'borrower_member_id',label:'Peminjam',type:'relation',source:'Members',value:'member_id',labelKey:'full_name',required:true},text('quantity','Jumlah',true,'number'),text('borrow_date','Tanggal pinjam',true,'date'),text('due_date','Batas pengembalian',false,'date'),text('return_date','Tanggal dikembalikan',false,'date'),{key:'condition_out',label:'Kondisi saat dipinjam',type:'select',options:['Baik','Rusak Ringan','Rusak Berat']},{key:'condition_in',label:'Kondisi saat kembali',type:'select',options:['Baik','Rusak Ringan','Rusak Berat']},{key:'status',label:'Status',type:'select',options:['Dipinjam','Dikembalikan','Terlambat','Hilang']},text('notes','Catatan',false,'textarea')]
    },
    Periods: {
      title:'Periode Kepengurusan', singular:'Periode', description:'Kelola periode kepengurusan dan arsip sejarah organisasi.', icon:'calendar', group:'Sistem', id:'period_id',
      columns:[['period_name','Nama periode'],['start_date','Mulai'],['end_date','Selesai'],['is_active','Periode aktif'],['status','Status']],
      fields:[text('period_name','Nama periode',true),text('start_date','Tanggal mulai',true,'date'),text('end_date','Tanggal selesai',false,'date'),{key:'status',label:'Status',type:'select',options:['Aktif','Selesai','Arsip']},{key:'is_active',label:'Jadikan periode aktif',type:'select',options:['TRUE','FALSE']},text('notes','Catatan',false,'textarea')]
    }
  };
  window.OSIM_MODULES = modules;
  window.OSIM_NAV = [
    {group:'Utama',items:[{key:'dashboard',label:'Dashboard',icon:'grid'}]},
    {group:'Organisasi',items:[{key:'Members',label:'Pengurus',icon:'users'},{key:'Sekbid',label:'Sekbid',icon:'network'},{key:'Member_Roles',label:'Riwayat Jabatan',icon:'users'},{key:'Periods',label:'Periode',icon:'calendar'}]},
    {group:'Program',items:[{key:'Proker',label:'Program Kerja',icon:'target'},{key:'Calendar',label:'Kalender',icon:'calendar'},{key:'Tasks',label:'Tugas',icon:'check'}]},
    {group:'Kegiatan',items:[{key:'Meetings',label:'Rapat',icon:'messages'},{key:'Attendance',label:'Presensi',icon:'clipboard'},{key:'Announcements',label:'Pengumuman',icon:'megaphone'}]},
    {group:'Administrasi',items:[{key:'Letters',label:'Surat',icon:'mail'},{key:'Transactions',label:'Keuangan',icon:'wallet'},{key:'Finance_Categories',label:'Kategori Keuangan',icon:'wallet'},{key:'Inventory',label:'Inventaris',icon:'package'},{key:'Inventory_Loans',label:'Peminjaman Inventaris',icon:'package'},{key:'Inventory_Movements',label:'Riwayat Mutasi',icon:'package'},{key:'Documents',label:'Dokumen',icon:'folder'},{key:'Reports',label:'Laporan',icon:'chart'}]},
    {group:'Sistem',items:[{key:'Users',label:'Manajemen Akun',icon:'userCog'},{key:'Settings',label:'Pengaturan',icon:'settings'}]}
  ];
})();
