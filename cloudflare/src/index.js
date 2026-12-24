import { SCHEMA, PRIMARY_KEYS, RESTRICTED_SYSTEM_ENTITIES } from './schema.js';
import { buildStorageKey, buildDatabaseBackupKey } from './storage.js';

const APP = Object.freeze({
  name: 'Ruang OSIM API',
  superAdminUsername: 'admin_OSIM_irfan(^_^)',
  sessionTtlMs: 8 * 60 * 60 * 1000,
  passwordIterations: 600000,
  maxUploadBytes: 4 * 1024 * 1024,
  maxRequestBytes: 7 * 1024 * 1024
});

const ROLE_DEFS = [
  ['super_admin', 'Super Admin', 'Akses penuh seluruh sistem.'],
  ['advisor', 'Pembina', 'Pemantauan dan persetujuan sesuai izin.'],
  ['chair', 'Ketua OSIM', 'Koordinasi dan pengelolaan organisasi.'],
  ['vice_chair', 'Wakil Ketua', 'Koordinasi dan pemantauan kegiatan.'],
  ['secretary', 'Sekretaris', 'Administrasi organisasi dan arsip.'],
  ['treasurer', 'Bendahara', 'Pengelolaan keuangan organisasi.'],
  ['sekbid_lead', 'Ketua Sekbid', 'Pengelolaan kegiatan bidang.'],
  ['member', 'Anggota', 'Akses terbatas untuk tugas dan informasi.']
];

const PAGE_INFO = [
  ['Members','Pengurus','Organisasi','users','Data pengurus'], ['Sekbid','Sekbid','Organisasi','network','Seksi bidang'],
  ['Member_Roles','Riwayat Jabatan','Organisasi','users','Riwayat jabatan pengurus'], ['Periods','Periode','Organisasi','calendar','Periode kepengurusan'],
  ['Proker','Program Kerja','Program','target','Program kerja dan kegiatan'], ['Calendar','Kalender','Program','calendar','Agenda organisasi'],
  ['Tasks','Tugas','Program','check-square','Penugasan'], ['Meetings','Rapat','Kegiatan','messages-square','Rapat dan notulen'],
  ['Attendance','Presensi','Kegiatan','clipboard-check','Presensi kegiatan'], ['Letters','Surat','Administrasi','mail','Surat masuk dan keluar'],
  ['Transactions','Keuangan','Administrasi','wallet','Pencatatan keuangan'], ['Finance_Categories','Kategori Keuangan','Administrasi','wallet','Kategori pemasukan dan pengeluaran'],
  ['Inventory','Inventaris','Administrasi','package','Data barang'], ['Inventory_Loans','Peminjaman Inventaris','Administrasi','package','Peminjaman dan pengembalian barang'],
  ['Inventory_Movements','Riwayat Mutasi','Administrasi','package','Riwayat perubahan inventaris'], ['Documents','Dokumen','Administrasi','folder','Arsip digital'],
  ['Reports','Laporan','Administrasi','file-chart','Laporan dan LPJ'], ['Announcements','Pengumuman','Kegiatan','megaphone','Pengumuman internal'],
  ['Users','Manajemen Akun','Sistem','user-cog','Akun dan hak akses'], ['Settings','Pengaturan','Sistem','settings','Identitas dan konfigurasi']
];

const nowIso = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();
const truth = value => value === true || String(value).toLowerCase() === 'true' || String(value) === '1';
const asString = value => value === null || value === undefined ? '' : String(value);
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
});

class ApiError extends Error {
  constructor(message, status = 400) { super(message); this.name = 'ApiError'; this.status = status; }
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
  if (origin && !allowed.includes(origin)) throw new ApiError('Origin tidak diizinkan.', 403);
  const headers = { 'Vary': 'Origin' };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

async function sha256Hex(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function sha256BytesHex(value) {
  const bytes = await crypto.subtle.digest('SHA-256', value);
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return [...data].map(b => b.toString(16).padStart(2, '0')).join('');
}
function toBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}
function fromBase64(value) {
  try {
    const raw = atob(String(value || ''));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  } catch { throw new ApiError('Format file tidak valid.'); }
}
function safeCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value);
  return /^[=+@]/.test(text) ? `'${text}` : text;
}
function safeUser(user) {
  return {
    user_id: user.user_id, username: user.username, display_name: user.display_name,
    member_id: user.member_id, role_id: user.role_id, status: user.status,
    must_change_password: truth(user.must_change_password)
  };
}
function stripSecrets(row) {
  const copy = { ...row };
  delete copy.password_hash;
  delete copy.password_salt;
  return copy;
}
function requireEnv(env) {
  if (!env.DB || !env.OSIM_FILES) throw new ApiError('Binding Cloudflare DB atau R2 belum dikonfigurasi.', 503);
}

async function allRows(env, entity) {
  const result = await env.DB.prepare('SELECT data_json FROM osim_records WHERE entity = ?').bind(entity).all();
  return (result.results || []).map(row => JSON.parse(row.data_json));
}
async function findById(env, entity, key, value) {
  if (!value) return null;
  const row = await env.DB.prepare('SELECT data_json FROM osim_records WHERE entity = ? AND record_id = ?').bind(entity, String(value)).first();
  return row ? JSON.parse(row.data_json) : null;
}
async function putRecord(env, entity, record, keyName = PRIMARY_KEYS[entity]) {
  if (!keyName || !record || !record[keyName]) throw new ApiError(`ID untuk ${entity} tidak ditemukan.`);
  const id = String(record[keyName]);
  const serialized = JSON.stringify(record);
  const search = Object.values(record).map(asString).join(' ').toLowerCase().slice(0, 20000);
  await env.DB.prepare(`INSERT INTO osim_records(entity, record_id, data_json, search_text, updated_at)
    VALUES(?, ?, ?, ?, ?)
    ON CONFLICT(entity, record_id) DO UPDATE SET
      data_json = excluded.data_json,
      search_text = excluded.search_text,
      updated_at = excluded.updated_at`)
    .bind(entity, id, serialized, search, asString(record.updated_at || nowIso())).run();
  return record;
}
async function deleteSystemState(env, key) {
  await env.DB.prepare('DELETE FROM osim_system_state WHERE state_key = ?').bind(key).run();
}
async function getSystemState(env, key) {
  const row = await env.DB.prepare('SELECT state_value FROM osim_system_state WHERE state_key = ?').bind(key).first();
  return row?.state_value ?? null;
}
async function setSystemState(env, key, value) {
  await env.DB.prepare(`INSERT INTO osim_system_state(state_key,state_value) VALUES(?,?)
    ON CONFLICT(state_key) DO UPDATE SET state_value=excluded.state_value`).bind(key, String(value)).run();
}

