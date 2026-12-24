(function () {
  const UI = window.OSIM_UI;
  const API = window.OSIM_API;
  const AUTH = window.OSIM_AUTH;
  const MOD = window.OSIM_MODULES;
  const MEMBER_DIRECTORY = window.OSIM_MEMBER_DIRECTORY;
  const NAV = window.OSIM_NAV;
  const ASSET_BASE = window.location.pathname.indexOf(window.OSIM_CONFIG.BASE_PATH) === 0
    ? window.OSIM_CONFIG.BASE_PATH
    : '';
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => Array.from(root.querySelectorAll(s));
  const S = { user:null, permissions:{}, route:'dashboard', currentRows:[], currentTotal:0, offset:0, query:'', limit:100, theme:localStorage.getItem('osim_theme') || window.OSIM_CONFIG.DEFAULT_THEME, settings:{}, fieldConfigs:[], lookupMaps:{}, memberPhotoCache:new Map(), memberPhotoPending:new Map(), memberPhotoFailures:new Set(), memberPhotoErrorsNotified:false };
  function clearMemberPhotoCache() { S.memberPhotoCache.clear();S.memberPhotoPending.clear();S.memberPhotoFailures.clear();S.memberPhotoErrorsNotified=false; }
  const roleNames = {super_admin:'Super Admin',advisor:'Pembina',chair:'Ketua OSIM',vice_chair:'Wakil Ketua',secretary:'Sekretaris',treasurer:'Bendahara',sekbid_lead:'Ketua Sekbid',member:'Anggota'};
  const ROUTE_SLUGS = Object.freeze({
    dashboard:'dasbor', Members:'pengurus', Sekbid:'sekbid', Member_Roles:'riwayat-jabatan', Periods:'periode',
    Proker:'program-kerja', Calendar:'kalender', Tasks:'tugas', Meetings:'rapat', Attendance:'presensi',
    Announcements:'pengumuman', Letters:'surat', Transactions:'keuangan', Finance_Categories:'kategori-keuangan',
    Inventory:'inventaris', Inventory_Loans:'peminjaman-inventaris', Inventory_Movements:'riwayat-mutasi',
    Documents:'dokumen', Reports:'laporan', Users:'akun', Settings:'pengaturan'
  });
  const ROUTE_KEYS = Object.fromEntries(Object.entries(ROUTE_SLUGS).map(([key, slug])=>[slug,key]));
  ROUTE_KEYS.dashboard = 'dashboard'; // Alias lama tetap dikenali.

  function getBasePath() {
    const configured=String(window.OSIM_CONFIG.BASE_PATH||'').trim().replace(/\/$/,'');
    if(!configured)return '';
    const path=window.location.pathname;
    return path===configured||path.startsWith(configured+'/')?configured:'';
  }
  function restoreFallbackRoute() {
    const params=new URLSearchParams(window.location.search);
    const fallback=params.get('__route');
    if(!fallback)return;
    params.delete('__route');
    const routePath=fallback.startsWith('/')?fallback:`/${fallback}`;
    const next=`${getBasePath()}${routePath}${params.toString()?`?${params.toString()}`:''}${window.location.hash}`;
    history.replaceState({routeFallback:true},'',next);
  }
  function routeFromLocation() {
    let path=window.location.pathname;
    try{path=decodeURIComponent(path);}catch(_){}
    path=path.slice(getBasePath().length).replace(/\/+$/,'')||'/';
    if(path==='/')return 'dashboard';
    const slug=path.slice(1).toLowerCase();
    return ROUTE_KEYS[slug]||null;
  }
  function routeUrl(route) {
    const slug=ROUTE_SLUGS[route]||ROUTE_SLUGS.dashboard;
    return `${getBasePath()}/${slug}`;
  }
  function restoreCurrentRoute(showUnknownNotice=false) {
    const route=routeFromLocation();
    if(!route){navigate('dashboard',{replace:true});if(showUnknownNotice)UI.toast('Alamat halaman tidak dikenal. Dashboard dibuka.','error');return;}
    navigate(route,{history:false});
  }

  function showLoading(label='Memuat…') { $('#app').innerHTML = `<div class="boot-screen"><img class="brand-logo boot-logo" src="${ASSET_BASE}/assets/images/brand/logo.svg" alt="Logo OSIM"><div class="boot-copy">${UI.esc(label)}</div></div>`; }
  function applyTheme(theme) {
    S.theme=theme; localStorage.setItem('osim_theme',theme);
    const actual=theme==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):theme;
    document.documentElement.setAttribute('data-theme',actual);
  }
  async function boot() {
    applyTheme(S.theme);
    if (!API.url) return renderConnection();
    showLoading('Menghubungkan ke ruang kerja…');
    try {
      await API.health();
      const status=await API.setupStatus();
      if(!status.database_ready) return renderDatabaseMissing();
      if(!status.admin_created) return renderBootstrap();
      if(AUTH.isLoggedIn()) {
        try { const me=await API.me(AUTH.token()); S.user=me.user; S.permissions=me.permissions||{}; AUTH.setUser(me.user); return renderApp(); }
        catch(_) { AUTH.clear(); API.clearCache(); }
      }
      renderLogin();
    } catch(e) { renderConnection(e.message); }
  }
  function renderConnection(error='') {
    $('#app').innerHTML=`<div class="auth-screen"><section class="auth-art"><div class="auth-brand"><img class="brand-logo" src="${ASSET_BASE}/assets/images/brand/logo.svg" alt="Logo OSIM"></div><div class="auth-art-copy"><div class="eyebrow">SISTEM MANAJEMEN ORGANISASI</div><h1>Semua urusan OSIM, dalam satu ruang.</h1><p>Kelola kepengurusan, program kerja, agenda, administrasi, keuangan, dan arsip dengan alur yang lebih tertata.</p></div><div class="auth-art-foot">Ruang kerja internal organisasi · ${new Date().getFullYear()}</div></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">PENGATURAN AWAL</div><h2>Hubungkan backend</h2><p class="subcopy">Masukkan URL Cloudflare Worker yang sudah di-deploy. URL ini bukan rahasia dan disimpan di browser.</p><form id="connection-form" class="form-stack"><div class="form-field"><label>URL Cloudflare Worker</label><input id="api-url" type="url" placeholder="https://osim-workspace-api.NAMA-AKUN.workers.dev" value="${UI.esc(API.url)}" required></div><div class="auth-error ${error?'show':''}">${UI.esc(error)}</div><button class="button button-primary button-block" type="submit">${UI.icon('refresh')} Uji koneksi</button></form><div class="setup-note">Gunakan alamat Worker dari Cloudflare. Proteksi data dilakukan di backend melalui sesi, hak akses, validasi, dan pembatasan permintaan.</div><p class="form-hint">Petunjuk lengkap tersedia di <b>docs/INSTALL.md</b>.</p></div></section></div>`;
    $('#connection-form').addEventListener('submit',async e=>{e.preventDefault();const url=$('#api-url').value.trim();API.setUrl(url);const btn=e.submitter;btn.disabled=true;btn.textContent='Menguji…';try{await API.health();await boot();}catch(err){renderConnection(err.message);}});
  }
  function renderDatabaseMissing() {
    $('#app').innerHTML=`<div class="auth-screen"><section class="auth-art"><div class="auth-brand"><img class="brand-logo" src="${ASSET_BASE}/assets/images/brand/logo.svg" alt="Logo OSIM"></div><div class="auth-art-copy"><div class="eyebrow">DATABASE SETUP</div><h1>Siapkan ruang data organisasi.</h1><p>Database Cloudflare D1 telah terhubung, tetapi belum ada akun Super Admin yang aktif.</p></div><div class="auth-art-foot">Cloudflare D1 · Cloudflare Workers · GitHub Pages</div></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">LANGKAH PERTAMA</div><h2>Database belum disiapkan</h2><p class="subcopy">Pastikan migrasi D1 sudah dijalankan dari folder <b>cloudflare/</b> menggunakan Wrangler.</p><div class="setup-note">Buat kunci bootstrap satu kali dari perangkat pengelola menggunakan skrip di folder <b>perangkat/</b>.</div><button id="recheck-db" class="button button-primary button-block">${UI.icon('refresh')} Periksa kembali</button></div></section></div>`;
    $('#recheck-db').onclick=boot;
  }
  function renderBootstrap() {
    $('#app').innerHTML=`<div class="auth-screen"><section class="auth-art"><div class="auth-brand"><img class="brand-logo" src="${ASSET_BASE}/assets/images/brand/logo.svg" alt="Logo OSIM"></div><div class="auth-art-copy"><div class="eyebrow">AKUN PERTAMA</div><h1>Bangun fondasi yang aman sejak awal.</h1><p>Akun Super Admin dibuat satu kali melalui kunci bootstrap. Setelah akun dibuat, pendaftaran awal otomatis ditutup.</p></div><div class="auth-art-foot">Akun khusus pemilik sistem</div></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">BOOTSTRAP SUPER ADMIN</div><h2>Buat akun utama</h2><p class="subcopy">Username sudah ditetapkan. Buat password pribadi yang kuat dan simpan dengan aman.</p><div class="form-field"><label>Username Super Admin</label><input value="${UI.esc(window.OSIM_CONFIG.SUPER_ADMIN_USERNAME)}" readonly></div><form id="bootstrap-form" class="form-stack" style="margin-top:14px"><div class="form-field"><label>Kunci bootstrap sekali pakai</label><input id="bootstrap-key" autocomplete="off" required placeholder="Tempel kunci bootstrap"></div><div class="form-field"><label>Password Super Admin</label><input id="bootstrap-password" type="password" minlength="12" required autocomplete="new-password" placeholder="Minimal 12 karakter"></div><div class="form-field"><label>Ulangi password</label><input id="bootstrap-confirm" type="password" minlength="12" required autocomplete="new-password" placeholder="Ulangi password"></div><div id="bootstrap-error" class="auth-error"></div><button class="button button-primary button-block" type="submit">${UI.icon('shield')} Buat Super Admin</button></form><div class="setup-note">Kunci berlaku 30 menit dan hanya dapat digunakan sekali. Jangan bagikan kunci atau password kepada siapa pun.</div></div></section></div>`;
    $('#bootstrap-form').onsubmit=async e=>{e.preventDefault();const password=$('#bootstrap-password').value;if(password!==$('#bootstrap-confirm').value)return showFormError('bootstrap-error','Konfirmasi password tidak sama.');const btn=e.submitter;btn.disabled=true;btn.textContent='Membuat akun…';try{const session=await API.bootstrap($('#bootstrap-key').value.trim(),password);clearMemberPhotoCache();AUTH.set(session);S.user=session.user;const me=await API.me(session.token);S.permissions=me.permissions||{};renderApp();UI.toast('Super Admin berhasil dibuat.','success');}catch(err){showFormError('bootstrap-error',err.message);btn.disabled=false;btn.innerHTML=`${UI.icon('shield')} Buat Super Admin`;}};
  }
  function renderLogin(error='') {
    const params=new URLSearchParams(window.location.search);
    const username=params.get('username')||'';
    if(params.has('username')){
      params.delete('username');
      const query=params.toString();
      history.replaceState(history.state,'',`${window.location.pathname}${query?`?${query}`:''}${window.location.hash}`);
    }
    $('#app').innerHTML=`<div class="auth-screen"><section class="auth-art"><div class="auth-brand"><img class="brand-logo" src="${ASSET_BASE}/assets/images/brand/logo.svg" alt="Logo OSIM"></div><div class="auth-art-copy"><div class="eyebrow">SISTEM MANAJEMEN ORGANISASI</div><h1>Organisasi yang tertata, langkah yang lebih jelas.</h1><p>Satu tempat untuk berkoordinasi, menyusun program kerja, mengelola administrasi, dan menyimpan sejarah kepengurusan.</p></div><div class="auth-art-foot">Akses internal pengurus OSIM · ${new Date().getFullYear()}</div></section><section class="auth-panel"><div class="auth-card"><div class="eyebrow">SELAMAT DATANG KEMBALI</div><h2>Pengurus OSIM</h2><p class="subcopy">Gunakan akun yang dibuat oleh Admin.</p><form id="login-form" class="form-stack"><div class="form-field"><label>Username</label><input id="login-username" autocomplete="username" required placeholder="Masukkan username" value="${UI.esc(username)}"></div><div class="form-field"><label>Password</label><input id="login-password" type="password" autocomplete="current-password" required placeholder="Masukkan password"></div><div id="login-error" class="auth-error ${error?'show':''}">${UI.esc(error)}</div><button class="button button-primary button-block" type="submit">Masuk ${UI.icon('chevron')}</button></form><div class="setup-note">Akun tidak dapat dibuat melalui halaman ini. Hubungi Admin atau sekretaris OSIM apabila belum memiliki akun.</div><div class="form-hint">Login QR berpasangan akan ditambahkan setelah proses autentikasi dasar selesai diuji di deployment organisasi.</div></div></section></div>`;
    $('#login-form').onsubmit=async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;btn.textContent='Memverifikasi…';try{const session=await API.login($('#login-username').value,$('#login-password').value);clearMemberPhotoCache();AUTH.set(session);S.user=session.user;const me=await API.me(session.token);S.permissions=me.permissions||{};renderApp();UI.toast('Berhasil masuk.','success');}catch(err){showFormError('login-error',err.message);btn.disabled=false;btn.textContent='Masuk';}};
  }
  function showFormError(id,msg){const el=$('#'+id);if(el){el.textContent=msg;el.classList.add('show');}}
  function can(module, action='view') {
    if(S.user?.role_id==='super_admin')return true;
    const p=S.permissions[module]||{}; return Boolean(p[action]);
  }
  function visibleNav() {
    return NAV.map(group=>({...group,items:group.items.filter(item=>item.key==='dashboard'||can(item.key,'view'))})).filter(g=>g.items.length);
  }
  function renderApp() {
    applyTheme(S.theme);
    const initials=UI.initials(S.user?.display_name||S.user?.username);
    $('#app').innerHTML=`<div class="app-shell"><aside class="sidebar" id="sidebar"><div class="side-brand"><img class="brand-logo" src="${ASSET_BASE}/assets/images/brand/logo.svg" alt="Logo OSIM"></div><div class="side-period"><i class="period-dot"></i><span>Ruang kerja internal</span></div><nav class="nav-scroll" id="side-nav"></nav><div class="sidebar-bottom"><div class="profile-mini"><div class="avatar">${UI.esc(initials)}</div><div class="profile-info"><strong>${UI.esc(S.user?.display_name||S.user?.username)}</strong><span>${UI.esc(roleNames[S.user?.role_id]||S.user?.role_id||'Pengurus')}</span></div><button class="icon-button" id="logout-button" title="Keluar">${UI.icon('logout')}</button></div></div></aside><main class="main-area"><header class="topbar"><div class="breadcrumb"><button class="icon-button mobile-menu" id="mobile-menu">${UI.icon('grid')}</button><span>Ruang OSIM</span>${UI.icon('chevron')}<strong id="breadcrumb-current">Dashboard</strong></div><div class="topbar-right"><div class="top-search">${UI.icon('search')}<input id="global-search" placeholder="Cari data…" aria-label="Pencarian global"></div><button class="icon-button" id="theme-toggle" title="Ganti tema">${UI.icon(S.theme==='dark'?'sun':'moon')}</button><button class="icon-button" id="profile-button" title="Ganti password">${UI.icon('shield')}</button></div></header><div class="content-wrap" id="page-content"></div></main></div>`;
    renderNav(); bindShell();
    const initialRoute=routeFromLocation();
    if(initialRoute)navigate(initialRoute,{replace:true});
    else {navigate('dashboard',{replace:true});UI.toast('Alamat halaman tidak dikenal. Dashboard dibuka.','error');}
    if (truth(S.user?.must_change_password)) openChangePassword(true);
  }
  function renderNav() {
    const nav=$('#side-nav');
    nav.innerHTML=visibleNav().map(g=>`<div class="nav-group"><div class="nav-label">${UI.esc(g.group)}</div>${g.items.map(i=>`<button class="nav-item ${S.route===i.key?'active':''}" data-nav="${UI.esc(i.key)}">${UI.icon(i.icon)}<span>${UI.esc(i.label)}</span></button>`).join('')}</div>`).join('');
  }
  function bindShell() {
    $('#side-nav').onclick=e=>{const btn=e.target.closest('[data-nav]');if(btn)navigate(btn.dataset.nav);};
    $('#logout-button').onclick=async()=>{try{await API.logout(AUTH.token());}catch(_){}AUTH.clear();API.clearCache();clearMemberPhotoCache();S.user=null;history.replaceState({route:'dashboard'},'',routeUrl('dashboard'));renderLogin();};
    $('#theme-toggle').onclick=()=>{const next=S.theme==='dark'?'light':'dark';applyTheme(next);$('#theme-toggle').innerHTML=UI.icon(next==='dark'?'sun':'moon');};
    $('#mobile-menu').onclick=()=>$('#sidebar').classList.toggle('open');
    $('#profile-button').onclick=()=>openChangePassword(false);
    $('#global-search').onkeydown=e=>{if(e.key==='Enter'){const mod=Object.keys(MOD).find(k=>can(k,'view'));if(mod){navigate(mod);setTimeout(()=>{const input=$('#table-search');if(input){input.value=e.target.value;input.dispatchEvent(new Event('input'));}},100);}}};
  }
  function navigate(route, options={}) {
    const valid=route==='dashboard'||route==='Users'||route==='Settings'||Boolean(MOD[route]);
    if(!valid){route='dashboard';options={...options,replace:true,history:true};}
    if((route==='Users'||route==='Settings')&&S.user?.role_id!=='super_admin'){
      UI.toast('Halaman ini hanya untuk Super Admin.','error');
      route='dashboard';options={...options,replace:true,history:true};
    }
    if(route!=='dashboard'&&route!=='Users'&&route!=='Settings'&&!can(route,'view')){
      UI.toast('Kamu tidak memiliki akses ke halaman ini.','error');
      route='dashboard';options={...options,replace:true,history:true};
    }
    if(options.history!==false){
      const nextUrl=routeUrl(route);
      if(window.location.pathname!==nextUrl||window.location.search){
        const method=options.replace?'replaceState':'pushState';
        history[method]({route},'',nextUrl);
      }
    }
    S.route=route; S.offset=0; S.query='';
    renderNav();
    const label=route==='dashboard'?'Dashboard':route==='Users'?'Manajemen Akun':route==='Settings'?'Pengaturan':(MOD[route]?.title||route);
    $('#breadcrumb-current').textContent=label;
    $('#sidebar').classList.remove('open');
    if(route==='dashboard')return renderDashboard();
    if(route==='Users')return renderUsers();
    if(route==='Settings')return renderSettings();
    if(!MOD[route]){UI.toast('Halaman tidak ditemukan.','error');return navigate('dashboard',{replace:true});}
    renderModule(route);
  }
  async function renderDashboard(forceRefresh=false) {
    const root=$('#page-content');
    root.innerHTML=`<div class="page-heading"><div><div class="eyebrow">RINGKASAN ORGANISASI</div><h1>Dashboard</h1><p>Ringkasan aktivitas dan ruang kerja pengurus OSIM.</p></div><div class="heading-actions"><button class="button button-secondary" id="dashboard-refresh">${UI.icon('refresh')} Perbarui</button></div></div><section class="welcome-card"><div><h2>Selamat datang, ${UI.esc(S.user?.display_name||'Pengurus')}.</h2><p>Kelola kegiatan dan tanggung jawab organisasi dengan lebih terarah.</p></div><div class="welcome-chip">${UI.icon('shield')} &nbsp;${UI.esc(roleNames[S.user?.role_id]||'Pengurus')}</div></section><div id="dashboard-stats" class="stats-grid"><div class="panel">Memuat ringkasan…</div></div><div class="dashboard-grid"><section class="panel"><div class="panel-head"><div><h3>Agenda terdekat</h3><p>Jadwal yang tercatat dalam kalender organisasi.</p></div><button class="panel-link" data-go="Calendar">Buka kalender</button></div><div id="dashboard-agenda" class="agenda-list"><span class="form-hint">Memuat agenda…</span></div></section><section class="panel"><div class="panel-head"><div><h3>Akses cepat</h3><p>Buka modul yang sering digunakan.</p></div></div><div class="quick-grid"><button class="quick-action" data-go="Proker"><span class="stat-icon">${UI.icon('target')}</span>Program kerja</button><button class="quick-action" data-go="Tasks"><span class="stat-icon blue">${UI.icon('check')}</span>Tugas</button><button class="quick-action" data-go="Meetings"><span class="stat-icon cyan">${UI.icon('messages')}</span>Rapat</button><button class="quick-action" data-go="Documents"><span class="stat-icon amber">${UI.icon('folder')}</span>Dokumen</button></div></section></div>`;
    $('#dashboard-refresh').onclick=()=>renderDashboard(true);
    $$('[data-go]').forEach(b=>b.onclick=()=>navigate(b.dataset.go));
    try {
      const data=await API.summary(AUTH.token(),{forceRefresh});
      const stats=[['Members','Pengurus','users',''],['Proker','Program kerja','target','blue'],['Tasks','Tugas aktif','check','cyan'],['Calendar','Agenda','calendar','amber']].filter(x=>Object.prototype.hasOwnProperty.call(data,x[0]));
      $('#dashboard-stats').innerHTML=stats.map(x=>`<article class="stat-card"><div class="stat-top"><span>${x[1]}</span><span class="stat-icon ${x[3]}">${UI.icon(x[2])}</span></div><div class="stat-value">${Number(data[x[0]]||0).toLocaleString('id-ID')}</div><div class="stat-foot">Data tercatat dalam sistem</div></article>`).join('')||'<div class="panel">Belum ada ringkasan yang dapat ditampilkan berdasarkan hak akses akun.</div>';
      if(can('Tasks','view')){$('#dashboard-stats').insertAdjacentHTML('beforeend',`<article class="stat-card"><div class="stat-top"><span>Tugas belum selesai</span><span class="stat-icon amber">${UI.icon('clock')}</span></div><div class="stat-value">${data.pendingTasks===null?'—':Number(data.pendingTasks||0).toLocaleString('id-ID')}</div><div class="stat-foot">Perlu ditindaklanjuti</div></article>`);}
      const agenda=can('Calendar','view')?await API.list(AUTH.token(),'Calendar',{limit:5,offset:0,forceRefresh}):{items:[]};
      const items=(agenda.items||[]).filter(x=>String(x.status).toLowerCase()!=='dibatalkan').sort((a,b)=>String(a.start_datetime||'').localeCompare(String(b.start_datetime||''))).slice(0,5);
      $('#dashboard-agenda').innerHTML=items.length?items.map(item=>{const dt=new Date(item.start_datetime);const valid=!Number.isNaN(dt.getTime());return `<div class="agenda-item"><div class="agenda-date"><strong>${valid?dt.getDate():'—'}</strong><span>${valid?dt.toLocaleDateString('id-ID',{month:'short'}):'Jadwal'}</span></div><div class="agenda-copy"><strong>${UI.esc(item.title)}</strong><span>${UI.esc(item.place||'Tempat belum ditentukan')} · ${valid?dt.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}):'Waktu belum ditentukan'}</span></div></div>`;}).join(''):'<div class="table-empty"><div class="empty-icon">'+UI.icon('calendar')+'</div><strong>Belum ada agenda</strong><span>Agenda yang ditambahkan akan tampil di sini.</span></div>';
    } catch(e) { $('#dashboard-stats').innerHTML=`<div class="panel">${UI.esc(e.message)}</div>`; }
  }
  async function renderModule(entity) {
    const mod=MOD[entity];
    const root=$('#page-content');
    if(entity==='Members') {
      S.offset=0;S.query='';
      root.innerHTML=`<div class="page-heading"><div><div class="eyebrow">${UI.esc(mod.group)}</div><h1>${UI.esc(mod.title)}</h1><p>${UI.esc(mod.description)}</p></div><div class="heading-actions">${can(entity,'add')?`<button class="button button-primary" id="add-record">${UI.icon('plus')} Tambah ${UI.esc(mod.singular)}</button>`:''}</div></div><div class="members-toolbar"><div class="table-toolbar-left"><div class="search-wrap">${UI.icon('search')}<input id="member-search" placeholder="Cari nama, jabatan, atau bidang…"></div><button class="button button-ghost" id="members-refresh">${UI.icon('refresh')} Perbarui</button></div><div class="table-toolbar-right"><button class="button button-ghost" id="export-csv">${UI.icon('download')} Ekspor CSV</button><button class="button button-ghost" id="member-view-toggle" type="button">▦ Kartu</button><select class="select-small" id="member-period" aria-label="Periode pengurus"><option value="">Semua periode</option></select><select class="select-small" id="member-sort" aria-label="Urutkan pengurus"><option value="name">Urutkan: Nama A–Z</option><option value="role">Urutkan: Jabatan</option><option value="unit">Urutkan: Bidang</option></select></div></div><div class="members-layout"><aside class="members-filters"><div class="members-filter-head"><h2>Filter Pengurus</h2><button class="panel-link" type="button" id="members-reset">Reset</button></div><div class="members-filter-group"><label for="member-name-filter">Nama pengurus</label><input class="members-filter-input" id="member-name-filter" placeholder="Ketik nama…"></div><div class="members-filter-group"><label>Bidang / Sekbid</label><div id="member-unit-options"><span class="form-hint">Memuat bidang…</span></div></div><div class="members-filter-group"><label>Status keaktifan</label><label class="members-check"><input type="checkbox" name="member-status" value="Aktif"> Aktif</label><label class="members-check"><input type="checkbox" name="member-status" value="Tidak Aktif"> Tidak aktif</label></div><div class="members-filter-group"><label for="member-role-filter">Jabatan</label><select class="members-filter-input" id="member-role-filter"><option value="">Semua jabatan</option></select></div></aside><section class="members-results"><div class="members-count"><span id="members-count">Memuat data pengurus…</span><span class="form-hint">Data dari database organisasi</span></div><div class="member-grid" id="records-table"><div class="table-empty"><div class="empty-icon">${UI.icon('refresh')}</div><strong>Memuat data pengurus</strong><span>Data diambil dari database organisasi.</span></div></div></section></div>`;
      $('#members-refresh').onclick=()=>loadModuleRows(entity,true);
      $('#add-record')?.addEventListener('click',()=>openRecordModal(entity,null));
      $('#export-csv').onclick=()=>exportCurrentCsv(entity);
      $('#member-search').addEventListener('input',renderMemberCards);
      $('#member-name-filter').addEventListener('input',renderMemberCards);
      $('#member-period').addEventListener('change',renderMemberCards);
      $('#member-sort').addEventListener('change',renderMemberCards);
      $('#member-role-filter').addEventListener('change',renderMemberCards);
      $$('input[name="member-status"]').forEach(input=>input.addEventListener('change',renderMemberCards));
      $('#member-unit-options').addEventListener('change',event=>{
        if(event.target.matches('input[name="member-unit"]'))renderMemberCards();
      });
      $('#members-reset').onclick=()=>{ $('#member-search').value='';$('#member-name-filter').value='';$('#member-role-filter').value='';$$('input[name="member-status"],input[name="member-unit"]').forEach(input=>input.checked=false);$('#member-period').value='';renderMemberCards(); };
      $('#member-view-toggle').onclick=event=>{const list=$('#records-table').classList.toggle('is-list');event.currentTarget.textContent=list?'☷ Daftar':'▦ Kartu';};
      await loadModuleRows(entity);
      return;
    }
    root.innerHTML=`<div class="page-heading"><div><div class="eyebrow">${UI.esc(mod.group)}</div><h1>${UI.esc(mod.title)}</h1><p>${UI.esc(mod.description)}</p></div><div class="heading-actions">${can(entity,'add')?`${entity==='Proker'?'<button class="button button-ghost" id="add-bulk-proker">Input massal</button>':''}<button class="button button-primary" id="add-record">${UI.icon('plus')} Tambah ${UI.esc(mod.singular)}</button>`:''}</div></div><section class="table-toolbar"><div class="table-toolbar-left"><div class="search-wrap">${UI.icon('search')}<input id="table-search" placeholder="Cari ${UI.esc(mod.title.toLowerCase())}…"></div><button class="button button-ghost" id="table-refresh">${UI.icon('refresh')} Perbarui</button></div><div class="table-toolbar-right"><button class="button button-ghost" id="export-csv">${UI.icon('download')} Ekspor CSV</button><span class="form-hint" id="record-count"></span></div></section><section class="table-card" id="records-table"><div class="table-empty"><div class="empty-icon">${UI.icon('refresh')}</div><strong>Memuat data</strong><span>Data diambil dari database organisasi.</span></div></section>`;
    $('#table-refresh').onclick=()=>loadModuleRows(entity,true);
    $('#add-record')?.addEventListener('click',()=>openRecordModal(entity,null));
    $('#add-bulk-proker')?.addEventListener('click',openBulkProkerModal);
    $('#export-csv').onclick=()=>exportCurrentCsv(entity);
    const search=$('#table-search');let timer;
    search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{S.query=search.value.trim();S.offset=0;loadModuleRows(entity);},250);});
    await loadModuleRows(entity);
  }
  async function loadModuleRows(entity, forceRefresh=false) {
    const card=$('#records-table'); if(!card)return;
    card.innerHTML='<div class="table-empty"><div class="empty-icon">'+UI.icon('refresh')+'</div><strong>Memuat data</strong><span>Mohon tunggu sebentar.</span></div>';
    try {
      const result=await API.list(AUTH.token(),entity,{limit:entity==='Members'?500:S.limit,offset:S.offset,q:S.query,forceRefresh});
      S.currentRows=result.items||[];S.currentTotal=result.total||0;
      await loadLookupMaps(entity,forceRefresh);
      if(entity==='Members') {
        populateMemberFilters(S.currentRows);
        renderMemberCards();
        return;
      }
      let fields=[];
      try { const f=await API.list(AUTH.token(),'Field_Config',{limit:500,offset:0,q:'',cacheTtlMs:API.CACHE_TTL.config,forceRefresh}); fields=(f.items||[]).filter(x=>x.module===entity&&String(x.status).toLowerCase()==='active'&&String(x.is_visible).toLowerCase()!=='false'); } catch(_) {}
      S.fieldConfigs=fields;
      renderTable(entity,S.currentRows,result,fields);
    } catch(e) {
      card.innerHTML=`<div class="table-empty"><div class="empty-icon">${UI.icon('alert')}</div><strong>Data belum dapat dimuat</strong><span>${UI.esc(e.message)}</span></div>`;
    }
  }
  function memberRelation(key,id,labelKey) {
    const row=S.lookupMaps[key]?.[id];
    return row?.[labelKey]||'';
  }
  function populateMemberFilters(rows) {
    const namedRows=rows.filter(row=>String(row.full_name||'').trim());
    const units=[...new Set(namedRows.map(row=>memberRelation('Sekbid',row.sekbid_id,'name')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
    const roles=MEMBER_DIRECTORY.positionOptions(namedRows);
    $('#member-unit-options').innerHTML=units.length?units.map((unit,index)=>`<label class="members-check"><input type="checkbox" name="member-unit" value="${UI.esc(unit)}"> ${UI.esc(unit)}</label>`).join(''):'<span class="form-hint">Belum ada data bidang.</span>';
    $('#member-role-filter').innerHTML='<option value="">Semua jabatan</option>'+roles.map(role=>`<option value="${UI.esc(role.value)}">${UI.esc(role.label)}</option>`).join('');
    const periodSelect=$('#member-period');
    const previous=periodSelect.value;
    const periods=Object.values(S.lookupMaps.Periods||{}).sort((a,b)=>String(b.start_date||'').localeCompare(String(a.start_date||'')));
    periodSelect.innerHTML='<option value="">Semua periode</option>'+periods.map(period=>`<option value="${UI.esc(period.period_id)}">${UI.esc(period.period_name||'Periode')}</option>`).join('');
    if(previous&&periods.some(period=>String(period.period_id)===previous))periodSelect.value=previous;
    else {
      const active=periods.find(period=>truth(period.is_active)||String(period.status||'').toLowerCase()==='aktif');
      if(active)periodSelect.value=active.period_id;
    }
  }
  function renderMemberCards() {
    const card=$('#records-table');
    if(!card)return;
    const nameQuery=String($('#member-name-filter')?.value||'').trim().toLocaleLowerCase('id');
    const searchQuery=String($('#member-search')?.value||'').trim().toLocaleLowerCase('id');
    const selectedUnits=$$('input[name="member-unit"]:checked').map(input=>input.value);
    const selectedStatuses=$$('input[name="member-status"]:checked').map(input=>input.value);
    const selectedRole=$('#member-role-filter')?.value||'';
    const selectedPeriod=$('#member-period')?.value||'';
    const sort=$('#member-sort')?.value||'name';
    const rows=S.currentRows.filter(row=>{
      if(!String(row.full_name||'').trim())return false;
      const unit=memberRelation('Sekbid',row.sekbid_id,'name');
      const searchText=`${row.full_name||''} ${row.position||''} ${unit}`.toLocaleLowerCase('id');
      const normalizedStatus=String(row.status||'').toLowerCase()==='aktif'?'Aktif':'Tidak Aktif';
      return (!nameQuery||String(row.full_name||'').toLocaleLowerCase('id').includes(nameQuery))&&
        (!searchQuery||searchText.includes(searchQuery))&&(!selectedUnits.length||selectedUnits.includes(unit))&&
        (!selectedStatuses.length||selectedStatuses.includes(normalizedStatus))&&
        MEMBER_DIRECTORY.matchesPosition(row.position,selectedRole)&&(!selectedPeriod||String(row.period_id)===selectedPeriod);
    });
    MEMBER_DIRECTORY.sortRows(rows,S.lookupMaps,sort);
    $('#members-count').textContent=`Menampilkan ${rows.length} dari ${S.currentTotal} pengurus`;
    if(!rows.length) {
      card.innerHTML=`<div class="table-empty member-empty"><div class="empty-icon">${UI.icon('users')}</div><strong>${S.currentTotal?'Tidak ada pengurus yang cocok':'Belum ada data pengurus'}</strong><span>${S.currentTotal?'Coba ubah filter yang dipilih.':'Data yang ditambahkan akan tampil di sini.'}</span>${!S.currentTotal&&can('Members','add')?'<div style="margin-top:14px"><button class="button button-primary" id="empty-add">'+UI.icon('plus')+' Tambah pengurus pertama</button></div>':''}</div>`;
      $('#empty-add')?.addEventListener('click',()=>openRecordModal('Members',null));
      return;
    }
    const cards=rows.map(row=>{
      const name=String(row.full_name||'Pengurus');
      const unit=memberRelation('Sekbid',row.sekbid_id,'name');
      const period=memberRelation('Periods',row.period_id,'period_name');
      const active=String(row.status||'').toLowerCase()==='aktif';
      const contact=row.phone?`<a class="member-contact" href="tel:${UI.esc(String(row.phone).replace(/[^\d+]/g,''))}">☎ ${UI.esc(row.phone)}</a>`:row.email?`<a class="member-contact" href="mailto:${UI.esc(row.email)}">${UI.icon('mail')}${UI.esc(row.email)}</a>`:'<span class="member-contact muted">Kontak belum tersedia</span>';
      const thumbnailId=MEMBER_DIRECTORY.photoFileId(row);
      const avatar=`<div class="member-avatar"><span class="member-avatar-fallback" aria-hidden="true">${UI.esc(UI.initials(name))}</span>${thumbnailId?`<img class="member-avatar-photo" data-member-photo="${UI.esc(thumbnailId)}" data-member-photo-fallback="${UI.esc(row.photo_thumbnail_file_id?row.photo_file_id||'':'')}" alt="Foto profil ${UI.esc(name)}" loading="lazy" decoding="async">`:''}</div>`;
      const notes=MEMBER_DIRECTORY.description(row.notes);
      return `<article class="member-card"><div class="member-card-head">${avatar}<span class="status-pill ${active?'':'neutral'}">${UI.esc(row.status||'Tidak Aktif')}</span></div><h2>${UI.esc(name)}</h2><div class="member-role">${UI.esc(row.position||'Jabatan belum diatur')}</div><div class="member-unit">${UI.esc(unit||'Bidang belum ditentukan')}</div><span class="member-period">${UI.esc(period||'Periode belum ditentukan')}</span><p class="member-notes">${UI.esc(notes)}</p><div class="member-card-footer">${contact}<button class="row-action member-detail" type="button" data-member-detail="${UI.esc(row.member_id)}">Detail ${UI.icon('chevron')}</button></div></article>`;
    }).join('');
    const page=Math.floor(S.offset/500)+1;
    const pageCount=Math.max(1,Math.ceil(S.currentTotal/500));
    card.innerHTML=cards+(pageCount>1?`<div class="member-pagination"><button class="button button-ghost" id="members-prev" ${S.offset===0?'disabled':''}>Sebelumnya</button><span>Halaman ${page} dari ${pageCount}</span><button class="button button-ghost" id="members-next" ${S.offset+500>=S.currentTotal?'disabled':''}>Berikutnya</button></div>`:'');
    $('#members-prev')?.addEventListener('click',()=>{S.offset=Math.max(0,S.offset-500);loadModuleRows('Members');});
    $('#members-next')?.addEventListener('click',()=>{S.offset+=500;loadModuleRows('Members');});
    $$('[data-member-detail]',card).forEach(button=>button.onclick=()=>{
      const row=S.currentRows.find(item=>String(item.member_id)===button.dataset.memberDetail);
      if(!row)return;
      const detailPhoto=`<div class="member-id-photo"><span class="member-id-initials">${UI.esc(UI.initials(row.full_name))}</span>${row.photo_file_id?`<img id="member-detail-photo" alt="Foto ${UI.esc(row.full_name||'pengurus')}" decoding="async">`:''}</div>`;
      const fields=[['Jabatan',row.position],['Bidang / Sekbid',memberRelation('Sekbid',row.sekbid_id,'name')],['Periode',memberRelation('Periods',row.period_id,'period_name')],['Status',row.status],['Telepon',row.phone],['Email',row.email]];
      const details=`<article class="member-id-card"><header class="member-id-brand"><img src="${ASSET_BASE}/assets/images/brand/favicon.svg" alt="Logo OSIM"><span><strong>RUANG OSIM</strong><small>KARTU IDENTITAS PENGURUS</small></span></header><section class="member-id-main">${detailPhoto}<div class="member-id-name"><h3>${UI.esc(row.full_name||'Pengurus')}</h3><span>${UI.esc(row.position||'Jabatan belum diatur')}</span><span class="status-pill ${String(row.status||'').toLowerCase()==='aktif'?'':'neutral'}">${UI.esc(row.status||'Status belum diatur')}</span></div></section><div class="member-detail-grid">${fields.map(([label,value])=>`<div><span>${UI.esc(label)}</span><strong>${UI.esc(value||'—')}</strong></div>`).join('')}<div class="member-detail-notes"><span>Deskripsi</span><strong>${UI.esc(MEMBER_DIRECTORY.description(row.notes))}</strong></div></div></article>`;
      const actions=can('Members','edit')?`<button class="button button-ghost" type="button" data-detail-close>Tutup</button><button class="button button-primary" type="button" id="member-edit">${UI.icon('edit')} Edit data</button>`:`<button class="button button-primary" type="button" data-detail-close>Tutup</button>`;
      const modal=UI.modal('Detail Pengurus',details,actions);
      modal.querySelector('[data-detail-close]').onclick=UI.closeModal;
      modal.querySelector('#member-edit')?.addEventListener('click',()=>{UI.closeModal();openRecordModal('Members',row);});
      if(row.photo_file_id)loadMemberDetailPhoto(modal.querySelector('#member-detail-photo'),row.photo_file_id);
    });
    loadMemberPhotos(card);
  }
  async function getMemberPhotoSource(fileId, sessionToken) {
    const cacheKey=`${sessionToken}:${fileId}`;
    if(S.memberPhotoCache.has(cacheKey))return S.memberPhotoCache.get(cacheKey);
    let request=S.memberPhotoPending.get(cacheKey);
    if(!request){
      request=API.downloadFile(sessionToken,fileId).then(file=>{
        if(AUTH.token()!==sessionToken)throw new Error('Sesi berakhir sebelum foto selesai dimuat.');
        const mime=String(file?.mime_type||'');
        const base64=String(file?.base64||'');
        if(!mime.toLowerCase().startsWith('image/')||!base64)throw new Error('Berkas foto tidak memiliki format gambar yang valid.');
        const src=`data:${mime};base64,${base64}`;
        S.memberPhotoCache.set(cacheKey,src);
        return src;
      });
      S.memberPhotoPending.set(cacheKey,request);
      request.finally(()=>{if(S.memberPhotoPending.get(cacheKey)===request)S.memberPhotoPending.delete(cacheKey);}).catch(()=>{});
    }
    return request;
  }
  function displayMemberPhoto(img, source) {
    return new Promise((resolve,reject)=>{
      img.onload=()=>resolve();
      img.onerror=()=>reject(new Error('Browser tidak dapat membaca gambar.'));
      img.src=source;
    });
  }
  function loadMemberPhotos(root) {
    const images=$$('img[data-member-photo]',root);
    if(!images.length)return;
    const load=img=>{
      const fileId=img.dataset.memberPhoto;
      const avatar=img.closest('.member-avatar');
      if(!fileId||!avatar||img.dataset.loading)return;
      img.dataset.loading='true';
      const sessionToken=AUTH.token();
      const cacheKey=`${sessionToken}:${fileId}`;
      if(S.memberPhotoFailures.has(cacheKey)){avatar.classList.add('photo-error');img.remove();return;}
      const load=async()=>{
        try {
          await displayMemberPhoto(img,await getMemberPhotoSource(fileId,sessionToken));
          if(img.isConnected)avatar.classList.add('photo-loaded');
        } catch(error) {
          const fallbackId=img.dataset.memberPhotoFallback;
          const fallbackKey=`${sessionToken}:${fallbackId}`;
          if(fallbackId&&fallbackId!==fileId&&!S.memberPhotoFailures.has(fallbackKey)){
            try {
              await displayMemberPhoto(img,await getMemberPhotoSource(fallbackId,sessionToken));
              if(img.isConnected)avatar.classList.add('photo-loaded');
              return;
            } catch(fallbackError) {
              S.memberPhotoFailures.add(fallbackKey);
              error=fallbackError;
            }
          }
          if(!img.isConnected)return;
          S.memberPhotoFailures.add(cacheKey);
          avatar.classList.remove('photo-loaded');
          avatar.classList.add('photo-error');
          avatar.title='Foto profil tidak dapat dimuat.';
          img.remove();
          console.error('Foto profil pengurus gagal dimuat.',error);
          if(!S.memberPhotoErrorsNotified){
            S.memberPhotoErrorsNotified=true;
            UI.toast('Sebagian foto profil tidak dapat dimuat. Periksa file foto pada data pengurus.','error');
          }
        }
      };
      load();
    };
    if('IntersectionObserver' in window){
      const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){observer.unobserve(entry.target);load(entry.target);}}),{rootMargin:'160px'});
      images.forEach(img=>observer.observe(img));
    }else images.forEach(load);
  }
  async function loadMemberDetailPhoto(img,fileId) {
    if(!img||!fileId)return;
    const sessionToken=AUTH.token();
    try {
      await displayMemberPhoto(img,await getMemberPhotoSource(fileId,sessionToken));
      img.closest('.member-id-photo')?.classList.add('photo-loaded');
    } catch(error) {
      console.error('Foto asli pengurus gagal dimuat.',error);
      UI.toast(`Foto asli tidak dapat dimuat: ${error.message}`,'error');
    }
  }
  function renderTable(entity, rows, result, customFields=[]) {
    const mod=MOD[entity], card=$('#records-table'); if(!card)return;
    const columns=mod.columns.concat(customFields.map(f=>[f.field_key,f.label,true]));
    if(!rows.length) {
      card.innerHTML=`<div class="table-empty"><div class="empty-icon">${UI.icon(mod.icon)}</div><strong>Belum ada ${UI.esc(mod.title.toLowerCase())}</strong><span>Data yang kamu tambahkan akan tersimpan di database organisasi.</span>${can(entity,'add')?'<div style="margin-top:14px"><button class="button button-primary" id="empty-add">'+UI.icon('plus')+' Tambah data pertama</button></div>':''}</div><div class="table-foot"><span>0 data</span><span>Halaman 1</span></div>`;
      $('#empty-add')?.addEventListener('click',()=>openRecordModal(entity,null));
      $('#record-count').textContent='0 data';return;
    }
    const idKey=mod.id;
    const head='<th>No</th>'+columns.map(c=>`<th>${UI.esc(c[1])}</th>`).join('');
    const body=rows.map((row,index)=>`<tr><td>${S.offset+index+1}</td>${columns.map(c=>`<td>${renderCell(entity,c[0],c[2]?(row.custom_fields||{})[c[0]]:row[c[0]],row)}</td>`).join('')}<td><div class="row-actions">${(row.file_id||row.proof_file_id||row.photo_file_id||row.attachment_file_id)?`<button class="row-action" title="Unduh lampiran" data-download="${UI.esc(row.file_id||row.proof_file_id||row.photo_file_id||row.attachment_file_id)}">${UI.icon('download')}</button>`:''}${can(entity,'edit')?`<button class="row-action" title="Edit" data-edit="${UI.esc(row[idKey])}">${UI.icon('edit')}</button>`:''}${can(entity,'archive')?`<button class="row-action" title="Arsipkan" data-archive="${UI.esc(row[idKey])}">${UI.icon('archive')}</button>`:''}</div></td></tr>`).join('');
    card.innerHTML=`<div class="table-scroll"><table><thead><tr>${head}<th style="text-align:right">Aksi</th></tr></thead><tbody>${body}</tbody></table></div><div class="table-foot"><span>${rows.length} dari ${result.total||rows.length} data</span><div style="display:flex;gap:7px;align-items:center"><button class="button button-ghost" id="page-prev" ${S.offset===0?'disabled':''}>Sebelumnya</button><span>${Math.floor(S.offset/S.limit)+1}</span><button class="button button-ghost" id="page-next" ${(S.offset+S.limit)>=(result.total||0)?'disabled':''}>Berikutnya</button></div></div>`;
    $('#record-count').textContent=`${(result.total||0).toLocaleString('id-ID')} data`;
    $$('[data-edit]',card).forEach(b=>b.onclick=()=>openRecordModal(entity,rows.find(r=>String(r[idKey])===b.dataset.edit)));
    $$('[data-download]',card).forEach(b=>b.onclick=()=>downloadFile(b.dataset.download));
    $$('[data-archive]',card).forEach(b=>b.onclick=()=>confirmArchive(entity,b.dataset.archive));
    $('#page-prev')?.addEventListener('click',()=>{S.offset=Math.max(0,S.offset-S.limit);loadModuleRows(entity);});
    $('#page-next')?.addEventListener('click',()=>{S.offset+=S.limit;loadModuleRows(entity);});
  }
  const relationColumns={Members:{sekbid_id:['Sekbid','sekbid_id','name'],period_id:['Periods','period_id','period_name']},Sekbid:{leader_member_id:['Members','member_id','full_name'],period_id:['Periods','period_id','period_name']},Member_Roles:{member_id:['Members','member_id','full_name'],sekbid_id:['Sekbid','sekbid_id','name'],period_id:['Periods','period_id','period_name']},Proker:{sekbid_id:['Sekbid','sekbid_id','name'],period_id:['Periods','period_id','period_name']},Calendar:{sekbid_id:['Sekbid','sekbid_id','name'],proker_id:['Proker','proker_id','program_name']},Tasks:{assigned_to_member_id:['Members','member_id','full_name'],assigned_to_sekbid_id:['Sekbid','sekbid_id','name'],proker_id:['Proker','proker_id','program_name']},Meetings:{leader_member_id:['Members','member_id','full_name'],note_taker_member_id:['Members','member_id','full_name']},Attendance:{member_id:['Members','member_id','full_name'],event_id:['Calendar','event_id','title']},Transactions:{category_id:['Finance_Categories','category_id','category_name'],proker_id:['Proker','proker_id','program_name']},Inventory:{responsible_member_id:['Members','member_id','full_name']},Inventory_Movements:{inventory_id:['Inventory','inventory_id','item_name']},Inventory_Loans:{inventory_id:['Inventory','inventory_id','item_name'],borrower_member_id:['Members','member_id','full_name']},Documents:{owner_member_id:['Members','member_id','full_name'],period_id:['Periods','period_id','period_name']},Reports:{period_id:['Periods','period_id','period_name'],proker_id:['Proker','proker_id','program_name'],author_member_id:['Members','member_id','full_name']}};
  async function loadLookupMaps(entity, forceRefresh=false) {
    S.lookupMaps={}; const specs=relationColumns[entity]||{}; const sources=[...new Set(Object.values(specs).map(x=>x[0]))];
    await Promise.all(sources.map(async source=>{try{const res=await API.list(AUTH.token(),source,{limit:500,offset:0,cacheTtlMs:API.CACHE_TTL.relation,forceRefresh});const map={};(res.items||[]).forEach(r=>{map[r[Object.values(specs).find(x=>x[0]===source)[1]]]=r;});S.lookupMaps[source]=map;}catch(_){}}));
  }
  function renderCell(entity,key,value,row) {
    const rel=(relationColumns[entity]||{})[key];if(rel&&value&&S.lookupMaps[rel[0]]&&S.lookupMaps[rel[0]][value])value=S.lookupMaps[rel[0]][value][rel[2]]||value;
    if(entity==='Members'&&key==='notes'&&!String(value||'').trim())value=MEMBER_DIRECTORY.description(value);
    if(value===null||value===undefined||value==='')return '<span style="color:var(--muted)">—</span>';
    if(key==='status'||key==='approval_status'||key==='attendance_status'){
      const str=String(value);let cls='';if(/tolak|batal|rusak|alpa|tidak aktif/i.test(str))cls='danger';else if(/tunggu|draft|belum|persiapan|revisi/i.test(str))cls='warning';else if(/selesai|disetujui|hadir|aktif/i.test(str))cls='';else cls='neutral';return `<span class="status-pill ${cls}">${UI.esc(str)}</span>`;
    }
    if(['budget','amount'].includes(key))return `<span class="cell-primary">${UI.currency(value)}</span>`;
    if(['progress'].includes(key))return `${UI.esc(value)}%`;
    if(['start_date','end_date','meeting_date','letter_date','transaction_date','upload_date','attendance_date','deadline'].includes(key))return UI.esc(UI.date(value));
    if(key==='is_active')return truth(value)?'<span class="status-pill">Aktif</span>':'<span class="status-pill neutral">Tidak</span>';
    if(key==='full_name'||key==='name'||key==='program_name'||key==='title'||key==='item_name'||key==='subject')return `<span class="cell-primary">${UI.esc(value)}</span>`;
    return UI.esc(value);
  }
  function truth(v){return v===true||String(v).toLowerCase()==='true'||String(v)==='1';}
  async function openRecordModal(entity,record) {
    const mod=MOD[entity];
    let custom=[];try{const x=await API.list(AUTH.token(),'Field_Config',{limit:500,offset:0,cacheTtlMs:API.CACHE_TTL.config});custom=(x.items||[]).filter(f=>f.module===entity&&String(f.status).toLowerCase()==='active'&&String(f.is_visible).toLowerCase()!=='false');}catch(_){}
    const fields=mod.fields.concat(custom.map(f=>({key:'custom:'+f.field_key,label:f.label,type:f.field_type||'text',required:truth(f.required),options:parseOptions(f.options_json),hint:'Kolom tambahan yang dibuat melalui Field Manager.'})));
    const fieldHtml=await Promise.all(fields.map(async f=>renderFormField(f,record||{})));
    const content=`<form id="record-form"><div class="form-grid">${fieldHtml.join('')}</div><div class="inline-note" style="margin-top:15px">Data disimpan ke Cloudflare D1 melalui backend. Kolom bertanda wajib harus diisi sebelum disimpan.</div></form>`;
    const modal=UI.modal(record?'Edit '+mod.singular:'Tambah '+mod.singular,content,`<button class="button button-ghost" type="button" data-modal-cancel>Batal</button><button class="button button-primary" type="button" id="save-record">${UI.icon('check')} Simpan</button>`);
    modal.querySelector('[data-modal-cancel]').onclick=UI.closeModal;
    modal.querySelector('#save-record').onclick=async()=>{
      const form=modal.querySelector('#record-form');if(!form.reportValidity())return;
      const unfinishedUpload=[...form.querySelectorAll('input[type="file"]')].find(input=>input.files?.length&&input.dataset.uploadStatus!=='success');
      if(unfinishedUpload){UI.toast(unfinishedUpload.dataset.uploadStatus==='pending'?'Tunggu unggahan selesai sebelum menyimpan.':'Unggahan gagal. Pilih ulang file dan pastikan unggahannya berhasil.','error');return;}
      const data={};const customValues={};
      for(const f of fields){const input=form.elements.namedItem(f.key.startsWith('custom:')?f.key:f.key);if(!input)continue;let val=input.value;
        if(f.type==='checkbox')val=input.checked?'TRUE':'FALSE';
        if(f.type==='file')val=input.dataset.fileId||record?.[f.key]||'';
        if(f.key.startsWith('custom:'))customValues[f.key.slice(7)]=val;else data[f.key]=val;
      }
      if(entity==='Members'){
        const photoInput=form.elements.namedItem('photo_file_id');
        data.photo_thumbnail_file_id=photoInput?.dataset.thumbnailFileId||record?.photo_thumbnail_file_id||'';
      }
      if(record)data[mod.id]=record[mod.id];if(Object.keys(customValues).length)data.custom_fields=customValues;
      const btn=modal.querySelector('#save-record');btn.disabled=true;btn.textContent='Menyimpan…';
      try{await API.save(AUTH.token(),entity,data);UI.closeModal();UI.toast('Data berhasil disimpan.','success');loadModuleRows(entity);}catch(e){UI.toast(e.message,'error');btn.disabled=false;btn.innerHTML='Simpan';}
    };
    // File inputs upload immediately after selection; only IDs are stored in the record.
    modal.querySelectorAll('input[type="file"]').forEach(input=>input.addEventListener('change',async()=>{
      const file=input.files?.[0];
      if(!file){input.dataset.uploadStatus='';return;}
      if(file.size>4*1024*1024){UI.toast('Ukuran file maksimal 4 MB.','error');input.value='';input.dataset.uploadStatus='';return;}
      const hint=input.parentElement.querySelector('.form-hint');
      const isMemberPhoto=entity==='Members'&&input.name==='photo_file_id';
      input.dataset.uploadStatus='pending';
      if(hint)hint.textContent=isMemberPhoto?'Membuat thumbnail dan mengunggah foto asli…':'Mengunggah file…';
      try{
        const uploaded=await API.uploadFile(AUTH.token(),file,{entity,fieldKey:input.name,recordId:record?.[mod.id]||''});
        input.dataset.fileId=uploaded.file_id;
        if(isMemberPhoto)input.dataset.thumbnailFileId=uploaded.photo_thumbnail_file_id;
        input.dataset.uploadStatus='success';
        if(hint)hint.textContent=isMemberPhoto?`Foto asli dan thumbnail tersimpan · ID ${uploaded.file_id}`:`Terunggah: ${uploaded.file_name} · ID ${uploaded.file_id}`;
      }catch(e){
        input.dataset.uploadStatus='failed';
        if(hint)hint.textContent=e.message;
        UI.toast(e.message,'error');
      }
    }));
  }
  async function openBulkProkerModal() {
    let sekbids,periods;
    try {
      [sekbids,periods]=await Promise.all([
        API.list(AUTH.token(),'Sekbid',{limit:500,offset:0,cacheTtlMs:API.CACHE_TTL.relation}),
        API.list(AUTH.token(),'Periods',{limit:500,offset:0,cacheTtlMs:API.CACHE_TTL.relation})
      ]);
    } catch(error) {
      UI.toast(`Data Sekbid/Periode gagal dimuat: ${error.message}`,'error');
      return;
    }
    const activePeriod=(periods.items||[]).find(period=>truth(period.is_active)||String(period.status||'').toLowerCase()==='aktif');
    const sekbidOptions=(sekbids.items||[]).map(row=>`<option value="${UI.esc(row.sekbid_id)}">${UI.esc(row.name||row.sekbid_id)}</option>`).join('');
    const periodOptions=(periods.items||[]).map(row=>`<option value="${UI.esc(row.period_id)}" ${activePeriod&&String(activePeriod.period_id)===String(row.period_id)?'selected':''}>${UI.esc(row.period_name||row.period_id)}</option>`).join('');
    const content=`<div class="proker-bulk-shared"><div class="form-field"><label for="bulk-sekbid">Sekbid untuk batch ini *</label><select id="bulk-sekbid" required><option value="">Pilih satu Sekbid</option>${sekbidOptions}</select></div><div class="form-field"><label for="bulk-period">Periode</label><select id="bulk-period"><option value="">Tanpa periode</option>${periodOptions}</select></div><div class="form-field"><label for="bulk-status">Status awal</label><select id="bulk-status"><option>Rencana</option><option>Persiapan</option><option>Berjalan</option></select></div></div><div class="inline-note proker-bulk-note">Semua baris memakai Sekbid yang sama. Isi satu baris per kegiatan; baris kosong diabaikan. Maksimal 100 kegiatan per batch.</div><div id="bulk-proker-rows"></div><div class="proker-bulk-actions"><button class="button button-ghost" type="button" id="bulk-add-row">${UI.icon('plus')} Tambah baris</button><span class="form-hint" id="bulk-row-count"></span></div>`;
    const modal=UI.modal('Input massal Program Kerja',content,'<button class="button button-ghost" type="button" data-bulk-cancel>Batal</button><button class="button button-primary" type="button" id="bulk-save">'+UI.icon('check')+' Simpan batch</button>');
    modal.classList.add('proker-bulk-modal');
    const rowContainer=modal.querySelector('#bulk-proker-rows');
    const updateCount=()=>{
      const rows=rowContainer.querySelectorAll('.proker-bulk-row');
      rows.forEach((row,index)=>{
        row.querySelector('.proker-bulk-row-head strong').textContent=`Kegiatan ${index+1}`;
        row.querySelector('[data-remove-bulk-row]').setAttribute('aria-label',`Hapus baris kegiatan ${index+1}`);
      });
      modal.querySelector('#bulk-row-count').textContent=`${rows.length} baris`;
    };
    const addRow=()=>{
      const index=rowContainer.querySelectorAll('.proker-bulk-row').length+1;
      const row=document.createElement('section');
      row.className='proker-bulk-row';
      row.innerHTML=`<div class="proker-bulk-row-head"><strong>Kegiatan ${index}</strong><button class="row-action" type="button" data-remove-bulk-row aria-label="Hapus baris kegiatan ${index}">${UI.icon('archive')}</button></div><div class="proker-bulk-row-fields"><div class="form-field"><label>Program *</label><input data-bulk-field="program_name" required placeholder="Nama program"></div><div class="form-field"><label>Kegiatan *</label><input data-bulk-field="activity_name" required placeholder="Nama kegiatan"></div><div class="form-field"><label>Sasaran</label><input data-bulk-field="target" placeholder="Sasaran"></div><div class="form-field"><label>Pelaksana</label><input data-bulk-field="executor" placeholder="Pelaksana"></div><div class="form-field"><label>Anggaran (Rp)</label><input data-bulk-field="budget" type="number" min="0" step="any" placeholder="0"></div><div class="form-field"><label>Waktu pelaksanaan</label><input data-bulk-field="execution_time" placeholder="Contoh: setiap Jumat"></div><div class="form-field"><label>Tanggal mulai</label><input data-bulk-field="start_date" type="date"></div><div class="form-field"><label>Tanggal selesai</label><input data-bulk-field="end_date" type="date"></div><div class="form-field"><label>Tempat</label><input data-bulk-field="place" placeholder="Tempat kegiatan"></div><div class="form-field span-2"><label>Catatan</label><textarea data-bulk-field="notes" placeholder="Sumber anggaran, kategori BAB III, atau keterangan lain"></textarea></div></div>`;
      row.querySelector('[data-remove-bulk-row]').onclick=()=>{row.remove();updateCount();};
      rowContainer.append(row);
      updateCount();
      row.querySelector('[data-bulk-field="program_name"]').focus();
    };
    modal.querySelector('[data-bulk-cancel]').onclick=UI.closeModal;
    modal.querySelector('#bulk-add-row').onclick=addRow;
    modal.querySelector('#bulk-save').onclick=async()=>{
      const sekbidId=modal.querySelector('#bulk-sekbid').value;
      if(!sekbidId){modal.querySelector('#bulk-sekbid').reportValidity();return;}
      const rows=[...rowContainer.querySelectorAll('.proker-bulk-row')].filter(row=>[...row.querySelectorAll('[data-bulk-field]')].some(input=>input.value.trim()));
      if(!rows.length){UI.toast('Tambahkan setidaknya satu kegiatan.','error');return;}
      const missing=rows.flatMap(row=>[...row.querySelectorAll('[data-bulk-field][required]')]).find(input=>{
        input.setCustomValidity(input.value.trim()?'':'Kolom ini wajib diisi.');
        return !input.value.trim();
      });
      if(missing){missing.reportValidity();return;}
      const budgetInputs=[...rowContainer.querySelectorAll('[data-bulk-field="budget"]')].filter(input=>input.value!==''&&!input.checkValidity());
      if(budgetInputs.length){budgetInputs[0].reportValidity();return;}
      if(rows.length>100){UI.toast('Maksimal 100 kegiatan per batch.','error');return;}
      const records=rows.map(row=>{
        const record={sekbid_id:sekbidId,period_id:modal.querySelector('#bulk-period').value,status:modal.querySelector('#bulk-status').value,progress:0};
        row.querySelectorAll('[data-bulk-field]').forEach(input=>{
          const value=input.value.trim();
          record[input.dataset.bulkField]=input.dataset.bulkField==='budget'&&value?Number(value):value;
        });
        return record;
      });
      const button=modal.querySelector('#bulk-save');
      button.disabled=true;
      modal.querySelector('#bulk-add-row').disabled=true;
      modal.querySelectorAll('.modal-body input,.modal-body select,.modal-body textarea,[data-remove-bulk-row]').forEach(control=>control.disabled=true);
      try {
        button.textContent=`Menyimpan ${records.length} kegiatan…`;
        const result=await API.saveManyProker(AUTH.token(),records);
        UI.closeModal();
        const savedCount=result?.items?.length??records.length;
        UI.toast(result?.warning?`${savedCount} kegiatan tersimpan. ${result.warning}`:`${savedCount} kegiatan berhasil disimpan.`,result?.warning?'error':'success');
        loadModuleRows('Proker',true);
      } catch(error) {
        button.disabled=false;
        button.innerHTML=`${UI.icon('check')} Lanjutkan simpan`;
        modal.querySelector('#bulk-add-row').disabled=false;
        modal.querySelectorAll('.modal-body input,.modal-body select,.modal-body textarea,[data-remove-bulk-row]').forEach(control=>control.disabled=false);
        UI.toast(`Batch belum terkonfirmasi: ${error.message}. Data tetap di formulir; periksa daftar Proker sebelum mencoba lagi agar tidak membuat duplikat.`,'error');
      }
    };
    addRow();addRow();addRow();
  }
  function parseOptions(raw){try{const p=JSON.parse(raw||'[]');return Array.isArray(p)?p:[];}catch(_){return[];}}
  async function renderFormField(field,record) {
    const rawKey=field.key;const isCustom=rawKey.startsWith('custom:');const key=isCustom?rawKey.slice(7):rawKey;const value=isCustom?(record.custom_fields||{})[key]??'':record[key]??'';const id='f_'+key.replace(/[^a-z0-9_]/gi,'_');const required=(field.required && !(field.type==='file' && value))?'required':'';const cls=field.type==='textarea'?'span-2':'';
    let input='';
    if(field.type==='select')input=`<select id="${id}" name="${rawKey}" ${required}><option value="">Pilih ${UI.esc(field.label)}</option>${(field.options||[]).map(v=>`<option value="${UI.esc(v)}" ${String(value)===String(v)?'selected':''}>${UI.esc(v)}</option>`).join('')}</select>`;
    else if(field.type==='relation'){
      let rows=[];try{const r=await API.list(AUTH.token(),field.source,{limit:300,offset:0,cacheTtlMs:API.CACHE_TTL.relation});rows=r.items||[];}catch(_){}
      input=`<select id="${id}" name="${rawKey}" ${required}><option value="">Pilih ${UI.esc(field.label)}</option>${rows.map(r=>`<option value="${UI.esc(r[field.value])}" ${String(value)===String(r[field.value])?'selected':''}>${UI.esc(r[field.labelKey]||r[field.value])}</option>`).join('')}</select>`;
    } else if(field.type==='textarea')input=`<textarea id="${id}" name="${rawKey}" placeholder="Isi ${UI.esc(field.label.toLowerCase())}" ${required}>${UI.esc(value)}</textarea>`;
    else if(field.type==='file')input=`<input id="${id}" name="${rawKey}" type="file" accept="${key==='photo_file_id'?'image/*':'*/*'}" data-file-id="${UI.esc(value)}" data-thumbnail-file-id="${UI.esc(record.photo_thumbnail_file_id||'')}"><span class="form-hint">${UI.esc(value?'File tersimpan · ID '+value:'Pilih file, maksimal 4 MB.')}</span>`;
    else input=`<input id="${id}" name="${rawKey}" type="${['date','datetime-local','time','number','email','tel','url'].includes(field.type)?field.type:'text'}" value="${UI.esc(value)}" ${required} ${field.type==='number'?'step="any"':''} placeholder="Isi ${UI.esc(field.label.toLowerCase())}">`;
    return `<div class="form-field ${cls}"><label for="${id}">${UI.esc(field.label)}${field.required?' *':''}</label>${input}${field.hint?`<span class="form-hint">${UI.esc(field.hint)}</span>`:''}</div>`;
  }
  async function confirmArchive(entity,id) {
    const mod=MOD[entity];const modal=UI.modal('Arsipkan data',`<p style="font-size:12px;color:var(--muted);line-height:1.7;margin:0">Data akan disembunyikan dari daftar aktif dan tetap tersimpan sebagai arsip. Data tidak langsung dihapus permanen.</p>`,`<button class="button button-ghost" id="cancel-archive">Batal</button><button class="button button-danger" id="confirm-archive">Arsipkan</button>`);
    modal.querySelector('#cancel-archive').onclick=UI.closeModal;modal.querySelector('#confirm-archive').onclick=async()=>{try{await API.archive(AUTH.token(),entity,id);UI.closeModal();UI.toast('Data dipindahkan ke arsip.','success');loadModuleRows(entity);}catch(e){UI.toast(e.message,'error');}};
  }
  async function downloadFile(fileId) {
    try { const data=await API.downloadFile(AUTH.token(),fileId); const binary=atob(data.base64); const bytes=new Uint8Array(binary.length); for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i); const blob=new Blob([bytes],{type:data.mime_type||'application/octet-stream'}); const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download=data.file_name||'dokumen';a.click();URL.revokeObjectURL(url); }
    catch(e){UI.toast(e.message,'error');}
  }
  function exportCurrentCsv(entity) {
    const mod=MOD[entity],rows=S.currentRows||[];if(!rows.length){UI.toast('Belum ada data untuk diekspor.');return;}
    const keys=mod.columns.map(c=>c[0]).concat(S.fieldConfigs.map(f=>f.field_key));const labels=['No',...mod.columns.map(c=>c[1]),...S.fieldConfigs.map(f=>f.label)];
    const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const lines=[labels.map(quote).join(';')].concat(rows.map((r,i)=>[quote(S.offset+i+1),...keys.map(k=>quote(k in (r.custom_fields||{})?r.custom_fields[k]:r[k]))].join(';')));
    const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8;'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`OSIM-${entity}-${new Date().toISOString().slice(0,10)}.csv`;a.click();URL.revokeObjectURL(a.href);
  }
  async function renderUsers() {
    if(S.user?.role_id!=='super_admin'){UI.toast('Menu ini hanya untuk Super Admin.','error');return navigate('dashboard');}
    const root=$('#page-content');root.innerHTML=`<div class="page-heading"><div><div class="eyebrow">SISTEM</div><h1>Manajemen Akun</h1><p>Akun dibuat secara manual oleh Super Admin. Tidak tersedia pendaftaran publik.</p></div><div class="heading-actions"><button class="button button-primary" id="add-user">${UI.icon('plus')} Buat akun</button></div></div><div class="inline-note" style="margin-bottom:15px">Akun pengguna berbeda dari data pengurus. Satu pengurus dapat memiliki akun, tetapi tidak semua pengurus wajib login. Password awal harus diganti saat login pertama.</div><section class="table-card" id="users-table"><div class="table-empty">Memuat akun…</div></section>`;
    $('#add-user').onclick=openCreateUserModal;
    try{const result=await API.list(AUTH.token(),'Users',{limit:500,offset:0});const rows=result.items||[];const roles=await API.list(AUTH.token(),'Roles',{limit:100,offset:0,cacheTtlMs:API.CACHE_TTL.relation});const rmap={};(roles.items||[]).forEach(r=>rmap[r.role_id]=r.role_name);$('#users-table').innerHTML=rows.length?`<div class="table-scroll"><table><thead><tr><th>Username</th><th>Nama tampilan</th><th>Role</th><th>Status</th><th>Wajib ganti password</th><th>Aksi</th></tr></thead><tbody>${rows.map(u=>`<tr><td class="cell-primary">${UI.esc(u.username)}</td><td>${UI.esc(u.display_name||'—')}</td><td>${UI.esc(rmap[u.role_id]||u.role_id)}</td><td><span class="status-pill">${UI.esc(u.status)}</span></td><td>${truth(u.must_change_password)?'Ya':'Tidak'}</td><td><button class="row-action" data-reset-user="${UI.esc(u.user_id)}" title="Reset password">${UI.icon('shield')}</button></td></tr>`).join('')}</tbody></table></div><div class="table-foot"><span>${rows.length} akun terdaftar</span><span>Registrasi publik dinonaktifkan</span></div>`:'<div class="table-empty"><div class="empty-icon">'+UI.icon('users')+'</div><strong>Belum ada akun tambahan</strong><span>Akun Super Admin utama sudah dibuat. Tambahkan akun sekretaris dan pengurus sesuai kebutuhan.</span></div>';
      $$('[data-reset-user]').forEach(b=>b.onclick=()=>resetUserPassword(b.dataset.resetUser));
    }catch(e){$('#users-table').innerHTML=`<div class="table-empty">${UI.esc(e.message)}</div>`;}
  }
  async function openCreateUserModal() {
    let members=[],roles=[];try{[members,roles]=await Promise.all([API.list(AUTH.token(),'Members',{limit:500,cacheTtlMs:API.CACHE_TTL.relation}),API.list(AUTH.token(),'Roles',{limit:100,cacheTtlMs:API.CACHE_TTL.relation})]);}catch(e){return UI.toast(e.message,'error');}
    const content=`<form id="user-form"><div class="form-grid"><div class="form-field"><label>Username *</label><input name="username" required minlength="3" autocomplete="off"></div><div class="form-field"><label>Nama tampilan *</label><input name="display_name" required></div><div class="form-field"><label>Role sistem *</label><select name="role_id" required>${(roles.items||[]).filter(r=>r.role_id!=='super_admin').map(r=>`<option value="${UI.esc(r.role_id)}">${UI.esc(r.role_name)}</option>`).join('')}</select></div><div class="form-field"><label>Hubungkan dengan pengurus</label><select name="member_id"><option value="">Tidak dihubungkan</option>${(members.items||[]).map(m=>`<option value="${UI.esc(m.member_id)}">${UI.esc(m.full_name)}</option>`).join('')}</select></div><div class="form-field span-2"><label>Password awal *</label><input type="password" name="password" minlength="12" required autocomplete="new-password"><span class="form-hint">Minimal 12 karakter. Pengguna diwajibkan mengganti password saat login pertama.</span></div></div></form>`;
    const modal=UI.modal('Buat akun baru',content,'<button class="button button-ghost" id="cancel-user">Batal</button><button class="button button-primary" id="save-user">Buat akun</button>');
    modal.querySelector('#cancel-user').onclick=UI.closeModal;modal.querySelector('#save-user').onclick=async()=>{const form=modal.querySelector('#user-form');if(!form.reportValidity())return;const data=Object.fromEntries(new FormData(form).entries());const b=modal.querySelector('#save-user');b.disabled=true;b.textContent='Membuat…';try{await API.createAccount(AUTH.token(),data);UI.closeModal();UI.toast('Akun berhasil dibuat.','success');renderUsers();}catch(e){UI.toast(e.message,'error');b.disabled=false;b.textContent='Buat akun';}};
  }
  function resetUserPassword(userId) {
    const modal=UI.modal('Atur ulang password',`<form id="reset-pass-form"><div class="form-field"><label>Password baru *</label><input name="password" type="password" minlength="12" required autocomplete="new-password"><span class="form-hint">Minimal 12 karakter. Pengguna akan diminta mengganti password setelah masuk.</span></div></form>`,'<button class="button button-ghost" id="cancel-reset">Batal</button><button class="button button-primary" id="save-reset">Simpan password</button>');
    modal.querySelector('#cancel-reset').onclick=UI.closeModal;modal.querySelector('#save-reset').onclick=async()=>{const form=modal.querySelector('#reset-pass-form');if(!form.reportValidity())return;try{await API.setUserPassword(AUTH.token(),userId,new FormData(form).get('password'));UI.closeModal();UI.toast('Password diatur ulang.','success');}catch(e){UI.toast(e.message,'error');}};
  }
  async function renderSettings() {
    if(S.user?.role_id!=='super_admin'){UI.toast('Pengaturan global hanya untuk Super Admin.','error');return navigate('dashboard');}
    const root=$('#page-content');root.innerHTML=`<div class="page-heading"><div><div class="eyebrow">SISTEM</div><h1>Pengaturan</h1><p>Identitas organisasi, tampilan, kolom dinamis, dan pencadangan data.</p></div></div><div class="settings-grid"><section class="settings-card"><h3>Identitas organisasi</h3><p>Informasi dasar yang tampil pada workspace.</p><form id="identity-form" class="form-stack"><div class="form-field"><label>Nama organisasi</label><input name="organization_name" value="OSIM"></div><div class="form-field"><label>Nama madrasah</label><input name="school_name" placeholder="Isi nama madrasah"></div><div class="form-field"><label>Nama aplikasi</label><input name="app_name" value="OSIM Workspace"></div><button class="button button-primary" type="submit">Simpan identitas</button></form></section><section class="settings-card"><h3>Tampilan</h3><p>Pengaturan tema untuk perangkat ini. Preferensi tersimpan di browser.</p><div class="setting-row"><span>Mode terang</span><input class="toggle" type="checkbox" id="theme-light" ${S.theme==='light'?'checked':''}></div><div class="setting-row"><span>Mode gelap</span><input class="toggle" type="checkbox" id="theme-dark" ${S.theme==='dark'?'checked':''}></div><div class="setting-row"><span>Mengikuti perangkat</span><input class="toggle" type="checkbox" id="theme-system" ${S.theme==='system'?'checked':''}></div></section><section class="settings-card"><h3>Field Manager</h3><p>Tambahkan kolom baru ke halaman tanpa mengubah file HTML. Field key sebaiknya tidak diganti setelah data mulai digunakan.</p><button class="button button-primary" id="add-field">${UI.icon('plus')} Tambah kolom</button><div id="field-list" style="margin-top:14px"><span class="form-hint">Memuat konfigurasi kolom…</span></div></section><section class="settings-card" id="permission-editor"><h3>Hak akses</h3><p>Atur izin per role dan modul. Akses Super Admin dan data sistem sensitif tidak dapat diberikan dari sini.</p><div class="form-stack"><div class="form-field"><label>Role</label><select id="perm-role"></select></div><div class="form-field"><label>Modul</label><select id="perm-module"></select></div><div id="perm-flags" class="form-stack"></div><button class="button button-primary" id="save-permission">Simpan hak akses</button></div></section><section class="settings-card"><h3>Database dan backup</h3><p>Buat snapshot logis database Cloudflare D1 ke bucket R2 privat. Lakukan backup sebelum perubahan besar.</p><div class="inline-note" style="margin-bottom:13px">Data organisasi berada di Cloudflare D1. Dokumen disimpan secara privat di Cloudflare R2.</div><button class="button button-secondary" id="backup-now">${UI.icon('download')} Buat backup sekarang</button></section><section class="settings-card"><h3>Keamanan akun</h3><p>Ganti password Super Admin. Gunakan password unik yang tidak dipakai pada akun lain.</p><button class="button button-ghost" id="settings-password">${UI.icon('shield')} Ganti password</button></section><section class="settings-card"><h3>Koneksi backend</h3><p>URL Cloudflare Worker tersimpan di browser ini. Jangan masukkan token atau password ke konfigurasi frontend.</p><div class="form-field"><label>URL API</label><input id="settings-api-url" value="${UI.esc(API.url)}" readonly></div><span class="form-hint">Untuk mengganti URL, hapus nilai localStorage <code>osim_cloudflare_api_url</code> atau gunakan pengaturan koneksi dari README.</span></section></div>`;
    $('#identity-form').onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget).entries());try{for(const [k,v] of Object.entries(data))await API.settingsSave(AUTH.token(),k,v);UI.toast('Identitas disimpan.','success');}catch(err){UI.toast(err.message,'error');}};
    const appNameInput=$('#identity-form')?.elements.app_name;
    if(appNameInput&&(!appNameInput.value||appNameInput.value==='OSIM Workspace'))appNameInput.value='Ruang OSIM';
    $$('.settings-card p').forEach(p=>{p.innerHTML=p.innerHTML.replaceAll('OSIM Workspace','Ruang OSIM');});
    [['theme-light','light'],['theme-dark','dark'],['theme-system','system']].forEach(([id,val])=>$('#'+id).onchange=()=>{if($('#'+id).checked){applyTheme(val);[['theme-light','light'],['theme-dark','dark'],['theme-system','system']].forEach(([i,v])=>$('#'+i).checked=v===val);$('#theme-toggle').innerHTML=UI.icon(val==='dark'?'sun':'moon');}});
    $('#add-field').onclick=openFieldModal;$('#backup-now').onclick=async()=>{const b=$('#backup-now');b.disabled=true;b.textContent='Membuat backup…';try{const res=await API.backup(AUTH.token());UI.toast('Backup berhasil: '+res.file_name,'success');}catch(e){UI.toast(e.message,'error');}b.disabled=false;b.innerHTML=UI.icon('download')+' Buat backup sekarang';};$('#settings-password').onclick=()=>openChangePassword(false);
    try{const [settings,fields,roles,permissions]=await Promise.all([API.list(AUTH.token(),'Settings',{limit:100,cacheTtlMs:API.CACHE_TTL.relation}),API.list(AUTH.token(),'Field_Config',{limit:500,cacheTtlMs:API.CACHE_TTL.config}),API.list(AUTH.token(),'Roles',{limit:100,cacheTtlMs:API.CACHE_TTL.relation}),API.list(AUTH.token(),'Permissions',{limit:500,cacheTtlMs:API.CACHE_TTL.relation})]);const s={};(settings.items||[]).forEach(x=>s[x.setting_key]=x.setting_value);S.settings=s;const form=$('#identity-form');['organization_name','school_name','app_name'].forEach(k=>{if(form.elements[k])form.elements[k].value=s[k]||'';});renderFieldList(fields.items||[]);renderPermissionEditor(roles.items||[],permissions.items||[]);}catch(e){$('#field-list').textContent=e.message;}
  }
  function renderFieldList(fields) {
    const el=$('#field-list');if(!el)return;el.innerHTML=fields.length?fields.map(f=>`<div class="setting-row"><span><b>${UI.esc(f.label)}</b><small style="display:block;color:var(--muted)">${UI.esc(f.module)} · ${UI.esc(f.field_key)} · ${UI.esc(f.field_type)}</small></span><span class="status-pill ${String(f.status).toLowerCase()==='active'?'':'neutral'}">${UI.esc(f.status)}</span></div>`).join(''):'<div class="form-hint">Belum ada kolom tambahan. Kolom standar setiap halaman sudah tersedia.</div>';
  }
  const protectedModules=['Users','Settings','Roles','Permissions','Field_Config','Field_Values','Activity_Log','Backup_Log'];
  function renderPermissionEditor(roles,permissions) {
    const roleSelect=$('#perm-role'),moduleSelect=$('#perm-module'); if(!roleSelect||!moduleSelect)return;
    roleSelect.innerHTML=roles.filter(r=>r.role_id!=='super_admin').map(r=>`<option value="${UI.esc(r.role_id)}">${UI.esc(r.role_name)}</option>`).join('');
    const names=[['dashboard','Dashboard'],...Object.keys(MOD).map(k=>[k,MOD[k].title])].filter(x=>!protectedModules.includes(x[0]));
    moduleSelect.innerHTML=names.map(x=>`<option value="${UI.esc(x[0])}">${UI.esc(x[1])}</option>`).join('');
    const current=()=>permissions.find(p=>p.role_id===roleSelect.value&&p.module===moduleSelect.value)||{};
    const paint=()=>{const p=current();$('#perm-flags').innerHTML=[['can_view','Lihat'],['can_add','Tambah'],['can_edit','Edit'],['can_archive','Arsipkan'],['can_approve','Setujui']].map(([k,label])=>`<label class="setting-row"><span>${label}</span><input class="toggle" type="checkbox" data-perm="${k}" ${truth(p[k])?'checked':''}></label>`).join('');};
    roleSelect.onchange=paint;moduleSelect.onchange=paint;paint();
    $('#save-permission').onclick=async()=>{const data={role_id:roleSelect.value,module:moduleSelect.value};$$('[data-perm]').forEach(x=>data[x.dataset.perm]=x.checked);try{await API.permissionSave(AUTH.token(),data);const fresh=await API.list(AUTH.token(),'Permissions',{limit:500});permissions.splice(0,permissions.length,...(fresh.items||[]));paint();UI.toast('Hak akses diperbarui.','success');}catch(e){UI.toast(e.message,'error');}};
  }

  async function openFieldModal() {
    const content=`<form id="field-form"><div class="form-grid"><div class="form-field"><label>Halaman / modul *</label><select name="module" required>${Object.keys(MOD).map(k=>`<option value="${k}">${UI.esc(MOD[k].title)}</option>`).join('')}</select></div><div class="form-field"><label>Field key *</label><input name="field_key" pattern="[a-z][a-z0-9_]*" required placeholder="contoh: nomor_anggota"><span class="form-hint">Huruf kecil, angka, dan garis bawah.</span></div><div class="form-field"><label>Label kolom *</label><input name="label" required placeholder="Nomor Anggota"></div><div class="form-field"><label>Tipe data *</label><select name="field_type"><option value="text">Teks</option><option value="textarea">Teks panjang</option><option value="number">Angka</option><option value="date">Tanggal</option><option value="select">Pilihan</option></select></div><div class="form-field span-2"><label>Opsi pilihan (untuk tipe Pilihan)</label><input name="options_json" placeholder='["Pilihan 1","Pilihan 2"]'><span class="form-hint">Gunakan format JSON array. Kosongkan jika bukan tipe pilihan.</span></div><div class="form-field"><label>Urutan tampil</label><input name="sort_order" type="number" value="100"></div><div class="form-field"><label>Status</label><select name="status"><option value="active">Aktif</option><option value="inactive">Nonaktif</option></select></div><label class="field-checkbox"><input type="checkbox" name="required"> Wajib diisi</label><label class="field-checkbox"><input type="checkbox" name="is_visible" checked> Tampilkan di tabel</label></div></form>`;
    const modal=UI.modal('Tambah kolom dinamis',content,'<button class="button button-ghost" id="cancel-field">Batal</button><button class="button button-primary" id="save-field">Simpan kolom</button>');
    modal.querySelector('#cancel-field').onclick=UI.closeModal;modal.querySelector('#save-field').onclick=async()=>{const form=modal.querySelector('#field-form');if(!form.reportValidity())return;const fd=new FormData(form);const d=Object.fromEntries(fd.entries());d.required=fd.has('required')?'TRUE':'FALSE';d.is_visible=fd.has('is_visible')?'TRUE':'FALSE';d.sort_order=Number(d.sort_order)||100;d.field_key=d.field_key.trim().toLowerCase();d.options_json=d.options_json||'[]';d.module=d.module;d.status=d.status;try{await API.save(AUTH.token(),'Field_Config',d);UI.closeModal();UI.toast('Kolom tambahan dibuat.','success');renderSettings();}catch(e){UI.toast(e.message,'error');}};
  }
  function openChangePassword(force=false) {
    const content=`<form id="change-pass-form" class="form-stack"><div class="form-field"><label>Password saat ini *</label><input name="old_password" type="password" autocomplete="current-password" required></div><div class="form-field"><label>Password baru *</label><input name="new_password" type="password" minlength="12" autocomplete="new-password" required><span class="form-hint">Minimal 12 karakter. Gunakan kombinasi yang tidak mudah ditebak.</span></div><div class="form-field"><label>Konfirmasi password baru *</label><input name="confirm_password" type="password" minlength="12" required></div></form>`;
    const modal=UI.modal(force?'Buat password pribadi':'Ganti password',content,`${force?'':'<button class="button button-ghost" id="cancel-password">Batal</button>'}<button class="button button-primary" id="save-password">Perbarui password</button>`);if(!force)modal.querySelector('#cancel-password').onclick=UI.closeModal;else { modal.querySelectorAll('[data-close="true"]').forEach(x=>x.removeAttribute('data-close')); modal.querySelector('.icon-button')?.remove(); modal.querySelector('.modal-head')?.classList.add('forced-modal-head'); }modal.querySelector('#save-password').onclick=async()=>{const form=modal.querySelector('#change-pass-form');if(!form.reportValidity())return;const fd=new FormData(form);if(fd.get('new_password')!==fd.get('confirm_password'))return UI.toast('Konfirmasi password tidak sama.','error');try{await API.changePassword(AUTH.token(),fd.get('old_password'),fd.get('new_password'));S.user.must_change_password=false;AUTH.setUser(S.user);UI.closeModal();UI.toast('Password berhasil diganti.','success');}catch(e){UI.toast(e.message,'error');}};
  }

  // Keep app events inside the root so modal-generated controls remain predictable.
  document.addEventListener('click',e=>{const go=e.target.closest('[data-go]');if(go&&$('#app')?.contains(go))navigate(go.dataset.go);});
  restoreFallbackRoute();
  window.addEventListener('popstate',()=>{if(S.user)restoreCurrentRoute(true);});
  window.addEventListener('osim:cache-updated',event=>{
    if(!S.user)return;
    const info=event.detail||{};
    if(info.type==='summary'&&S.route==='dashboard'){renderDashboard(false);return;}
    if(info.type!=='list')return;
    if(S.route==='dashboard'&&info.entity==='Calendar'){renderDashboard(false);return;}
    if(S.route==='Users'&&['Users','Roles'].includes(info.entity)){renderUsers();return;}
    if(MOD[S.route]){
      const related=Object.values(relationColumns[S.route]||{}).some(spec=>spec[0]===info.entity);
      if(info.entity===S.route||info.entity==='Field_Config'||related)loadModuleRows(S.route);
    }
  });
  boot();
})();
