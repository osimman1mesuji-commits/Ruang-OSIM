/**
 * OSIM Workspace — Google Apps Script API
 * Deploy as Web App: Execute as Me; access: Anyone.
 * Bind this project to the OSIM_DATABASE Google Spreadsheet.
 */
const APP = {
  name: 'OSIM Workspace',
  superAdminUsername: 'admin_OSIM_irfan(^_^)',
  sessionTtlMs: 8 * 60 * 60 * 1000,
  passwordRounds: 12000,
  maxUploadBytes: 4 * 1024 * 1024,
  rootFolderName: 'OSIM Workspace Files'
};

const SCHEMA = {
  Users: ['user_id','username','display_name','member_id','role_id','status','password_hash','password_salt','must_change_password','created_at','updated_at','last_login_at','is_archived'],
  Roles: ['role_id','role_name','description','is_system_role','status','created_at','updated_at','is_archived'],
  Permissions: ['permission_id','role_id','module','can_view','can_add','can_edit','can_archive','can_approve','created_at','updated_at','is_archived'],
  Periods: ['period_id','period_name','start_date','end_date','status','is_active','notes','created_at','updated_at','is_archived'],
  Settings: ['setting_key','setting_value','value_type','description','updated_at','updated_by','is_archived'],
  Members: ['member_id','full_name','position','sekbid_id','period_id','phone','email','photo_file_id','status','notes','created_at','updated_at','is_archived','photo_thumbnail_file_id'],
  Sekbid: ['sekbid_id','name','description','leader_member_id','period_id','sort_order','status','created_at','updated_at','is_archived'],
  Member_Roles: ['member_role_id','member_id','role_name','sekbid_id','period_id','start_date','end_date','status','created_at','updated_at','is_archived'],
  Proker: ['proker_id','program_name','activity_name','target','executor','budget','execution_time','start_date','end_date','place','sekbid_id','period_id','status','progress','notes','created_at','updated_at','is_archived'],
  Calendar: ['event_id','title','category','start_datetime','end_datetime','place','person_in_charge','sekbid_id','proker_id','description','status','created_at','updated_at','is_archived'],
  Tasks: ['task_id','title','description','assigned_to_member_id','assigned_to_sekbid_id','created_by','priority','start_date','deadline','status','proker_id','attachment_file_id','created_at','updated_at','is_archived'],
  Meetings: ['meeting_id','title','meeting_type','meeting_date','start_time','end_time','place','leader_member_id','note_taker_member_id','agenda','discussion_result','decisions','follow_up','status','created_at','updated_at','is_archived'],
  Attendance: ['attendance_id','event_id','member_id','attendance_date','checkin_time','attendance_status','notes','recorded_by','created_at','updated_at','is_archived'],
  Announcements: ['announcement_id','title','content','audience','publish_at','expire_at','created_by','status','created_at','updated_at','is_archived'],
  Letters: ['letter_id','letter_type','letter_number','letter_date','sender','recipient','subject','body','status','file_id','created_by','approved_by','created_at','updated_at','is_archived'],
  Documents: ['document_id','title','category','file_id','file_type','upload_date','owner_member_id','access_level','period_id','proker_id','description','created_at','updated_at','is_archived'],
  Reports: ['report_id','title','report_type','period_id','proker_id','author_member_id','summary','results','recommendations','file_id','approval_status','created_at','updated_at','is_archived'],
  Transactions: ['transaction_id','transaction_date','transaction_type','category_id','description','amount','proker_id','proof_file_id','recorded_by','approved_by','status','created_at','updated_at','is_archived'],
  Finance_Categories: ['category_id','category_name','transaction_type','description','status','created_at','updated_at','is_archived'],
  Inventory: ['inventory_id','item_name','category','quantity','unit','condition','location','responsible_member_id','status','notes','created_at','updated_at','is_archived'],
  Inventory_Movements: ['movement_id','inventory_id','movement_type','quantity','movement_date','condition_after','notes','recorded_by','created_at','updated_at','is_archived'],
  Inventory_Loans: ['loan_id','inventory_id','borrower_member_id','quantity','borrow_date','due_date','return_date','condition_out','condition_in','status','notes','recorded_by','created_at','updated_at','is_archived'],
  Page_Config: ['page_key','label','nav_group','icon','description','is_visible','sort_order','required_permission','status','updated_at','updated_by','is_archived'],
  Field_Config: ['field_id','module','field_key','label','field_type','required','options_json','default_value','sort_order','is_visible','status','created_at','updated_at','is_archived'],
  Field_Values: ['value_id','module','record_id','field_id','field_value','updated_at','updated_by','is_archived'],
  Lookup_Options: ['option_id','lookup_group','option_value','sort_order','status','created_at','updated_at','is_archived'],
  File_Registry: ['file_id','file_name','mime_type','size_bytes','drive_file_id','uploaded_by','uploaded_at','access_level','is_archived'],
  Activity_Log: ['log_id','actor_user_id','actor_username','action','module','record_id','summary','timestamp','ip_hint'],
  Backup_Log: ['backup_id','backup_type','file_id','created_by','created_at','status','notes']
};

const PAGE_KEYS = ['Members','Sekbid','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Transactions','Inventory','Documents','Reports','Announcements','Users','Settings'];
const ROLE_DEFS = [
  ['super_admin','Super Admin','Akses penuh seluruh sistem.'],
  ['advisor','Pembina','Pemantauan dan persetujuan sesuai izin.'],
  ['chair','Ketua OSIM','Koordinasi dan pengelolaan organisasi.'],
  ['vice_chair','Wakil Ketua','Koordinasi dan pemantauan kegiatan.'],
  ['secretary','Sekretaris','Administrasi organisasi dan arsip.'],
  ['treasurer','Bendahara','Pengelolaan keuangan organisasi.'],
  ['sekbid_lead','Ketua Sekbid','Pengelolaan kegiatan bidang.'],
  ['member','Anggota','Akses terbatas untuk tugas dan informasi.']
];

function doGet(e) {
  const action = e && e.parameter ? e.parameter.action : '';
  if (action === 'health' || !action) {
    return json_({ ok: true, app: APP.name, status: 'online', timestamp: new Date().toISOString() });
  }
  return json_({ ok: false, error: 'Gunakan POST untuk operasi API.' });
}

function doPost(e) {
  try {
    const req = parseRequest_(e);
    const action = String(req.action || '');
    const dispatch = function () {
      let result;
      switch (action) {
        case 'setupStatus': result = setupStatus_(); break;
        case 'bootstrap': result = bootstrap_(req); break;
        case 'login': result = login_(req); break;
        case 'logout': result = logout_(req); break;
        case 'me': result = me_(req); break;
        case 'changePassword': result = changePassword_(req); break;
        case 'list': result = listRecords_(req); break;
        case 'save': result = saveRecord_(req); break;
        case 'saveManyProker': result = saveManyProker_(req); break;
        case 'archive': result = archiveRecord_(req); break;
        case 'createAccount': result = createAccount_(req); break;
        case 'setUserPassword': result = setUserPassword_(req); break;
        case 'permissionSave': result = permissionSave_(req); break;
        case 'settingsSave': result = settingsSave_(req); break;
        case 'summary': result = dashboardSummary_(req); break;
        case 'uploadFile': result = uploadFile_(req); break;
        case 'downloadFile': result = downloadFile_(req); break;
        case 'backup': result = backup_(req); break;
        default: throw new Error('Aksi API tidak dikenal.');
      }
      return result;
    };
    const mutating = ['bootstrap','changePassword','save','saveManyProker','archive','createAccount','setUserPassword','permissionSave','settingsSave','uploadFile','backup'].indexOf(action)>=0;
    const result = mutating ? withScriptLock_(dispatch) : dispatch();
    return json_({ ok: true, data: result });
  } catch (err) {
    return json_({ ok: false, error: safeError_(err) });
  }
}