async function passwordHash(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: APP.passwordIterations, hash: 'SHA-256' }, material, 256);
  return `pbkdf2-sha256$${APP.passwordIterations}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
}
async function verifyPassword(password, encoded) {
  const parts = String(encoded || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000) return false;
  let salt, expected;
  try { salt = fromBase64(parts[2]); expected = fromBase64(parts[3]); } catch { return false; }
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material, expected.length * 8));
  if (bits.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ expected[i];
  return diff === 0;
}

async function createSession(env, user) {
  const token = randomToken(32);
  const hash = await sha256Hex(token);
  const created = Date.now();
  const expires = created + APP.sessionTtlMs;
  await env.DB.prepare('DELETE FROM osim_sessions WHERE expires_at <= ?').bind(created).run();
  await env.DB.prepare('INSERT INTO osim_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)')
    .bind(hash, user.user_id, created, expires).run();
  return { token, expires_at: expires, user: safeUser(user) };
}
async function auth(env, token) {
  if (!token) throw new ApiError('Sesi tidak ditemukan. Silakan login kembali.', 401);
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(`SELECT s.user_id, s.expires_at, u.data_json
    FROM osim_sessions s JOIN osim_records u ON u.entity='Users' AND json_extract(u.data_json,'$.user_id')=s.user_id
    WHERE s.token_hash = ?`).bind(hash).first();
  if (!row || Number(row.expires_at) <= Date.now()) {
    if (row) await env.DB.prepare('DELETE FROM osim_sessions WHERE token_hash = ?').bind(hash).run();
    throw new ApiError('Sesi tidak valid atau telah berakhir. Silakan login kembali.', 401);
  }
  const user = JSON.parse(row.data_json);
  if (String(user.status).toLowerCase() !== 'active' || truth(user.is_archived)) throw new ApiError('Akun tidak aktif.', 403);
  return { user, tokenHash: hash };
}

function defaultPermission(role, module) {
  const privateSystem = ['Users','Settings','Roles','Permissions','Field_Config','Field_Values','Activity_Log','Backup_Log'];
  const operational = ['dashboard','Members','Sekbid','Member_Roles','Periods','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Transactions','Finance_Categories','Inventory','Inventory_Movements','Inventory_Loans','Documents','Reports','Announcements'];
  if (role === 'super_admin') return { view:true, add:true, edit:true, archive:true, approve:true };
  if (privateSystem.includes(module)) return { view:false, add:false, edit:false, archive:false, approve:false };
  if (role === 'advisor') return { view:operational.includes(module), add:false, edit:false, archive:false, approve:['Proker','Letters','Reports','Transactions'].includes(module) };
  if (role === 'chair') return { view:operational.includes(module), add:module !== 'dashboard', edit:module !== 'dashboard', archive:module !== 'dashboard', approve:true };
  if (role === 'vice_chair') { const allowed=['Proker','Calendar','Tasks','Meetings','Attendance','Announcements']; return { view:operational.includes(module), add:allowed.includes(module), edit:allowed.includes(module), archive:false, approve:false }; }
  if (role === 'secretary') { const allowed=['Members','Sekbid','Member_Roles','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Documents','Reports','Announcements']; return { view:operational.includes(module), add:allowed.includes(module), edit:allowed.includes(module), archive:allowed.includes(module), approve:false }; }
  if (role === 'treasurer') { const view=['dashboard','Proker','Calendar','Transactions','Finance_Categories','Inventory','Inventory_Loans','Inventory_Movements','Documents','Reports']; const allowed=['Transactions','Finance_Categories','Inventory_Loans','Inventory_Movements']; return { view:view.includes(module), add:allowed.includes(module), edit:allowed.includes(module), archive:false, approve:module==='Transactions' }; }
  if (role === 'sekbid_lead') { const view=['dashboard','Proker','Calendar','Tasks','Meetings','Attendance','Inventory','Inventory_Loans','Documents','Reports','Announcements']; const allowed=['Proker','Calendar','Tasks','Meetings','Attendance']; return { view:view.includes(module), add:allowed.includes(module), edit:allowed.includes(module), archive:false, approve:false }; }
  return { view:['dashboard','Proker','Calendar','Tasks','Meetings','Attendance','Documents','Announcements'].includes(module), add:false, edit:false, archive:false, approve:false };
}
async function seedDefaults(env) {
  const [existingRoles, existingPermissions, existingSettings, existingPages] = await Promise.all([
    allRows(env,'Roles'), allRows(env,'Permissions'), allRows(env,'Settings'), allRows(env,'Page_Config')
  ]);
  const now = nowIso();
  const seed = [];
  for (const role of ROLE_DEFS) {
    if (existingRoles.some(x => x.role_id === role[0])) continue;
    seed.push(['Roles', { role_id:role[0], role_name:role[1], description:role[2], is_system_role:'TRUE', status:'active', created_at:now, updated_at:now, is_archived:'FALSE' }]);
  }
  const modules = ['dashboard','Members','Sekbid','Member_Roles','Proker','Calendar','Tasks','Meetings','Attendance','Letters','Transactions','Finance_Categories','Inventory','Inventory_Movements','Inventory_Loans','Documents','Reports','Announcements','Users','Settings','Roles','Permissions','Periods'];
  for (const role of ROLE_DEFS) {
    for (const module of modules) {
      if (existingPermissions.some(p => p.role_id === role[0] && p.module === module)) continue;
      const p = defaultPermission(role[0], module);
      seed.push(['Permissions', { permission_id:`seed-${role[0]}-${module}`, role_id:role[0], module, can_view:p.view?'TRUE':'FALSE', can_add:p.add?'TRUE':'FALSE', can_edit:p.edit?'TRUE':'FALSE', can_archive:p.archive?'TRUE':'FALSE', can_approve:p.approve?'TRUE':'FALSE', created_at:now, updated_at:now, is_archived:'FALSE' }]);
    }
  }
  const defaults = [
    ['app_name','OSIM Workspace','text','Nama aplikasi'], ['organization_name','OSIM','text','Nama organisasi'],
    ['school_name','','text','Nama madrasah/sekolah'], ['timezone','Asia/Jakarta','text','Zona waktu'],
    ['locale','id-ID','text','Bahasa aplikasi'], ['currency','IDR','text','Mata uang'],
    ['theme','system','text','Tema awal'], ['active_period_id','','text','ID periode aktif']
  ];
  for (const item of defaults) {
    if (existingSettings.some(x => x.setting_key === item[0])) continue;
    seed.push(['Settings', { setting_key:item[0], setting_value:item[1], value_type:item[2], description:item[3], updated_at:now, updated_by:'system', is_archived:'FALSE' }]);
  }
  for (let i=0;i<PAGE_INFO.length;i++) {
    const p=PAGE_INFO[i];
    if (existingPages.some(x => x.page_key === p[0])) continue;
    seed.push(['Page_Config', { page_key:p[0], label:p[1], nav_group:p[2], icon:p[3], description:p[4], is_visible:'TRUE', sort_order:i+1, required_permission:p[0], status:'active', updated_at:now, updated_by:'system', is_archived:'FALSE' }]);
  }
  const statements = seed.map(([entity, record]) => {
    const key = PRIMARY_KEYS[entity], search = Object.values(record).map(asString).join(' ').toLowerCase().slice(0,20000);
    return env.DB.prepare('INSERT OR IGNORE INTO osim_records(entity,record_id,data_json,search_text,updated_at) VALUES(?,?,?,?,?)')
      .bind(entity,String(record[key]),JSON.stringify(record),search,now);
  });
  for (let i=0;i<statements.length;i+=50) await env.DB.batch(statements.slice(i,i+50));
}
async function setupStatus(env) {
  await seedDefaults(env);
  const byName = await env.DB.prepare("SELECT data_json FROM osim_records WHERE entity='Users' AND json_extract(data_json,'$.username')=? LIMIT 1").bind(APP.superAdminUsername).first();
  const admin = byName ? JSON.parse(byName.data_json) : null;
  return { database_ready:true, admin_created:!!(admin && admin.password_hash && String(admin.password_hash).startsWith('pbkdf2-sha256$')), super_admin_username:APP.superAdminUsername };
}

async function checkLoginLock(env, username, ip) {
  const key = await sha256Hex(`${String(username).toLowerCase()}|${ip || 'unknown'}`);
  const row = await env.DB.prepare('SELECT count,window_start,lock_until FROM osim_login_attempts WHERE attempt_key=?').bind(key).first();
  const now = Date.now();
  if (!row) return { key, locked:false };
  if (Number(row.lock_until || 0) > now) throw new ApiError('Terlalu banyak percobaan login. Coba lagi setelah 15 menit.', 429);
  if (now > Number(row.window_start || 0) + 15 * 60 * 1000) await env.DB.prepare('DELETE FROM osim_login_attempts WHERE attempt_key=?').bind(key).run();
  return { key, locked:false };
}
async function recordLoginFailure(env, state) {
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO osim_login_attempts(attempt_key,count,window_start,lock_until) VALUES(?,1,?,0)
    ON CONFLICT(attempt_key) DO UPDATE SET
      count = CASE WHEN ? > window_start + 900000 THEN 1 ELSE count + 1 END,
      window_start = CASE WHEN ? > window_start + 900000 THEN ? ELSE window_start END,
      lock_until = CASE WHEN (CASE WHEN ? > window_start + 900000 THEN 1 ELSE count + 1 END) >= 7 THEN ? + 900000 ELSE 0 END`)
    .bind(state.key, now, now, now, now, now, now).run();
}

async function getPermissions(env, user) {
  const map = {};
  const rows = await allRows(env, 'Permissions');
  for (const p of rows) {
    if (p.role_id === user.role_id && !truth(p.is_archived)) {
      map[p.module] = { view:truth(p.can_view), add:truth(p.can_add), edit:truth(p.can_edit), archive:truth(p.can_archive), approve:truth(p.can_approve) };
    }
  }
  if (user.role_id === 'super_admin') {
    for (const module of Object.keys(SCHEMA)) map[module] = { view:true, add:true, edit:true, archive:true, approve:true };
  }
  return map;
}
async function can(env, user, module, field) {
  if (user.role_id === 'super_admin') return true;
  const rows = await allRows(env, 'Permissions');
  const p = rows.find(x => x.role_id === user.role_id && x.module === module && !truth(x.is_archived));
  return !!(p && truth(p[field]));
}
async function requirePermission(env, user, module, field) {
  if (!await can(env, user, module, field)) throw new ApiError(`Kamu tidak memiliki izin untuk operasi ini: ${module}.`, 403);
}
async function audit(env, user, action, module, recordId, summary) {
  await putRecord(env, 'Activity_Log', { log_id:uuid(), actor_user_id:user.user_id, actor_username:user.username, action, module, record_id:recordId, summary, timestamp:nowIso(), ip_hint:'' });
}

async function bootstrap(env, req) {
  await seedDefaults(env);
  const expected = await getSystemState(env, 'bootstrap_key_hash');
  const expires = Number(await getSystemState(env, 'bootstrap_key_expires') || 0);
  const supplied = await sha256Hex(String(req.bootstrap_key || ''));
  if (!expected || Date.now() > expires || supplied !== expected) throw new ApiError('Kunci bootstrap salah atau kedaluwarsa. Buat kunci baru menggunakan perangkat pengelola.');
  const password = String(req.password || '');
  if (password.length < 12) throw new ApiError('Password minimal 12 karakter.');
  const existingResult = await env.DB.prepare("SELECT data_json FROM osim_records WHERE entity='Users' AND json_extract(data_json,'$.username')=? LIMIT 1").bind(APP.superAdminUsername).first();
  const now = nowIso();
  const user = existingResult ? JSON.parse(existingResult.data_json) : {
    user_id:uuid(), username:APP.superAdminUsername, display_name:'Super Admin', member_id:'', role_id:'super_admin',
    status:'active', created_at:now, last_login_at:'', is_archived:'FALSE'
  };
  user.password_hash = await passwordHash(password);
  user.password_salt = '';
  user.role_id = 'super_admin';
  user.display_name = 'Super Admin';
  user.status = 'active';
  user.must_change_password = 'FALSE';
  user.updated_at = now;
  user.last_login_at = now;
  user.is_archived = 'FALSE';
  await putRecord(env, 'Users', user);
  await deleteSystemState(env, 'bootstrap_key_hash');
  await deleteSystemState(env, 'bootstrap_key_expires');
  return createSession(env, user);
}

async function login(env, req, request) {
  const username = String(req.username || '').trim();
  const password = String(req.password || '');
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const attempt = await checkLoginLock(env, username, ip);
  const result = await env.DB.prepare("SELECT data_json FROM osim_records WHERE entity='Users' AND json_extract(data_json,'$.username')=? AND COALESCE(json_extract(data_json,'$.is_archived'),'FALSE')!='TRUE' LIMIT 1").bind(username).first();
  const user = result ? JSON.parse(result.data_json) : null;
  const valid = !!(user && String(user.status).toLowerCase() === 'active' && !truth(user.is_archived) && await verifyPassword(password, user.password_hash));
  if (!valid) {
    await recordLoginFailure(env, attempt);
    throw new ApiError('Username atau password tidak sesuai.', 401);
  }
  await env.DB.prepare('DELETE FROM osim_login_attempts WHERE attempt_key=?').bind(attempt.key).run();
  user.last_login_at = nowIso();
  user.updated_at = user.last_login_at;
  await putRecord(env, 'Users', user);
  return createSession(env, user);
}
async function logout(env, req) {
  if (req.token) await env.DB.prepare('DELETE FROM osim_sessions WHERE token_hash=?').bind(await sha256Hex(req.token)).run();
  return { logged_out:true };
}
async function me(env, req) {
  const session = await auth(env, req.token);
  return { user:safeUser(session.user), permissions:await getPermissions(env, session.user) };
}
async function changePassword(env, req) {
  const session = await auth(env, req.token);
  const oldPass = String(req.old_password || '');
  const next = String(req.new_password || '');
  if (next.length < 12) throw new ApiError('Password baru minimal 12 karakter.');
  if (!await verifyPassword(oldPass, session.user.password_hash)) throw new ApiError('Password lama tidak sesuai.', 401);
  session.user.password_hash = await passwordHash(next);
  session.user.password_salt = '';
  session.user.must_change_password = 'FALSE';
  session.user.updated_at = nowIso();
  await putRecord(env, 'Users', session.user);
  return { changed:true };
}