/** Run once from the bound Apps Script editor to create all database tabs. */
function setupDatabase() {
  const ss = getDb_();
  Object.keys(SCHEMA).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = SCHEMA[name];
    const current = sh.getRange(1, 1, 1, Math.max(headers.length, sh.getLastColumn() || 1)).getValues()[0];
    const hasHeader = current.some(function (v) { return String(v || '').trim() !== ''; });
    if (!hasHeader) sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setBackground('#2D7D78').setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true);
    sh.autoResizeColumns(1, headers.length);
  });
  ensureMembersThumbnailColumn_();
  getOrCreateThumbnailFolder_();
  seedDefaults_();
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PASSWORD_PEPPER')) props.setProperty('PASSWORD_PEPPER', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('Database siap: ' + ss.getUrl());
  return 'Database siap. Jalankan generateBootstrapKey() untuk membuat kunci pembuatan Super Admin pertama.';
}

/** Run once on an existing database; preserves all Members values and permissions. */
function migrateMemberPhotoThumbnails() {
  ensureMembersThumbnailColumn_();
  getOrCreateThumbnailFolder_();
  return 'Migrasi foto pengurus selesai. Kolom opsional dan folder Thumbnails siap.';
}

/** Run manually once after setupDatabase(); copy the key from Execution log. */
function generateBootstrapKey() {
  if (findUserByUsername_(APP.superAdminUsername)) throw new Error('Super Admin awal sudah dibuat.');
  const raw = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const expires = Date.now() + 30 * 60 * 1000;
  PropertiesService.getScriptProperties().setProperties({
    BOOTSTRAP_KEY_HASH: digest_(raw),
    BOOTSTRAP_KEY_EXPIRES: String(expires)
  });
  Logger.log('KUNCI BOOTSTRAP (berlaku 30 menit, hanya sekali): ' + raw);
  return raw;
}

function seedDefaults_() {
  const now = new Date().toISOString();
  const roles = readRows_('Roles');
  ROLE_DEFS.forEach(function (r) {
    if (!roles.some(function (x) { return x.role_id === r[0]; })) {
      appendObject_('Roles', { role_id:r[0], role_name:r[1], description:r[2], is_system_role:'TRUE', status:'active', created_at:now, updated_at:now, is_archived:'FALSE' });
    }
  });
  const modules = ['dashboard','Members','Sekbid','Member_Roles','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Transactions','Finance_Categories','Inventory','Inventory_Movements','Inventory_Loans','Documents','Reports','Announcements','Users','Settings','Roles','Permissions','Periods'];
  const existing = readRows_('Permissions');
  ROLE_DEFS.forEach(function (role) {
    modules.forEach(function (module) {
      if (existing.some(function (p) { return p.role_id === role[0] && p.module === module; })) return;
      const p = defaultPermission_(role[0], module);
      appendObject_('Permissions', { permission_id:Utilities.getUuid(), role_id:role[0], module:module, can_view:p.view, can_add:p.add, can_edit:p.edit, can_archive:p.archive, can_approve:p.approve, created_at:now, updated_at:now, is_archived:'FALSE' });
    });
  });
  const settings = readRows_('Settings');
  const defaults = [
    ['app_name','OSIM Workspace','text','Nama aplikasi'],
    ['organization_name','OSIM','text','Nama organisasi'],
    ['school_name','','text','Nama madrasah/sekolah'],
    ['timezone','Asia/Jakarta','text','Zona waktu'],
    ['locale','id-ID','text','Bahasa aplikasi'],
    ['currency','IDR','text','Mata uang'],
    ['theme','system','text','Tema awal'],
    ['active_period_id','','text','ID periode aktif']
  ];
  defaults.forEach(function (s) {
    if (!settings.some(function (x) { return x.setting_key === s[0]; })) appendObject_('Settings', { setting_key:s[0], setting_value:s[1], value_type:s[2], description:s[3], updated_at:now, updated_by:'system', is_archived:'FALSE' });
  });
  const pages = readRows_('Page_Config');
  const pageInfo = [
    ['Members','Pengurus','Organisasi','users','Data pengurus'],['Sekbid','Sekbid','Organisasi','network','Seksi bidang'],['Member_Roles','Riwayat Jabatan','Organisasi','users','Riwayat jabatan pengurus'],['Periods','Periode','Organisasi','calendar','Periode kepengurusan'],
    ['Proker','Program Kerja','Program','target','Program kerja dan kegiatan'],['Calendar','Kalender','Program','calendar','Agenda organisasi'],
    ['Tasks','Tugas','Program','check-square','Penugasan'],['Meetings','Rapat','Kegiatan','messages-square','Rapat dan notulen'],
    ['Attendance','Presensi','Kegiatan','clipboard-check','Presensi kegiatan'],['Letters','Surat','Administrasi','mail','Surat masuk dan keluar'],
    ['Transactions','Keuangan','Administrasi','wallet','Pencatatan keuangan'],['Finance_Categories','Kategori Keuangan','Administrasi','wallet','Kategori pemasukan dan pengeluaran'],['Inventory','Inventaris','Administrasi','package','Data barang'],['Inventory_Loans','Peminjaman Inventaris','Administrasi','package','Peminjaman dan pengembalian barang'],['Inventory_Movements','Riwayat Mutasi','Administrasi','package','Riwayat perubahan inventaris'],
    ['Documents','Dokumen','Administrasi','folder','Arsip digital'],['Reports','Laporan','Administrasi','file-chart','Laporan dan LPJ'],
    ['Announcements','Pengumuman','Kegiatan','megaphone','Pengumuman internal'],['Users','Manajemen Akun','Sistem','user-cog','Akun dan hak akses'],
    ['Settings','Pengaturan','Sistem','settings','Identitas dan konfigurasi']
  ];
  pageInfo.forEach(function (p, i) {
    if (!pages.some(function (x) { return x.page_key === p[0]; })) appendObject_('Page_Config', { page_key:p[0], label:p[1], nav_group:p[2], icon:p[3], description:p[4], is_visible:'TRUE', sort_order:i+1, required_permission:p[0], status:'active', updated_at:now, updated_by:'system', is_archived:'FALSE' });
  });
}

function defaultPermission_(role, module) {
  const privateSystem = ['Users','Settings','Roles','Permissions','Field_Config','Field_Values','Activity_Log','Backup_Log'];
  const operational = ['dashboard','Members','Sekbid','Member_Roles','Periods','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Transactions','Finance_Categories','Inventory','Inventory_Movements','Inventory_Loans','Documents','Reports','Announcements'];
  if (role === 'super_admin') return {view:'TRUE',add:'TRUE',edit:'TRUE',archive:'TRUE',approve:'TRUE'};
  if (privateSystem.indexOf(module) >= 0) return {view:'FALSE',add:'FALSE',edit:'FALSE',archive:'FALSE',approve:'FALSE'};
  if (role === 'advisor') return {view:operational.indexOf(module)>=0?'TRUE':'FALSE',add:'FALSE',edit:'FALSE',archive:'FALSE',approve:['Proker','Letters','Reports','Transactions'].indexOf(module)>=0?'TRUE':'FALSE'};
  if (role === 'chair') return {view:operational.indexOf(module)>=0?'TRUE':'FALSE',add:module!=='dashboard'?'TRUE':'FALSE',edit:module!=='dashboard'?'TRUE':'FALSE',archive:module!=='dashboard'?'TRUE':'FALSE',approve:'TRUE'};
  if (role === 'vice_chair') return {view:operational.indexOf(module)>=0?'TRUE':'FALSE',add:['Proker','Calendar','Tasks','Meetings','Attendance','Announcements'].indexOf(module)>=0?'TRUE':'FALSE',edit:['Proker','Calendar','Tasks','Meetings','Attendance','Announcements'].indexOf(module)>=0?'TRUE':'FALSE',archive:'FALSE',approve:'FALSE'};
  if (role === 'secretary') return {view:operational.indexOf(module)>=0?'TRUE':'FALSE',add:['Members','Sekbid','Member_Roles','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Documents','Reports','Announcements'].indexOf(module)>=0?'TRUE':'FALSE',edit:['Members','Sekbid','Member_Roles','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Documents','Reports','Announcements'].indexOf(module)>=0?'TRUE':'FALSE',archive:['Members','Sekbid','Member_Roles','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Documents','Reports','Announcements'].indexOf(module)>=0?'TRUE':'FALSE',approve:'FALSE'};
  if (role === 'treasurer') return {view:['dashboard','Proker','Calendar','Transactions','Finance_Categories','Inventory','Inventory_Loans','Inventory_Movements','Documents','Reports'].indexOf(module)>=0?'TRUE':'FALSE',add:['Transactions','Finance_Categories','Inventory_Loans','Inventory_Movements'].indexOf(module)>=0?'TRUE':'FALSE',edit:['Transactions','Finance_Categories','Inventory_Loans','Inventory_Movements'].indexOf(module)>=0?'TRUE':'FALSE',archive:'FALSE',approve:['Transactions'].indexOf(module)>=0?'TRUE':'FALSE'};
  if (role === 'sekbid_lead') return {view:['dashboard','Proker','Calendar','Tasks','Meetings','Attendance','Inventory','Inventory_Loans','Documents','Reports','Announcements'].indexOf(module)>=0?'TRUE':'FALSE',add:['Proker','Calendar','Tasks','Meetings','Attendance'].indexOf(module)>=0?'TRUE':'FALSE',edit:['Proker','Calendar','Tasks','Meetings','Attendance'].indexOf(module)>=0?'TRUE':'FALSE',archive:'FALSE',approve:'FALSE'};
  return {view:['dashboard','Proker','Calendar','Tasks','Meetings','Attendance','Documents','Announcements'].indexOf(module)>=0?'TRUE':'FALSE',add:'FALSE',edit:'FALSE',archive:'FALSE',approve:'FALSE'};
}

function setupStatus_() {
  const exists = !!getDb_().getSheetByName('Users');
  const admin = findUserByUsername_(APP.superAdminUsername);
  return { database_ready:exists, admin_created:!!admin, super_admin_username:APP.superAdminUsername };
}

function bootstrap_(req) {
  if (!getDb_().getSheetByName('Users')) throw new Error('Database belum dibuat. Jalankan setupDatabase() terlebih dahulu.');
  if (findUserByUsername_(APP.superAdminUsername)) throw new Error('Super Admin awal sudah dibuat.');
  const props = PropertiesService.getScriptProperties();
  const expected = props.getProperty('BOOTSTRAP_KEY_HASH');
  const expiry = Number(props.getProperty('BOOTSTRAP_KEY_EXPIRES') || 0);
  if (!expected || Date.now() > expiry || digest_(String(req.bootstrap_key || '')) !== expected) throw new Error('Kunci bootstrap salah atau kedaluwarsa. Buat kunci baru dari Apps Script.');
  const password = String(req.password || '');
  if (password.length < 12) throw new Error('Password minimal 12 karakter.');
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const now = new Date().toISOString();
  const user = { user_id:Utilities.getUuid(), username:APP.superAdminUsername, display_name:'Super Admin', member_id:'', role_id:'super_admin', status:'active', password_hash:hashPassword_(password,salt), password_salt:salt, must_change_password:'FALSE', created_at:now, updated_at:now, last_login_at:now, is_archived:'FALSE' };
  appendObject_('Users', user);
  props.deleteProperty('BOOTSTRAP_KEY_HASH'); props.deleteProperty('BOOTSTRAP_KEY_EXPIRES');
  return createSession_(user);
}

function login_(req) {
  const username = String(req.username || '').trim();
  const password = String(req.password || '');
  checkLoginLock_(username);
  const user = findUserByUsername_(username);
  if (!user || String(user.status).toLowerCase() !== 'active' || String(user.is_archived).toLowerCase() === 'true' || hashPassword_(password, user.password_salt || '') !== user.password_hash) {
    recordLoginFailure_(username);
    throw new Error('Username atau password tidak sesuai.');
  }
  clearLoginFailures_(username);
  updateById_('Users','user_id',user.user_id,{last_login_at:new Date().toISOString(),updated_at:new Date().toISOString()});
  return createSession_(user);
}
function loginAttemptKey_(username) { return 'LOGIN_FAIL_' + digest_(String(username||'').toLowerCase()); }
function checkLoginLock_(username) {
  const raw=PropertiesService.getScriptProperties().getProperty(loginAttemptKey_(username));
  if(!raw)return;
  const state=JSON.parse(raw);
  if(Date.now()<Number(state.lock_until||0)) throw new Error('Terlalu banyak percobaan login. Coba lagi setelah 15 menit.');
  if(Date.now()>Number(state.window_start||0)+15*60*1000) PropertiesService.getScriptProperties().deleteProperty(loginAttemptKey_(username));
}
function recordLoginFailure_(username) {
  const props=PropertiesService.getScriptProperties(); const key=loginAttemptKey_(username); const raw=props.getProperty(key); const now=Date.now();
  let state=raw?JSON.parse(raw):{count:0,window_start:now,lock_until:0};
  if(now>Number(state.window_start||0)+15*60*1000) state={count:0,window_start:now,lock_until:0};
  state.count=Number(state.count||0)+1; if(state.count>=7) state.lock_until=now+15*60*1000;
  props.setProperty(key,JSON.stringify(state));
}
function clearLoginFailures_(username) { PropertiesService.getScriptProperties().deleteProperty(loginAttemptKey_(username)); }

function createSession_(user) {
  cleanupSessions_();
  const token = Utilities.getUuid().replace(/-/g,'') + Utilities.getUuid().replace(/-/g,'');
  const expires = Date.now() + APP.sessionTtlMs;
  PropertiesService.getScriptProperties().setProperty('SESSION_' + digest_(token), JSON.stringify({ user_id:user.user_id, expires_at:expires }));
  return { token:token, expires_at:expires, user:safeUser_(user) };
}

function cleanupSessions_() {
  const props=PropertiesService.getScriptProperties(); const all=props.getProperties();
  Object.keys(all).forEach(function(k){if(k.indexOf('SESSION_')===0){try{const s=JSON.parse(all[k]);if(Date.now()>Number(s.expires_at||0))props.deleteProperty(k);}catch(_){props.deleteProperty(k);}}});
}

function auth_(token) {
  if (!token) throw new Error('Sesi tidak ditemukan. Silakan login kembali.');
  const props = PropertiesService.getScriptProperties();
  const key = 'SESSION_' + digest_(String(token));
  const raw = props.getProperty(key);
  if (!raw) throw new Error('Sesi tidak valid atau telah berakhir.');
  const session = JSON.parse(raw);
  if (Date.now() > Number(session.expires_at)) { props.deleteProperty(key); throw new Error('Sesi telah berakhir. Silakan login kembali.'); }
  const user = findById_('Users','user_id',session.user_id);
  if (!user || String(user.status).toLowerCase() !== 'active') throw new Error('Akun tidak aktif.');
  return { user:user, key:key };
}