function ensureEntity(entity) {
  if (!Object.prototype.hasOwnProperty.call(SCHEMA, entity)) throw new ApiError('Modul tidak dikenal.');
}
function sanitizeRecord(entity, data) {
  const clean = {};
  for (const key of SCHEMA[entity]) {
    if (Object.prototype.hasOwnProperty.call(data, key) && !['created_at','updated_at','is_archived'].includes(key)) clean[key] = safeCell(data[key]);
  }
  return clean;
}
async function validateRecord(env, entity, record) {
  const required = {
    Members:['full_name','position'], Sekbid:['name'], Member_Roles:['member_id','role_name'], Periods:['period_name','start_date'],
    Proker:['program_name','activity_name'], Calendar:['title','start_datetime'], Tasks:['title'], Meetings:['title','meeting_date'],
    Attendance:['member_id','attendance_date','attendance_status'], Announcements:['title','content'], Letters:['letter_type','subject'],
    Transactions:['transaction_date','transaction_type','description','amount'], Finance_Categories:['category_name'], Inventory:['item_name','quantity'],
    Inventory_Movements:['inventory_id','movement_type','quantity','movement_date'], Inventory_Loans:['inventory_id','borrower_member_id','quantity','borrow_date'],
    Documents:['title','category','file_id','access_level'], Reports:['title','report_type'], Field_Config:['module','field_key','label','field_type']
  };
  for (const key of required[entity] || []) if (asString(record[key]).trim() === '') throw new ApiError(`Kolom wajib belum diisi: ${key}.`);
  for (const key of ['budget','progress','amount','quantity','sort_order']) {
    if (record[key] !== undefined && record[key] !== '' && record[key] !== null) {
      const n = Number(record[key]);
      if (!Number.isFinite(n)) throw new ApiError(`Kolom ${key} harus berupa angka.`);
      if (key !== 'sort_order' && n < 0) throw new ApiError(`Kolom ${key} tidak boleh negatif.`);
      if (key === 'progress' && (n < 0 || n > 100)) throw new ApiError('Progres harus berada pada rentang 0 sampai 100.');
    }
  }
  const refs = {
    Members:{sekbid_id:['Sekbid','sekbid_id'],period_id:['Periods','period_id']},
    Sekbid:{leader_member_id:['Members','member_id'],period_id:['Periods','period_id']},
    Member_Roles:{member_id:['Members','member_id'],sekbid_id:['Sekbid','sekbid_id'],period_id:['Periods','period_id']},
    Proker:{sekbid_id:['Sekbid','sekbid_id'],period_id:['Periods','period_id']},
    Calendar:{sekbid_id:['Sekbid','sekbid_id'],proker_id:['Proker','proker_id']},
    Tasks:{assigned_to_member_id:['Members','member_id'],assigned_to_sekbid_id:['Sekbid','sekbid_id'],proker_id:['Proker','proker_id']},
    Meetings:{leader_member_id:['Members','member_id'],note_taker_member_id:['Members','member_id']},
    Attendance:{member_id:['Members','member_id']}, Transactions:{category_id:['Finance_Categories','category_id'],proker_id:['Proker','proker_id']},
    Documents:{owner_member_id:['Members','member_id'],period_id:['Periods','period_id'],proker_id:['Proker','proker_id']},
    Reports:{period_id:['Periods','period_id'],proker_id:['Proker','proker_id'],author_member_id:['Members','member_id']},
    Inventory:{responsible_member_id:['Members','member_id']}, Inventory_Movements:{inventory_id:['Inventory','inventory_id']},
    Inventory_Loans:{inventory_id:['Inventory','inventory_id'],borrower_member_id:['Members','member_id']}
  };
  for (const [key, target] of Object.entries(refs[entity] || {})) {
    const value = asString(record[key]).trim();
    if (value && !await findById(env, target[0], target[1], value)) throw new ApiError(`Relasi ${key} tidak ditemukan pada ${target[0]}.`);
  }
  if (entity === 'Field_Config') {
    if (!/^[a-z][a-z0-9_]{1,49}$/.test(String(record.field_key))) throw new ApiError('Field key harus huruf kecil, angka, garis bawah, diawali huruf, dan minimal 2 karakter.');
    if (!Object.prototype.hasOwnProperty.call(SCHEMA, String(record.module))) throw new ApiError('Modul kolom tambahan tidak valid.');
    if (String(record.field_type) === 'select') {
      try { if (!Array.isArray(JSON.parse(String(record.options_json || '[]')))) throw new Error(); }
      catch { throw new ApiError('Opsi dropdown harus berupa JSON array yang valid.'); }
    }
    const rows = await allRows(env, 'Field_Config');
    if (rows.some(f => f.module === record.module && f.field_key === record.field_key && f.field_id !== record.field_id && !truth(f.is_archived))) throw new ApiError('Field key tersebut sudah digunakan pada modul ini.');
  }
}
async function saveCustomFields(env, module, recordId, values, user) {
  const defs = (await allRows(env, 'Field_Config')).filter(f => f.module === module && String(f.status).toLowerCase() === 'active' && !truth(f.is_archived));
  const existingValues = await allRows(env, 'Field_Values');
  for (const key of Object.keys(values)) {
    const def = defs.find(f => f.field_key === key);
    if (!def) continue;
    const found = existingValues.find(v => v.module === module && v.record_id === recordId && v.field_id === def.field_id);
    const patch = { module, record_id:recordId, field_id:def.field_id, field_value:safeCell(values[key]), updated_at:nowIso(), updated_by:user.user_id, is_archived:'FALSE' };
    if (found) { Object.assign(found, patch); await putRecord(env, 'Field_Values', found); }
    else { patch.value_id=uuid(); await putRecord(env, 'Field_Values', patch); }
  }
}
async function validateCustomFields(env, module, recordId, values) {
  const defs = (await allRows(env, 'Field_Config')).filter(f => f.module === module && String(f.status).toLowerCase() === 'active' && !truth(f.is_archived));
  const stored = await allRows(env, 'Field_Values');
  for (const def of defs) {
    const current = Object.prototype.hasOwnProperty.call(values, def.field_key) ? values[def.field_key] : '';
    if (truth(def.required) && asString(current).trim() === '') {
      const previous = recordId ? stored.find(v => v.module === module && v.record_id === recordId && v.field_id === def.field_id && !truth(v.is_archived)) : null;
      if (!previous || asString(previous.field_value).trim() === '') throw new ApiError(`Kolom tambahan wajib belum diisi: ${def.label}.`);
    }
    if (Object.prototype.hasOwnProperty.call(values, def.field_key) && asString(values[def.field_key]).trim() !== '' && def.field_type === 'number' && !Number.isFinite(Number(values[def.field_key]))) throw new ApiError(`Kolom tambahan ${def.label} harus berupa angka.`);
    if (Object.prototype.hasOwnProperty.call(values, def.field_key) && def.field_type === 'select' && asString(values[def.field_key]).trim() !== '') {
      let options=[]; try { options=JSON.parse(String(def.options_json || '[]')); } catch {}
      if (options.length && !options.includes(values[def.field_key])) throw new ApiError(`Nilai kolom ${def.label} tidak termasuk pilihan yang tersedia.`);
    }
  }
}
async function customFieldsFor(env, entity, items) {
  const key = PRIMARY_KEYS[entity];
  const ids = new Set(items.map(r => String(r[key])));
  const out = {};
  if (!items.length) return out;
  const defs = await allRows(env, 'Field_Config');
  const defMap = new Map(defs.map(d => [d.field_id,d]));
  for (const value of await allRows(env, 'Field_Values')) {
    if (value.module !== entity || !ids.has(String(value.record_id)) || truth(value.is_archived)) continue;
    const def = defMap.get(value.field_id);
    if (!def) continue;
    out[value.record_id] ||= {};
    out[value.record_id][def.field_key] = value.field_value;
  }
  return out;
}