function me_(req) { const a = auth_(req.token); return { user:safeUser_(a.user), permissions:getUserPermissions_(a.user) }; }
function logout_(req) { if (req.token) PropertiesService.getScriptProperties().deleteProperty('SESSION_' + digest_(String(req.token))); return { logged_out:true }; }

function changePassword_(req) {
  const a = auth_(req.token); const oldPass=String(req.old_password||''); const newPass=String(req.new_password||'');
  if (newPass.length < 12) throw new Error('Password baru minimal 12 karakter.');
  if (hashPassword_(oldPass,a.user.password_salt) !== a.user.password_hash) throw new Error('Password lama tidak sesuai.');
  const salt=Utilities.getUuid()+Utilities.getUuid();
  updateById_('Users','user_id',a.user.user_id,{password_hash:hashPassword_(newPass,salt),password_salt:salt,must_change_password:'FALSE',updated_at:new Date().toISOString()});
  return {changed:true};
}

function listRecords_(req) {
  const a=auth_(req.token); const entity=String(req.entity||''); ensureEntity_(entity);
  if (['Users','Roles','Permissions','Settings','Field_Values','Activity_Log','Backup_Log'].indexOf(entity)>=0 && a.user.role_id!=='super_admin') throw new Error('Data sistem hanya dapat diakses Super Admin.');
  if (entity === 'Field_Config') { /* Field definitions are visible only for modules the user may view. */ }
  else requirePermission_(a.user,entity,'can_view');
  let rows=readRows_(entity);
  if (entity === 'Field_Config') rows = rows.filter(function(f){ return can_(a.user,String(f.module||''),'can_view'); });
  rows = rows.filter(function(r){return String(r.is_archived).toLowerCase()!=='true';});
  const q=String(req.q||'').toLowerCase().trim();
  const filtered=q?rows.filter(function(r){return Object.keys(r).some(function(k){return String(r[k]===null?'':r[k]).toLowerCase().indexOf(q)>=0;});}):rows;
  const limit=Math.min(Math.max(Number(req.limit)||100,1),500); const offset=Math.max(Number(req.offset)||0,0);
  const page=filtered.slice(offset,offset+limit).map(function(r){return stripSecrets_(r);});
  const custom=customFieldsFor_(entity,page);
  page.forEach(function(r){r.custom_fields=custom[r[primaryKey_(entity)]]||{};});
  return {items:page,total:filtered.length,limit:limit,offset:offset,has_more:offset+limit<filtered.length};
}

function saveRecord_(req) {
  const a=auth_(req.token); const entity=String(req.entity||''); ensureEntity_(entity);
  const data=req.data||{}; const idKey=primaryKey_(entity); const id=String(data[idKey]||'');
  requirePermission_(a.user,entity,id?'can_edit':'can_add');
  if (entity==='Users'||entity==='Roles'||entity==='Permissions') throw new Error('Data akun dan hak akses hanya dikelola melalui menu khusus.');
  const headers=SCHEMA[entity]; const clean={};
  headers.forEach(function(h){ if (Object.prototype.hasOwnProperty.call(data,h) && ['created_at','updated_at','is_archived'].indexOf(h)<0) clean[h]=safeCell_(data[h]); });
  const existingRecord=id?findById_(entity,idKey,id):null;
  const candidate=Object.assign({},existingRecord||{},clean);
  validateRecord_(entity,candidate);
  if(data.custom_fields && typeof data.custom_fields==='object') validateCustomFields_(entity,id,data.custom_fields);
  const now=new Date().toISOString();
  if (!id) clean[idKey]=Utilities.getUuid();
  clean.updated_at=now; if(!id) clean.created_at=now;
  if (headers.indexOf('is_archived')>=0) clean.is_archived='FALSE';
  const saved=upsertObject_(entity,idKey,clean);
  if (data.custom_fields && typeof data.custom_fields==='object') saveCustomFields_(entity,saved[idKey],data.custom_fields,a.user);
  audit_(a.user,id?'edit':'add',entity,saved[idKey],'Data diperbarui.');
  return stripSecrets_(saved);
}

function saveManyProker_(req) {
  const a=auth_(req.token);
  requirePermission_(a.user,'Proker','can_add');
  const records=req.records;
  if(!Array.isArray(records)||!records.length) throw new Error('Tambahkan setidaknya satu kegiatan.');
  if(records.length>100) throw new Error('Maksimal 100 kegiatan per batch.');
  const now=new Date().toISOString();
  const prepared=records.map(function(data,index) {
    if(!data||typeof data!=='object'||Array.isArray(data)) throw new Error('Data kegiatan ke-'+(index+1)+' tidak valid.');
    if(String(data.proker_id||'').trim()) throw new Error('Batch hanya dapat menambahkan Proker baru.');
    const clean={};
    SCHEMA.Proker.forEach(function(key) {
      if(Object.prototype.hasOwnProperty.call(data,key)&&['proker_id','created_at','updated_at','is_archived'].indexOf(key)<0) clean[key]=safeCell_(data[key]);
    });
    validateRecord_('Proker',clean);
    clean.proker_id=Utilities.getUuid();
    clean.created_at=now;
    clean.updated_at=now;
    clean.is_archived='FALSE';
    return clean;
  });
  appendObjects_('Proker',prepared);
  try {
    appendObjects_('Activity_Log',prepared.map(function(record) {
      return {log_id:Utilities.getUuid(),actor_user_id:a.user.user_id,actor_username:a.user.username,action:'add',module:'Proker',record_id:record.proker_id,summary:'Data ditambahkan melalui input massal.',timestamp:now,ip_hint:''};
    }));
  } catch(error) {
    Logger.log('Data Proker batch tersimpan, tetapi audit log gagal: '+String(error&&error.message||error));
    return {items:prepared.map(stripSecrets_),warning:'Data tersimpan, tetapi pencatatan audit gagal. Hubungi administrator sebelum mengulangi batch.'};
  }
  return {items:prepared.map(stripSecrets_)};
}

function archiveRecord_(req) {
  const a=auth_(req.token); const entity=String(req.entity||''); ensureEntity_(entity); requirePermission_(a.user,entity,'can_archive');
  if (['Users','Roles','Permissions','Activity_Log','Backup_Log'].indexOf(entity)>=0) throw new Error('Data sistem ini tidak dapat diarsipkan dari menu umum.');
  const idKey=primaryKey_(entity); const id=String(req.id||''); if(!id) throw new Error('ID data tidak ditemukan.');
  const row=findById_(entity,idKey,id); if(!row) throw new Error('Data tidak ditemukan.');
  const patch={is_archived:'TRUE',updated_at:new Date().toISOString()}; if (SCHEMA[entity].indexOf('status')>=0) patch.status='archived';
  updateById_(entity,idKey,id,patch); audit_(a.user,'archive',entity,id,'Data diarsipkan.');
  return {archived:true,id:id};
}

function createAccount_(req) {
  const a=auth_(req.token); if(a.user.role_id!=='super_admin') throw new Error('Hanya Super Admin yang dapat membuat akun.');
  const username=String(req.username||'').trim(); const password=String(req.password||''); const role=String(req.role_id||'member');
  if(!username || username.length<3) throw new Error('Username minimal 3 karakter.');
  if(username===APP.superAdminUsername) throw new Error('Username tersebut dicadangkan untuk Super Admin utama.');
  if(findUserByUsername_(username)) throw new Error('Username sudah digunakan.');
  if(password.length<12) throw new Error('Password awal minimal 12 karakter.');
  if(role==='super_admin') throw new Error('Hak akses Super Admin tidak dapat diubah.');
  if(!findById_('Roles','role_id',role)) throw new Error('Role tidak ditemukan.');
  const salt=Utilities.getUuid()+Utilities.getUuid(); const now=new Date().toISOString();
  const user={user_id:Utilities.getUuid(),username:username,display_name:String(req.display_name||username),member_id:String(req.member_id||''),role_id:role,status:'active',password_hash:hashPassword_(password,salt),password_salt:salt,must_change_password:'TRUE',created_at:now,updated_at:now,last_login_at:'',is_archived:'FALSE'};
  appendObject_('Users',user); audit_(a.user,'create_account','Users',user.user_id,'Akun dibuat: '+username);
  return safeUser_(user);
}