async function sekbidLeadScope(env, user) {
  const member = user.member_id ? await findById(env, 'Members', 'member_id', user.member_id) : null;
  const sekbidId = String(member?.sekbid_id || '');
  const members = await allRows(env, 'Members');
  const memberIds = new Set(members.filter(m => sekbidId && String(m.sekbid_id || '') === sekbidId).map(m => String(m.member_id)));
  if (user.member_id) memberIds.add(String(user.member_id));
  const prokers = await allRows(env, 'Proker');
  const prokerIds = new Set(prokers.filter(p => sekbidId && String(p.sekbid_id || '') === sekbidId).map(p => String(p.proker_id)));
  const inventory = await allRows(env, 'Inventory');
  const inventoryIds = new Set(inventory.filter(i => String(i.responsible_member_id || '') === String(user.member_id || '')).map(i => String(i.inventory_id)));
  return { sekbidId, memberIds, prokerIds, inventoryIds };
}
function rowInSekbidScope(entity, row, user, scope) {
  const own = String(user.member_id || '');
  if (!own && ['Members','Sekbid','Member_Roles','Proker','Calendar','Tasks','Meetings','Attendance','Inventory','Inventory_Movements','Inventory_Loans','Documents','Reports'].includes(entity)) return false;
  switch (entity) {
    case 'Members': return String(row.member_id || '') === own || (scope.sekbidId && String(row.sekbid_id || '') === scope.sekbidId);
    case 'Sekbid': return !!scope.sekbidId && String(row.sekbid_id || '') === scope.sekbidId;
    case 'Member_Roles': return String(row.member_id || '') === own || (!!scope.sekbidId && String(row.sekbid_id || '') === scope.sekbidId);
    case 'Proker': return !!scope.sekbidId && String(row.sekbid_id || '') === scope.sekbidId;
    case 'Calendar': return (!!scope.sekbidId && String(row.sekbid_id || '') === scope.sekbidId) || scope.prokerIds.has(String(row.proker_id || ''));
    case 'Tasks': return (!!scope.sekbidId && String(row.assigned_to_sekbid_id || '') === scope.sekbidId) || String(row.assigned_to_member_id || '') === own;
    case 'Meetings': return String(row.leader_member_id || '') === own || String(row.note_taker_member_id || '') === own;
    case 'Attendance': return scope.memberIds.has(String(row.member_id || ''));
    case 'Inventory': return String(row.responsible_member_id || '') === own;
    case 'Inventory_Movements': return scope.inventoryIds.has(String(row.inventory_id || ''));
    case 'Inventory_Loans': return String(row.borrower_member_id || '') === own || scope.inventoryIds.has(String(row.inventory_id || ''));
    case 'Documents': return String(row.owner_member_id || '') === own || scope.prokerIds.has(String(row.proker_id || ''));
    case 'Reports': return String(row.author_member_id || '') === own || scope.prokerIds.has(String(row.proker_id || ''));
    default: return true;
  }
}
async function enforceSekbidScope(env, user, entity, row) {
  if (user.role_id !== 'sekbid_lead' || !row) return;
  const scope = await sekbidLeadScope(env, user);
  if (!rowInSekbidScope(entity, row, user, scope)) throw new ApiError('Data ini berada di luar lingkup sekbid akunmu.', 403);
}
async function applyUserScope(env, user, entity, rows) {
  if (user.role_id !== 'sekbid_lead') return rows;
  const scope = await sekbidLeadScope(env, user);
  return rows.filter(row => rowInSekbidScope(entity, row, user, scope));
}