function setUserPassword_(req) {
  const a=auth_(req.token); if(a.user.role_id!=='super_admin') throw new Error('Hanya Super Admin yang dapat mengatur ulang akun.');
  const user=findById_('Users','user_id',String(req.user_id||'')); if(!user) throw new Error('Akun tidak ditemukan.');
  const password=String(req.password||''); if(password.length<12) throw new Error('Password minimal 12 karakter.');
  const salt=Utilities.getUuid()+Utilities.getUuid(); updateById_('Users','user_id',user.user_id,{password_hash:hashPassword_(password,salt),password_salt:salt,must_change_password:'TRUE',updated_at:new Date().toISOString()});
  audit_(a.user,'reset_password','Users',user.user_id,'Password akun diatur ulang.'); return {updated:true};
}

function permissionSave_(req) {
  const a=auth_(req.token); if(a.user.role_id!=='super_admin') throw new Error('Hanya Super Admin yang dapat mengubah hak akses.');
  const role=String(req.role_id||''); const module=String(req.module||'');
  if(role==='super_admin') throw new Error('Hak akses Super Admin tidak dapat diubah.');
  if(!findById_('Roles','role_id',role)) throw new Error('Role tidak ditemukan.');
  const restricted=['Users','Settings','Roles','Permissions','Field_Config','Field_Values','Activity_Log','Backup_Log'];
  if(restricted.indexOf(module)>=0) throw new Error('Izin untuk modul sistem terlindungi tidak dapat diberikan.');
  if(module!=='dashboard' && !Object.prototype.hasOwnProperty.call(SCHEMA,module)) throw new Error('Modul tidak valid.');
  const existing=readRows_('Permissions').find(function(p){return p.role_id===role&&p.module===module;});
  const patch={role_id:role,module:module,can_view:req.can_view?'TRUE':'FALSE',can_add:req.can_add?'TRUE':'FALSE',can_edit:req.can_edit?'TRUE':'FALSE',can_archive:req.can_archive?'TRUE':'FALSE',can_approve:req.can_approve?'TRUE':'FALSE',updated_at:new Date().toISOString(),is_archived:'FALSE'};
  if(existing) updateById_('Permissions','permission_id',existing.permission_id,patch); else {patch.permission_id=Utilities.getUuid();patch.created_at=new Date().toISOString();appendObject_('Permissions',patch);}
  audit_(a.user,'permission_update','Permissions',role+':'+module,'Hak akses diperbarui.'); return {saved:true};
}

function settingsSave_(req) {
  const a=auth_(req.token); if(a.user.role_id!=='super_admin') throw new Error('Hanya Super Admin yang dapat mengubah pengaturan global.');
  const key=String(req.key||'').trim(); if(!/^[a-z0-9_]{2,60}$/.test(key)) throw new Error('Kunci pengaturan tidak valid.');
  const value=safeCell_(req.value); const rows=readRows_('Settings'); const found=rows.find(function(r){return r.setting_key===key;});
  const patch={setting_key:key,setting_value:value,value_type:String(req.value_type||'text'),description:String(req.description||''),updated_at:new Date().toISOString(),updated_by:a.user.user_id,is_archived:'FALSE'};
  if(found) updateById_('Settings','setting_key',key,patch); else appendObject_('Settings',patch);
  audit_(a.user,'settings_update','Settings',key,'Pengaturan diperbarui.'); return {saved:true};
}

function dashboardSummary_(req) {
  const a=auth_(req.token); const out={};
  const readable=['Members','Sekbid','Proker','Tasks','Calendar','Meetings','Attendance','Letters','Transactions','Inventory','Documents','Reports'];
  readable.forEach(function(entity){ if(can_(a.user,entity,'can_view')) out[entity]=readRows_(entity).filter(function(r){return String(r.is_archived).toLowerCase()!=='true';}).length; });
  if(can_(a.user,'Transactions','can_view')) {
    const tx=readRows_('Transactions').filter(function(r){return String(r.is_archived).toLowerCase()!=='true'&&String(r.status).toLowerCase()!=='void';});
    out.finance={income:tx.filter(function(r){return String(r.transaction_type).toLowerCase()==='masuk'||String(r.transaction_type).toLowerCase()==='income';}).reduce(function(s,r){return s+(Number(r.amount)||0);},0),expense:tx.filter(function(r){return String(r.transaction_type).toLowerCase()==='keluar'||String(r.transaction_type).toLowerCase()==='expense';}).reduce(function(s,r){return s+(Number(r.amount)||0);},0)};
  }
  out.pendingTasks=can_(a.user,'Tasks','can_view')?readRows_('Tasks').filter(function(r){return ['Selesai','selesai','done'].indexOf(String(r.status))<0&&String(r.is_archived).toLowerCase()!=='true';}).length:null;
  out.user=safeUser_(a.user); return out;
}

function uploadFile_(req) {
  const a=auth_(req.token);
  const memberPhoto=String(req.purpose||'')==='member_photo';
  if(memberPhoto) {
    const memberId=String(req.context_record_id||'').trim();
    if(String(req.context_entity||'')!=='Members') throw new Error('Konteks unggahan foto pengurus tidak valid.');
    if(memberId) {
      requirePermission_(a.user,'Members','can_edit');
      if(!findById_('Members','member_id',memberId)) throw new Error('Data pengurus untuk foto tidak ditemukan.');
    } else requirePermission_(a.user,'Members','can_add');
  }
  const uploadAllowed=['Documents','Letters','Transactions','Reports','Members'].some(function(m){return can_(a.user,m,'can_add');});
  if(!memberPhoto&&!uploadAllowed) throw new Error('Kamu tidak memiliki izin mengunggah file.');
  const name=String(req.file_name||'file'); const mime=String(req.mime_type||'application/octet-stream'); const encoded=String(req.base64||'');
  if(!encoded) throw new Error('Isi file kosong.'); if(encoded.length*0.75>APP.maxUploadBytes) throw new Error('Ukuran file maksimal 4 MB per unggahan.');
  if(memberPhoto&&!mime.toLowerCase().startsWith('image/')) throw new Error('Foto pengurus harus berupa file gambar.');
  const bytes=Utilities.base64Decode(encoded);
  const folder=getOrCreateFolder_();
  const now=new Date().toISOString();
  if(memberPhoto) {
    const thumbnailEncoded=String(req.thumbnail_base64||'');
    const thumbnailMime=String(req.thumbnail_mime_type||'').toLowerCase();
    if(!thumbnailEncoded||thumbnailMime!=='image/jpeg') throw new Error('Thumbnail foto gagal dibuat. Pilih ulang foto untuk mencoba lagi.');
    if(thumbnailEncoded.length*0.75>APP.maxUploadBytes) throw new Error('Thumbnail foto terlalu besar; unggahan dibatalkan.');
    const thumbnailBytes=Utilities.base64Decode(thumbnailEncoded);
    if(!thumbnailBytes.length) throw new Error('Thumbnail foto kosong; unggahan dibatalkan.');
    if(thumbnailBytes.length>512*1024) throw new Error('Thumbnail foto belum cukup terkompresi; unggahan dibatalkan.');
    const originalRecord={file_id:Utilities.getUuid(),file_name:name,mime_type:mime,size_bytes:bytes.length,drive_file_id:'',uploaded_by:a.user.user_id,uploaded_at:now,access_level:'member_photo',is_archived:'FALSE'};
    const thumbnailName=String(req.thumbnail_file_name||'foto-thumbnail.jpg');
    const thumbnailRecord={file_id:Utilities.getUuid(),file_name:thumbnailName,mime_type:thumbnailMime,size_bytes:thumbnailBytes.length,drive_file_id:'',uploaded_by:a.user.user_id,uploaded_at:now,access_level:'member_photo',is_archived:'FALSE'};
    let originalFile=null;
    let thumbnailFile=null;
    try {
      const thumbnailFolder=getOrCreateThumbnailFolder_();
      originalFile=folder.createFile(Utilities.newBlob(bytes,mime,name));
      thumbnailFile=thumbnailFolder.createFile(Utilities.newBlob(thumbnailBytes,thumbnailMime,thumbnailName));
      originalRecord.drive_file_id=originalFile.getId();
      thumbnailRecord.drive_file_id=thumbnailFile.getId();
      appendObjects_('File_Registry',[originalRecord,thumbnailRecord]);
    } catch(error) {
      const cleanupErrors=[];
      [thumbnailFile,originalFile].forEach(function(file){
        if(!file)return;
        try{file.setTrashed(true);}catch(cleanupError){cleanupErrors.push(String(cleanupError&&cleanupError.message||cleanupError));}
      });
      const cleanupNote=cleanupErrors.length?' File cleanup juga gagal: '+cleanupErrors.join('; '):'';
      throw new Error('Foto asli dan thumbnail tidak berhasil disimpan. Unggahan dibatalkan: '+safeError_(error)+cleanupNote);
    }
    audit_(a.user,'upload_file','File_Registry',originalRecord.file_id,'Foto pengurus dan thumbnail diunggah: '+name);
    return {file_id:originalRecord.file_id,file_name:name,mime_type:mime,size_bytes:bytes.length,photo_thumbnail_file_id:thumbnailRecord.file_id};
  }
  const blob=Utilities.newBlob(bytes,mime,name); const file=folder.createFile(blob);
  const record={file_id:Utilities.getUuid(),file_name:name,mime_type:mime,size_bytes:bytes.length,drive_file_id:file.getId(),uploaded_by:a.user.user_id,uploaded_at:now,access_level:'private',is_archived:'FALSE'};
  appendObject_('File_Registry',record); audit_(a.user,'upload_file','File_Registry',record.file_id,'File diunggah: '+name);
  return {file_id:record.file_id,file_name:record.file_name,mime_type:record.mime_type,size_bytes:record.size_bytes};
}

function downloadFile_(req) {
  const a=auth_(req.token); const rec=findById_('File_Registry','file_id',String(req.file_id||'')); if(!rec||String(rec.is_archived).toLowerCase()==='true') throw new Error('File tidak ditemukan.');
  const doc=readRows_('Documents').find(function(r){return r.file_id===rec.file_id;});
  const letter=readRows_('Letters').find(function(r){return r.file_id===rec.file_id;});
  const report=readRows_('Reports').find(function(r){return r.file_id===rec.file_id;});
  const tx=readRows_('Transactions').find(function(r){return r.proof_file_id===rec.file_id;});
  const member=readRows_('Members').find(function(r){return r.photo_file_id===rec.file_id||r.photo_thumbnail_file_id===rec.file_id;});
  const memberPhoto=!!member||String(rec.access_level||'').toLowerCase()==='member_photo';
  if(memberPhoto) requirePermission_(a.user,'Members','can_view');
  if (doc) {
    const level=String(doc.access_level||'private').toLowerCase();
    if (level==='admin' && a.user.role_id!=='super_admin' && ['chair','advisor','secretary'].indexOf(a.user.role_id)<0) throw new Error('Tidak memiliki izin mengakses dokumen ini.');
    if (level==='private' && a.user.role_id!=='super_admin' && doc.owner_member_id!==a.user.member_id && rec.uploaded_by!==a.user.user_id) throw new Error('Dokumen ini bersifat pribadi.');
  } else if (letter) requirePermission_(a.user,'Letters','can_view');
  else if (report) requirePermission_(a.user,'Reports','can_view');
  else if (tx) requirePermission_(a.user,'Transactions','can_view');
  else if (!memberPhoto&&a.user.role_id!=='super_admin' && rec.uploaded_by!==a.user.user_id) throw new Error('File ini hanya dapat diakses pengunggah dan Super Admin.');
  const file=DriveApp.getFileById(rec.drive_file_id); const bytes=file.getBlob().getBytes();
  if(bytes.length>APP.maxUploadBytes) throw new Error('File lebih dari 4 MB. Unduh melalui Google Drive yang memiliki izin.');
  return {file_name:rec.file_name,mime_type:rec.mime_type,base64:Utilities.base64Encode(bytes)};
}

function backup_(req) {
  const a=auth_(req.token); if(a.user.role_id!=='super_admin') throw new Error('Hanya Super Admin yang dapat membuat backup.');
  const ss=getDb_(); const copy=DriveApp.getFileById(ss.getId()).makeCopy('OSIM-Workspace-Backup-'+Utilities.formatDate(new Date(),'Asia/Jakarta','yyyyMMdd-HHmmss'),getOrCreateFolder_());
  const id=Utilities.getUuid(); appendObject_('Backup_Log',{backup_id:id,backup_type:'Google Sheets copy',file_id:copy.getId(),created_by:a.user.user_id,created_at:new Date().toISOString(),status:'success',notes:'Salinan spreadsheet database.'});
  audit_(a.user,'backup','Backup_Log',id,'Backup database dibuat.'); return {backup_id:id,file_name:copy.getName()};
}

function getUserPermissions_(user) {
  const map={}; readRows_('Permissions').filter(function(p){return p.role_id===user.role_id&&String(p.is_archived).toLowerCase()!=='true';}).forEach(function(p){map[p.module]={view:truth_(p.can_view),add:truth_(p.can_add),edit:truth_(p.can_edit),archive:truth_(p.can_archive),approve:truth_(p.can_approve)};});
  if(user.role_id==='super_admin') Object.keys(SCHEMA).forEach(function(m){map[m]={view:true,add:true,edit:true,archive:true,approve:true};});
  return map;
}
function can_(user,module,field){ if(user.role_id==='super_admin') return true; const p=readRows_('Permissions').find(function(x){return x.role_id===user.role_id&&x.module===module&&String(x.is_archived).toLowerCase()!=='true';}); return !!(p&&truth_(p[field])); }
function requirePermission_(user,module,field){ if(!can_(user,module,field)) throw new Error('Kamu tidak memiliki izin untuk operasi ini: '+module+'.'); }

function saveCustomFields_(module,recordId,values,user) {
  const defs=readRows_('Field_Config').filter(function(f){return f.module===module&&String(f.status).toLowerCase()==='active'&&String(f.is_archived).toLowerCase()!=='true';});
  Object.keys(values).forEach(function(key){ const def=defs.find(function(f){return f.field_key===key;}); if(!def) return; const rows=readRows_('Field_Values'); const found=rows.find(function(v){return v.module===module&&v.record_id===recordId&&v.field_id===def.field_id;}); const patch={module:module,record_id:recordId,field_id:def.field_id,field_value:safeCell_(values[key]),updated_at:new Date().toISOString(),updated_by:user.user_id,is_archived:'FALSE'}; if(found) updateById_('Field_Values','value_id',found.value_id,patch); else {patch.value_id=Utilities.getUuid();appendObject_('Field_Values',patch);} });
}
function customFieldsFor_(module,items) { const out={}; if(!items.length) return out; const ids={}; items.forEach(function(r){ids[r[primaryKey_(module)]]=true;}); readRows_('Field_Values').forEach(function(v){if(v.module===module&&ids[v.record_id]&&String(v.is_archived).toLowerCase()!=='true'){out[v.record_id]=out[v.record_id]||{}; const def=findById_('Field_Config','field_id',v.field_id); if(def) out[v.record_id][def.field_key]=v.field_value;}}); return out; }