async function listRecords(env, req) {
  const session = await auth(env, req.token);
  const entity = String(req.entity || '');
  ensureEntity(entity);
  if (RESTRICTED_SYSTEM_ENTITIES.has(entity) && session.user.role_id !== 'super_admin') throw new ApiError('Data sistem hanya dapat diakses Super Admin.', 403);
  if (entity === 'Field_Config') {
    // Field definitions are visible only for modules the current user can view.
  } else await requirePermission(env, session.user, entity, 'can_view');
  const q = String(req.q || '').toLowerCase().trim();
  const limit = Math.min(Math.max(Number(req.limit) || 100, 1), 500);
  const offset = Math.max(Number(req.offset) || 0, 0);
  let page, total;
  if (entity !== 'Field_Config' && session.user.role_id !== 'sekbid_lead') {
    const conditions = ["entity = ?", "LOWER(COALESCE(json_extract(data_json,'$.is_archived'),'FALSE')) NOT IN ('true','1')"];
    const bindings = [entity];
    if (q) { conditions.push('instr(search_text, ?) > 0'); bindings.push(q); }
    const where = conditions.join(' AND ');
    const count = await env.DB.prepare(`SELECT COUNT(*) AS total FROM osim_records WHERE ${where}`).bind(...bindings).first();
    total = Number(count?.total || 0);
    const result = await env.DB.prepare(`SELECT data_json FROM osim_records WHERE ${where} ORDER BY rowid ASC LIMIT ? OFFSET ?`)
      .bind(...bindings,limit,offset).all();
    page = (result.results || []).map(row => stripSecrets(JSON.parse(row.data_json)));
  } else {
    let rows = await allRows(env, entity);
    if (entity === 'Field_Config') {
      const visible = [];
      for (const f of rows) if (await can(env, session.user, String(f.module || ''), 'can_view')) visible.push(f);
      rows = visible;
    }
    rows = await applyUserScope(env, session.user, entity, rows);
    rows = rows.filter(r => !truth(r.is_archived));
    const filtered = q ? rows.filter(r => Object.values(r).some(v => asString(v).toLowerCase().includes(q))) : rows;
    total = filtered.length;
    page = filtered.slice(offset,offset+limit).map(stripSecrets);
  }
  const custom = await customFieldsFor(env, entity, page);
  for (const row of page) row.custom_fields = custom[row[PRIMARY_KEYS[entity]]] || {};
  return { items:page, total, limit, offset, has_more:offset+limit<total };
}
async function saveRecord(env, req) {
  const session = await auth(env, req.token);
  const entity = String(req.entity || '');
  ensureEntity(entity);
  const data = req.data || {};
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ApiError('Format data tidak valid.');
  const key = PRIMARY_KEYS[entity];
  const id = String(data[key] || '');
  await requirePermission(env, session.user, entity, id ? 'can_edit' : 'can_add');
  if (['Users','Roles','Permissions'].includes(entity)) throw new ApiError('Data akun dan hak akses hanya dikelola melalui menu khusus.');
  const clean = sanitizeRecord(entity, data);
  const existing = id ? await findById(env, entity, key, id) : null;
  if (id && !existing) throw new ApiError('Data tidak ditemukan.',404);
  if (existing) await enforceSekbidScope(env, session.user, entity, existing);
  const candidate = { ...(existing || {}), ...clean };
  await validateRecord(env, entity, candidate);
  if (session.user.role_id === 'sekbid_lead' && !id) await enforceSekbidScope(env, session.user, entity, candidate);
  if (data.custom_fields && typeof data.custom_fields === 'object') await validateCustomFields(env, entity, id, data.custom_fields);
  const now = nowIso();
  if (!id) clean[key] = uuid();
  clean.updated_at = now;
  if (!id) clean.created_at = now;
  if (SCHEMA[entity].includes('is_archived')) clean.is_archived = 'FALSE';
  const saved = { ...(existing || {}), ...clean };
  await putRecord(env, entity, saved);
  if (data.custom_fields && typeof data.custom_fields === 'object') await saveCustomFields(env, entity, saved[key], data.custom_fields, session.user);
  await audit(env, session.user, id ? 'edit' : 'add', entity, saved[key], 'Data diperbarui.');
  return stripSecrets(saved);
}
async function saveManyProker(env, req) {
  const session = await auth(env, req.token);
  await requirePermission(env, session.user, 'Proker', 'can_add');
  const records = req.records;
  if (!Array.isArray(records) || !records.length) throw new ApiError('Tambahkan setidaknya satu kegiatan.');
  if (records.length > 100) throw new ApiError('Maksimal 100 kegiatan per batch.');
  const now = nowIso();
  const prepared = [];
  for (let i=0;i<records.length;i++) {
    const data = records[i];
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ApiError(`Data kegiatan ke-${i+1} tidak valid.`);
    if (String(data.proker_id || '').trim()) throw new ApiError('Batch hanya dapat menambahkan Proker baru.');
    await enforceSekbidScope(env, session.user, 'Proker', data);
    const clean = sanitizeRecord('Proker', data);
    await validateRecord(env, 'Proker', clean);
    clean.proker_id=uuid(); clean.created_at=now; clean.updated_at=now; clean.is_archived='FALSE';
    prepared.push(clean);
  }
  const statements = [];
  for (const record of prepared) {
    const search = Object.values(record).map(asString).join(' ').toLowerCase().slice(0,20000);
    statements.push(env.DB.prepare('INSERT INTO osim_records(entity,record_id,data_json,search_text,updated_at) VALUES(?,?,?,?,?)')
      .bind('Proker',record.proker_id,JSON.stringify(record),search,now));
    const log={log_id:uuid(),actor_user_id:session.user.user_id,actor_username:session.user.username,action:'add',module:'Proker',record_id:record.proker_id,summary:'Data ditambahkan melalui input massal.',timestamp:now,ip_hint:''};
    statements.push(env.DB.prepare('INSERT INTO osim_records(entity,record_id,data_json,search_text,updated_at) VALUES(?,?,?,?,?)')
      .bind('Activity_Log',log.log_id,JSON.stringify(log),Object.values(log).map(asString).join(' ').toLowerCase(),now));
  }
  await env.DB.batch(statements);
  return { saved:prepared.length, items:prepared };
}
async function archiveRecord(env, req) {
  const session = await auth(env, req.token);
  const entity = String(req.entity || '');
  ensureEntity(entity);
  await requirePermission(env, session.user, entity, 'can_archive');
  if (['Users','Roles','Permissions','Activity_Log','Backup_Log'].includes(entity)) throw new ApiError('Data sistem ini tidak dapat diarsipkan dari menu umum.');
  const key=PRIMARY_KEYS[entity], id=String(req.id||'');
  if (!id) throw new ApiError('ID data tidak ditemukan.');
  const row=await findById(env,entity,key,id);
  if (!row) throw new ApiError('Data tidak ditemukan.',404);
  await enforceSekbidScope(env, session.user, entity, row);
  row.is_archived='TRUE'; row.updated_at=nowIso();
  if (SCHEMA[entity].includes('status')) row.status='archived';
  await putRecord(env,entity,row);
  await audit(env,session.user,'archive',entity,id,'Data diarsipkan.');
  return { archived:true, id };
}
async function createAccount(env, req) {
  const session=await auth(env,req.token);
  if (session.user.role_id!=='super_admin') throw new ApiError('Hanya Super Admin yang dapat membuat akun.',403);
  const username=String(req.username||'').trim(), password=String(req.password||''), role=String(req.role_id||'member');
  if (!username || username.length<3) throw new ApiError('Username minimal 3 karakter.');
  if (username===APP.superAdminUsername) throw new ApiError('Username tersebut dicadangkan untuk Super Admin utama.');
  const dupe=await env.DB.prepare("SELECT record_id FROM osim_records WHERE entity='Users' AND json_extract(data_json,'$.username')=? LIMIT 1").bind(username).first();
  if (dupe) throw new ApiError('Username sudah digunakan.');
  if (password.length<12) throw new ApiError('Password awal minimal 12 karakter.');
  if (role==='super_admin') throw new ApiError('Hak akses Super Admin tidak dapat diubah.');
  if (!await findById(env,'Roles','role_id',role)) throw new ApiError('Role tidak ditemukan.');
  const now=nowIso();
  const user={user_id:uuid(),username,display_name:String(req.display_name||username),member_id:String(req.member_id||''),role_id:role,status:'active',password_hash:await passwordHash(password),password_salt:'',must_change_password:'TRUE',created_at:now,updated_at:now,last_login_at:'',is_archived:'FALSE'};
  await putRecord(env,'Users',user);
  await audit(env,session.user,'create_account','Users',user.user_id,`Akun dibuat: ${username}`);
  return safeUser(user);
}
async function setUserPassword(env, req) {
  const session=await auth(env,req.token);
  if (session.user.role_id!=='super_admin') throw new ApiError('Hanya Super Admin yang dapat mengatur ulang akun.',403);
  const user=await findById(env,'Users','user_id',String(req.user_id||''));
  if (!user) throw new ApiError('Akun tidak ditemukan.',404);
  const password=String(req.password||'');
  if (password.length<12) throw new ApiError('Password minimal 12 karakter.');
  user.password_hash=await passwordHash(password); user.password_salt=''; user.must_change_password='TRUE'; user.updated_at=nowIso();
  await putRecord(env,'Users',user);
  await env.DB.prepare('DELETE FROM osim_sessions WHERE user_id=?').bind(user.user_id).run();
  await audit(env,session.user,'reset_password','Users',user.user_id,'Password akun diatur ulang.');
  return { updated:true };
}
async function permissionSave(env, req) {
  const session=await auth(env,req.token);
  if (session.user.role_id!=='super_admin') throw new ApiError('Hanya Super Admin yang dapat mengubah hak akses.',403);
  const role=String(req.role_id||''), module=String(req.module||'');
  if (role==='super_admin') throw new ApiError('Hak akses Super Admin tidak dapat diubah.');
  if (!await findById(env,'Roles','role_id',role)) throw new ApiError('Role tidak ditemukan.');
  const restricted=['Users','Settings','Roles','Permissions','Field_Config','Field_Values','Activity_Log','Backup_Log'];
  if (restricted.includes(module)) throw new ApiError('Izin untuk modul sistem terlindungi tidak dapat diberikan.');
  if (module!=='dashboard' && !Object.prototype.hasOwnProperty.call(SCHEMA,module)) throw new ApiError('Modul tidak valid.');
  const rows=await allRows(env,'Permissions');
  const existing=rows.find(p=>p.role_id===role&&p.module===module);
  const patch={role_id:role,module,can_view:req.can_view?'TRUE':'FALSE',can_add:req.can_add?'TRUE':'FALSE',can_edit:req.can_edit?'TRUE':'FALSE',can_archive:req.can_archive?'TRUE':'FALSE',can_approve:req.can_approve?'TRUE':'FALSE',updated_at:nowIso(),is_archived:'FALSE'};
  if (existing) Object.assign(existing,patch);
  else { patch.permission_id=uuid(); patch.created_at=nowIso(); }
  await putRecord(env,'Permissions',existing||patch);
  await audit(env,session.user,'permission_update','Permissions',`${role}:${module}`,'Hak akses diperbarui.');
  return { saved:true };
}
async function settingsSave(env, req) {
  const session=await auth(env,req.token);
  if (session.user.role_id!=='super_admin') throw new ApiError('Hanya Super Admin yang dapat mengubah pengaturan global.',403);
  const key=String(req.key||'').trim();
  if (!/^[a-z0-9_]{2,60}$/.test(key)) throw new ApiError('Kunci pengaturan tidak valid.');
  const rows=await allRows(env,'Settings');
  const found=rows.find(r=>r.setting_key===key);
  const patch={setting_key:key,setting_value:safeCell(req.value),value_type:String(req.value_type||'text'),description:String(req.description||''),updated_at:nowIso(),updated_by:session.user.user_id,is_archived:'FALSE'};
  if (found) Object.assign(found,patch);
  await putRecord(env,'Settings',found||patch);
  await audit(env,session.user,'settings_update','Settings',key,'Pengaturan diperbarui.');
  return { saved:true };
}
async function dashboardSummary(env, req) {
  const session=await auth(env,req.token), user=session.user, out={};
  const readable=['Members','Sekbid','Proker','Tasks','Calendar','Meetings','Attendance','Letters','Transactions','Inventory','Documents','Reports'];
  for (const entity of readable) if (await can(env,user,entity,'can_view')) out[entity]=(await applyUserScope(env,user,entity,await allRows(env,entity))).filter(r=>!truth(r.is_archived)).length;
  if (await can(env,user,'Transactions','can_view')) {
    const tx=(await applyUserScope(env,user,'Transactions',await allRows(env,'Transactions'))).filter(r=>!truth(r.is_archived)&&String(r.status).toLowerCase()!=='void');
    out.finance={
      income:tx.filter(r=>['masuk','income'].includes(String(r.transaction_type).toLowerCase())).reduce((sum,r)=>sum+(Number(r.amount)||0),0),
      expense:tx.filter(r=>['keluar','expense'].includes(String(r.transaction_type).toLowerCase())).reduce((sum,r)=>sum+(Number(r.amount)||0),0)
    };
  }
  out.pendingTasks=await can(env,user,'Tasks','can_view')?(await applyUserScope(env,user,'Tasks',await allRows(env,'Tasks'))).filter(r=>!['Selesai','selesai','done'].includes(String(r.status))&&!truth(r.is_archived)).length:null;
  out.user=safeUser(user);
  return out;
}

async function uploadFile(env, req) {
  const session=await auth(env,req.token), user=session.user;
  const contextEntity=String(req.context_entity||'');
  const contextField=String(req.context_field||'');
  const contextId=String(req.context_record_id||'').trim();
  const uploadTargets={
    'Members:photo_file_id':{category:'profile_photo',access:'member_photo'},
    'Letters:file_id':{category:'letter',access:'private'},
    'Documents:file_id':{category:'document',access:'private'},
    'Reports:file_id':{category:'report',access:'private'},
    'Transactions:proof_file_id':{category:'finance_proof',access:'private'},
    'Tasks:attachment_file_id':{category:'task_attachment',access:'private'}
  };
  const target=uploadTargets[`${contextEntity}:${contextField}`];
  if(!target) throw new ApiError('Tujuan unggahan tidak dikenal atau tidak diizinkan.',403);
  let contextRecord=null;
  if(contextId){
    await requirePermission(env,user,contextEntity,'can_edit');
    contextRecord=await findById(env,contextEntity,PRIMARY_KEYS[contextEntity],contextId);
    if(!contextRecord) throw new ApiError('Data tujuan unggahan tidak ditemukan.',404);
    await enforceSekbidScope(env,user,contextEntity,contextRecord);
  } else {
    await requirePermission(env,user,contextEntity,'can_add');
  }
  const memberPhoto=target.category==='profile_photo';
  const originalName=String(req.file_name||'file').replace(/[\\/\0]/g,'_').slice(0,180);
  const mime=String(req.mime_type||'application/octet-stream').slice(0,120);
  const bytes=fromBase64(req.base64);
  if(!bytes.length) throw new ApiError('Isi file kosong.');
  if(bytes.length>APP.maxUploadBytes) throw new ApiError('Ukuran file maksimal 4 MB per unggahan.');
  if(memberPhoto && !/^image\/(jpeg|png|webp|gif)$/i.test(mime)) throw new ApiError('Foto profil harus berupa JPG, PNG, WebP, atau GIF.');
  const now=nowIso();
  const uploaded=[];
  const uploadOne=async (buffer,fileName,contentType,category,access) => {
    if(!buffer.length || buffer.length>APP.maxUploadBytes) throw new ApiError('Ukuran file tidak valid atau melebihi 4 MB.');
    const fileId=uuid();
    const key=buildStorageKey(category,fileId,fileName);
    const checksum=await sha256BytesHex(buffer);
    await env.OSIM_FILES.put(key,buffer,{httpMetadata:{contentType}});
    const record={
      file_id:fileId,file_name:fileName,mime_type:contentType,size_bytes:buffer.length,
      drive_file_id:'',uploaded_by:user.user_id,uploaded_at:now,access_level:access,is_archived:'FALSE',
      storage_provider:'r2',storage_bucket:'osim-workspace-files',storage_key:key,file_category:category,
      checksum_sha256:checksum,migration_status:'uploaded',migrated_at:now
    };
    uploaded.push(record);
    await putRecord(env,'File_Registry',record);
    return record;
  };
  try {
    const original=await uploadOne(bytes,originalName,mime,target.category,target.access);
    let thumbnail=null;
    if(memberPhoto){
      const thumb=fromBase64(req.thumbnail_base64);
      const thumbMime=String(req.thumbnail_mime_type||'').toLowerCase();
      if(thumbMime!=='image/jpeg') throw new ApiError('Thumbnail foto gagal dibuat. Pilih ulang foto untuk mencoba lagi.');
      if(thumb.length>512*1024) throw new ApiError('Thumbnail foto belum cukup terkompresi; unggahan dibatalkan.');
      thumbnail=await uploadOne(thumb,String(req.thumbnail_file_name||'foto-thumbnail.jpg').replace(/[\\/\0]/g,'_').slice(0,180),thumbMime,'profile_thumbnail','member_photo');
    }
    await audit(env,user,'upload_file','File_Registry',original.file_id,`File diunggah ke R2 (${target.category}): ${originalName}`);
    return {file_id:original.file_id,file_name:originalName,mime_type:mime,size_bytes:bytes.length,...(memberPhoto?{photo_thumbnail_file_id:thumbnail.file_id}:{})};
  } catch(error) {
    for(const item of uploaded){
      try{await env.OSIM_FILES.delete(item.storage_key);}catch{}
      try{await env.DB.prepare('DELETE FROM osim_records WHERE entity=? AND record_id=?').bind('File_Registry',item.file_id).run();}catch{}
    }
    throw error;
  }
}
async function downloadFile(env, req) {
  const session=await auth(env,req.token), user=session.user;
  const rec=await findById(env,'File_Registry','file_id',String(req.file_id||''));
  if (!rec || truth(rec.is_archived)) throw new ApiError('File tidak ditemukan.',404);
  const [docs,letters,reports,transactions,members,tasks]=await Promise.all([
    allRows(env,'Documents'),allRows(env,'Letters'),allRows(env,'Reports'),allRows(env,'Transactions'),allRows(env,'Members'),allRows(env,'Tasks')
  ]);
  const doc=docs.find(r=>r.file_id===rec.file_id), letter=letters.find(r=>r.file_id===rec.file_id), report=reports.find(r=>r.file_id===rec.file_id),
    tx=transactions.find(r=>r.proof_file_id===rec.file_id), member=members.find(r=>r.photo_file_id===rec.file_id||r.photo_thumbnail_file_id===rec.file_id), task=tasks.find(r=>r.attachment_file_id===rec.file_id);
  const memberPhoto=!!member||String(rec.access_level||'').toLowerCase()==='member_photo';
  if (memberPhoto) { if (member) await enforceSekbidScope(env,user,'Members',member); await requirePermission(env,user,'Members','can_view'); }
  if (doc) {
    await requirePermission(env,user,'Documents','can_view');
    await enforceSekbidScope(env,user,'Documents',doc);
    const level=String(doc.access_level||'private').toLowerCase();
    if (level==='admin' && user.role_id!=='super_admin' && !['chair','advisor','secretary'].includes(user.role_id)) throw new ApiError('Tidak memiliki izin mengakses dokumen ini.',403);
    if (level==='private' && user.role_id!=='super_admin' && doc.owner_member_id!==user.member_id && rec.uploaded_by!==user.user_id) throw new ApiError('Dokumen ini bersifat pribadi.',403);
  } else if (letter) { await enforceSekbidScope(env,user,'Letters',letter); await requirePermission(env,user,'Letters','can_view'); }
  else if (report) { await enforceSekbidScope(env,user,'Reports',report); await requirePermission(env,user,'Reports','can_view'); }
  else if (tx) { await enforceSekbidScope(env,user,'Transactions',tx); await requirePermission(env,user,'Transactions','can_view'); }
  else if (task) { await enforceSekbidScope(env,user,'Tasks',task); await requirePermission(env,user,'Tasks','can_view'); }
  else if (!memberPhoto && user.role_id!=='super_admin' && rec.uploaded_by!==user.user_id) throw new ApiError('File ini hanya dapat diakses pengunggah dan Super Admin.',403);
  const legacyDriveRef=String(rec.drive_file_id||'');
  const key=rec.storage_provider==='r2'&&rec.storage_key?String(rec.storage_key):legacyDriveRef.startsWith('r2:')?legacyDriveRef.slice(3):'';
  if (!key) throw new ApiError('File lama masih tersimpan di Google Drive dan belum dipindahkan ke Cloudflare R2. Ikuti panduan migrasi lampiran.',409);
  if (key.startsWith('/') || key.split('/').includes('..')) throw new ApiError('Lokasi penyimpanan file tidak valid.',500);
  const object=await env.OSIM_FILES.get(key);
  if (!object) throw new ApiError('Berkas tidak ditemukan di penyimpanan.',404);
  const bytes=new Uint8Array(await object.arrayBuffer());
  if (bytes.length>APP.maxUploadBytes) throw new ApiError('File lebih dari 4 MB; unduh melalui prosedur arsip.');
  return {file_name:rec.file_name,mime_type:rec.mime_type,base64:toBase64(bytes)};
}
async function backup(env, req) {
  const session=await auth(env,req.token);
  if (session.user.role_id!=='super_admin') throw new ApiError('Hanya Super Admin yang dapat membuat backup.',403);
  const snapshot={format:'ruang-osim-d1-backup-v1',created_at:nowIso(),entities:{}};
  for (const entity of Object.keys(SCHEMA)) snapshot.entities[entity]=await allRows(env,entity);
  const id=uuid(), created=new Date(), fileName=`OSIM-Workspace-Backup-${created.toISOString().replace(/[:.]/g,'-')}.json`, key=buildDatabaseBackupKey(created,id);
  const bytes=new TextEncoder().encode(JSON.stringify(snapshot));
  await env.OSIM_FILES.put(key,bytes,{httpMetadata:{contentType:'application/json'}});
  const record={backup_id:id,backup_type:'Cloudflare D1 JSON snapshot',file_id:key,created_by:session.user.user_id,created_at:nowIso(),status:'success',notes:'Salinan logis seluruh tabel OSIM; file biner R2 tetap berada di bucket.'};
  await putRecord(env,'Backup_Log',record);
  await audit(env,session.user,'backup','Backup_Log',id,'Backup database dibuat.');
  return {backup_id:id,file_name:fileName};
}