function withScriptLock_(fn) {
  const lock=LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function validateCustomFields_(module,recordId,values) {
  const defs=readRows_('Field_Config').filter(function(f){return f.module===module&&String(f.status).toLowerCase()==='active'&&String(f.is_archived).toLowerCase()!=='true';});
  defs.forEach(function(def){
    const current=Object.prototype.hasOwnProperty.call(values,def.field_key)?values[def.field_key]:'';
    if(truth_(def.required) && String(current||'').trim()==='') {
      const existing=recordId?readRows_('Field_Values').find(function(v){return v.module===module&&v.record_id===recordId&&v.field_id===def.field_id&&String(v.is_archived).toLowerCase()!=='true';}):null;
      if(!existing||String(existing.field_value||'').trim()==='') throw new Error('Kolom tambahan wajib belum diisi: '+def.label+'.');
    }
    if(Object.prototype.hasOwnProperty.call(values,def.field_key) && String(values[def.field_key]||'').trim()!=='' && def.field_type==='number' && !Number.isFinite(Number(values[def.field_key]))) throw new Error('Kolom tambahan '+def.label+' harus berupa angka.');
    if(Object.prototype.hasOwnProperty.call(values,def.field_key) && def.field_type==='select' && String(values[def.field_key]||'').trim()!=='') {
      let options=[];try{options=JSON.parse(String(def.options_json||'[]'));}catch(_){}
      if(options.length && options.indexOf(values[def.field_key])<0) throw new Error('Nilai kolom '+def.label+' tidak termasuk pilihan yang tersedia.');
    }
  });
}

function validateRecord_(entity,record) {
  const required={
    Members:['full_name','position'], Sekbid:['name'], Member_Roles:['member_id','role_name'], Periods:['period_name','start_date'],
    Proker:['program_name','activity_name'], Calendar:['title','start_datetime'], Tasks:['title'],
    Meetings:['title','meeting_date'], Attendance:['member_id','attendance_date','attendance_status'],
    Announcements:['title','content'], Letters:['letter_type','subject'],
    Transactions:['transaction_date','transaction_type','description','amount'], Finance_Categories:['category_name'],
    Inventory:['item_name','quantity'], Inventory_Movements:['inventory_id','movement_type','quantity','movement_date'],
    Inventory_Loans:['inventory_id','borrower_member_id','quantity','borrow_date'],
    Documents:['title','category','file_id','access_level'], Reports:['title','report_type'],
    Field_Config:['module','field_key','label','field_type']
  };
  (required[entity]||[]).forEach(function(key){if(String(record[key]===undefined?'':record[key]).trim()==='') throw new Error('Kolom wajib belum diisi: '+key+'.');});
  const numeric=['budget','progress','amount','quantity','sort_order'];
  numeric.forEach(function(key){if(record[key]!==undefined&&record[key]!==''&&record[key]!==null){const n=Number(record[key]);if(!Number.isFinite(n))throw new Error('Kolom '+key+' harus berupa angka.');if(key!=='sort_order'&&n<0)throw new Error('Kolom '+key+' tidak boleh negatif.');if(key==='progress'&&(n<0||n>100))throw new Error('Progres harus berada pada rentang 0 sampai 100.');}});
  const refs={
    Members:{sekbid_id:['Sekbid','sekbid_id'],period_id:['Periods','period_id']},
    Sekbid:{leader_member_id:['Members','member_id'],period_id:['Periods','period_id']},
    Member_Roles:{member_id:['Members','member_id'],sekbid_id:['Sekbid','sekbid_id'],period_id:['Periods','period_id']},
    Proker:{sekbid_id:['Sekbid','sekbid_id'],period_id:['Periods','period_id']},
    Calendar:{sekbid_id:['Sekbid','sekbid_id'],proker_id:['Proker','proker_id']},
    Tasks:{assigned_to_member_id:['Members','member_id'],assigned_to_sekbid_id:['Sekbid','sekbid_id'],proker_id:['Proker','proker_id']},
    Meetings:{leader_member_id:['Members','member_id'],note_taker_member_id:['Members','member_id']},
    Attendance:{member_id:['Members','member_id']},
    Transactions:{category_id:['Finance_Categories','category_id'],proker_id:['Proker','proker_id']},
    Documents:{owner_member_id:['Members','member_id'],period_id:['Periods','period_id'],proker_id:['Proker','proker_id']},
    Reports:{period_id:['Periods','period_id'],proker_id:['Proker','proker_id'],author_member_id:['Members','member_id']},
    Inventory:{responsible_member_id:['Members','member_id']},
    Inventory_Movements:{inventory_id:['Inventory','inventory_id']},
    Inventory_Loans:{inventory_id:['Inventory','inventory_id'],borrower_member_id:['Members','member_id']}
  };
  const map=refs[entity]||{};
  Object.keys(map).forEach(function(key){const value=String(record[key]||'').trim();if(value&&!findById_(map[key][0],map[key][1],value))throw new Error('Relasi '+key+' tidak ditemukan pada '+map[key][0]+'.');});
  if(entity==='Field_Config'){
    if(!/^[a-z][a-z0-9_]{1,49}$/.test(String(record.field_key)))throw new Error('Field key harus huruf kecil, angka, garis bawah, diawali huruf, dan minimal 2 karakter.');
    if(!Object.prototype.hasOwnProperty.call(SCHEMA,String(record.module)))throw new Error('Modul kolom tambahan tidak valid.');
    if(String(record.field_type)==='select'){try{const o=JSON.parse(String(record.options_json||'[]'));if(!Array.isArray(o))throw new Error();}catch(_){throw new Error('Opsi dropdown harus berupa JSON array yang valid.');}}
    const dupe=readRows_('Field_Config').find(function(f){return f.module===record.module&&f.field_key===record.field_key&&f.field_id!==record.field_id&&String(f.is_archived).toLowerCase()!=='true';});
    if(dupe)throw new Error('Field key tersebut sudah digunakan pada modul ini.');
  }
}

function ensureEntity_(entity){ if(!Object.prototype.hasOwnProperty.call(SCHEMA,entity)) throw new Error('Modul tidak dikenal.'); }
function primaryKey_(entity){ const map={Users:'user_id',Roles:'role_id',Permissions:'permission_id',Periods:'period_id',Settings:'setting_key',Members:'member_id',Sekbid:'sekbid_id',Member_Roles:'member_role_id',Proker:'proker_id',Calendar:'event_id',Tasks:'task_id',Meetings:'meeting_id',Attendance:'attendance_id',Announcements:'announcement_id',Letters:'letter_id',Documents:'document_id',Reports:'report_id',Transactions:'transaction_id',Finance_Categories:'category_id',Inventory:'inventory_id',Inventory_Movements:'movement_id',Inventory_Loans:'loan_id',Page_Config:'page_key',Field_Config:'field_id',Field_Values:'value_id',Lookup_Options:'option_id',File_Registry:'file_id',Activity_Log:'log_id',Backup_Log:'backup_id'}; return map[entity]; }
function safeCell_(v){ if(v===null||v===undefined) return ''; if(typeof v==='object') return JSON.stringify(v); const s=String(v); return /^[=+@]/.test(s)?"'"+s:s; }
function stripSecrets_(row){ const o={}; Object.keys(row).forEach(function(k){if(['password_hash','password_salt'].indexOf(k)<0)o[k]=row[k];}); return o; }
function safeUser_(u){ return {user_id:u.user_id,username:u.username,display_name:u.display_name,member_id:u.member_id,role_id:u.role_id,status:u.status,must_change_password:truth_(u.must_change_password)}; }
function truth_(v){return v===true||String(v).toLowerCase()==='true'||String(v)==='1';}
function hashPassword_(password, salt) {
  const pepper = PropertiesService.getScriptProperties().getProperty('PASSWORD_PEPPER');
  if (!pepper) throw new Error('PASSWORD_PEPPER belum dibuat. Jalankan setupDatabase() terlebih dahulu.');

  // Selalu gunakan overload String, String. Hasil HMAC berupa Byte[],
  // jadi ubah ke Base64 sebelum dipakai sebagai input putaran berikutnya.
  const hmacKey = String(salt) + String(pepper);
  let digest = Utilities.computeHmacSha256Signature(
    String(password),
    hmacKey,
    Utilities.Charset.UTF_8
  );

  for (let i = 0; i < APP.passwordRounds; i++) {
    digest = Utilities.computeHmacSha256Signature(
      Utilities.base64Encode(digest),
      hmacKey,
      Utilities.Charset.UTF_8
    );
  }

  return Utilities.base64Encode(digest);
}
function digest_(text){ return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(text))); }
function parseRequest_(e){ if(!e||!e.postData||!e.postData.contents) throw new Error('Permintaan kosong.'); try{return JSON.parse(e.postData.contents);}catch(_){throw new Error('Format JSON tidak valid.');} }
function json_(data){ return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
function safeError_(err){ return String(err&&err.message?err.message:err).slice(0,500); }
function getDb_(){ const props=PropertiesService.getScriptProperties(); const id=props.getProperty('DATABASE_ID'); if(id){try{return SpreadsheetApp.openById(id);}catch(_){throw new Error('Spreadsheet database tidak dapat dibuka. Periksa akses pemilik dan DATABASE_ID.');}} const ss=SpreadsheetApp.getActiveSpreadsheet(); if(!ss) throw new Error('Apps Script harus terikat ke Google Sheets database.'); if(ss.getId)props.setProperty('DATABASE_ID',ss.getId()); return ss; }
function readRows_(name){ const sh=getDb_().getSheetByName(name); if(!sh||sh.getLastRow()<2) return []; const values=sh.getRange(1,1,sh.getLastRow(),sh.getLastColumn()).getValues(); const headers=values.shift().map(String); return values.filter(function(row){return row.some(function(v){return v!==''&&v!==null;});}).map(function(row){const o={};headers.forEach(function(h,i){let v=row[i];if(v instanceof Date)v=v.toISOString();o[h]=v===null?'':v;});return o;}); }
function appendObject_(name,obj){ const sh=getDb_().getSheetByName(name); const width=sh.getLastColumn(); const headers=width?sh.getRange(1,1,1,width).getValues()[0].map(String):(SCHEMA[name]||[]); const row=headers.map(function(h){return Object.prototype.hasOwnProperty.call(obj,h)?obj[h]:'';}); sh.appendRow(row); }
function appendObjects_(name,objects){
  if(!objects.length)return;
  const sh=getDb_().getSheetByName(name);
  if(!sh)throw new Error('Tab database tidak ditemukan: '+name+'.');
  const width=sh.getLastColumn();
  const headers=width?sh.getRange(1,1,1,width).getValues()[0].map(String):(SCHEMA[name]||[]);
  const rows=objects.map(function(obj){return headers.map(function(header){return Object.prototype.hasOwnProperty.call(obj,header)?obj[header]:'';});});
  const startRow=sh.getLastRow()+1;
  if(startRow+rows.length-1>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),startRow+rows.length-1-sh.getMaxRows());
  if(headers.length>sh.getMaxColumns())sh.insertColumnsAfter(sh.getMaxColumns(),headers.length-sh.getMaxColumns());
  sh.getRange(startRow,1,rows.length,headers.length).setValues(rows);
}
function upsertObject_(name,idKey,obj){ const existing=obj[idKey]?findById_(name,idKey,obj[idKey]):null; if(existing){updateById_(name,idKey,obj[idKey],obj); return findById_(name,idKey,obj[idKey]);} appendObject_(name,obj); return obj; }
function findById_(name,key,value){ return readRows_(name).find(function(r){return String(r[key])===String(value);})||null; }
function findUserByUsername_(username){ return readRows_('Users').find(function(r){return String(r.username)===String(username)&&String(r.is_archived).toLowerCase()!=='true';})||null; }
function updateById_(name,key,value,patch){ const sh=getDb_().getSheetByName(name); if(!sh||sh.getLastRow()<2) throw new Error('Data tidak ditemukan.'); const headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String); const idCol=headers.indexOf(key)+1; if(!idCol) throw new Error('Kolom ID tidak ditemukan.'); const found=sh.getRange(2,idCol,sh.getLastRow()-1,1).createTextFinder(String(value)).matchEntireCell(true).findNext(); if(!found) throw new Error('Data tidak ditemukan.'); Object.keys(patch).forEach(function(k){const col=headers.indexOf(k)+1;if(col)sh.getRange(found.getRow(),col).setValue(patch[k]);}); }
function audit_(user,action,module,recordId,summary){ appendObject_('Activity_Log',{log_id:Utilities.getUuid(),actor_user_id:user.user_id,actor_username:user.username,action:action,module:module,record_id:recordId,summary:summary,timestamp:new Date().toISOString(),ip_hint:''}); }
function getOrCreateFolder_(){ const props=PropertiesService.getScriptProperties(); const id=props.getProperty('ROOT_FOLDER_ID'); if(id){try{return DriveApp.getFolderById(id);}catch(_){}} const it=DriveApp.getFoldersByName(APP.rootFolderName); const folder=it.hasNext()?it.next():DriveApp.createFolder(APP.rootFolderName); props.setProperty('ROOT_FOLDER_ID',folder.getId()); return folder; }
function ensureMembersThumbnailColumn_(){
  const sh=getDb_().getSheetByName('Members');
  if(!sh)throw new Error('Tab database Members tidak ditemukan.');
  const width=sh.getLastColumn();
  const headers=width?sh.getRange(1,1,1,width).getValues()[0].map(function(value){return String(value||'').trim();}):[];
  if(!headers.some(Boolean)){
    if(sh.getLastRow())throw new Error('Tab Members berisi data tanpa header; migrasi dihentikan agar tidak mengubah data.');
    if(SCHEMA.Members.length>sh.getMaxColumns())sh.insertColumnsAfter(sh.getMaxColumns(),SCHEMA.Members.length-sh.getMaxColumns());
    sh.getRange(1,1,1,SCHEMA.Members.length).setValues([SCHEMA.Members]);
    return;
  }
  if(headers.indexOf('photo_thumbnail_file_id')>=0)return;
  const column=width+1;
  if(column>sh.getMaxColumns())sh.insertColumnAfter(sh.getMaxColumns());
  sh.getRange(1,column).setValue('photo_thumbnail_file_id').setBackground('#2D7D78').setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true);
  sh.autoResizeColumn(column);
}
function getOrCreateThumbnailFolder_(){
  const root=getOrCreateFolder_();
  const folders=root.getFoldersByName('Thumbnails');
  const folder=folders.hasNext()?folders.next():root.createFolder('Thumbnails');
  return folder;
}