async function dispatch(env, req, request) {
  const action=String(req.action||'');
  switch(action) {
    case 'health': return {ok:true,app:APP.name,status:'online',timestamp:nowIso()};
    case 'setupStatus': return setupStatus(env);
    case 'bootstrap': return bootstrap(env,req);
    case 'login': return login(env,req,request);
    case 'logout': return logout(env,req);
    case 'me': return me(env,req);
    case 'changePassword': return changePassword(env,req);
    case 'list': return listRecords(env,req);
    case 'save': return saveRecord(env,req);
    case 'saveManyProker': return saveManyProker(env,req);
    case 'archive': return archiveRecord(env,req);
    case 'createAccount': return createAccount(env,req);
    case 'setUserPassword': return setUserPassword(env,req);
    case 'permissionSave': return permissionSave(env,req);
    case 'settingsSave': return settingsSave(env,req);
    case 'summary': return dashboardSummary(env,req);
    case 'uploadFile': return uploadFile(env,req);
    case 'downloadFile': return downloadFile(env,req);
    case 'backup': return backup(env,req);
    default: throw new ApiError('Aksi API tidak dikenal.',404);
  }
}

export default {
  async fetch(request, env) {
    let headers;
    try { headers=corsHeaders(request,env); }
    catch (error) { return json({ok:false,error:error.message},error.status||403); }
    if (request.method==='OPTIONS') return new Response(null,{status:204,headers});
    if (request.method==='GET') {
      const url=new URL(request.url);
      if (!url.search || url.searchParams.get('action')==='health') return json({ok:true,app:APP.name,status:'online',timestamp:nowIso()},200,headers);
      return json({ok:false,error:'Gunakan POST untuk operasi API.'},405,headers);
    }
    if (request.method!=='POST') return json({ok:false,error:'Metode tidak diizinkan.'},405,headers);
    const contentLength=Number(request.headers.get('Content-Length')||0);
    if (contentLength>APP.maxRequestBytes) return json({ok:false,error:'Permintaan terlalu besar.'},413,headers);
    try {
      requireEnv(env);
      const raw=await request.text();
      if (!raw || raw.length>APP.maxRequestBytes) throw new ApiError('Permintaan kosong atau terlalu besar.',413);
      let req;
      try { req=JSON.parse(raw); } catch { throw new ApiError('Format JSON tidak valid.'); }
      const result=await dispatch(env,req,request);
      return json({ok:true,data:result},200,headers);
    } catch (error) {
      const status=error instanceof ApiError ? error.status : 500;
      const message=error instanceof ApiError ? error.message : 'Terjadi kesalahan server. Periksa log Cloudflare untuk detail.';
      if (status>=500) console.error('OSIM API error',error);
      return json({ok:false,error:message},200,headers);
    }
  }
};
