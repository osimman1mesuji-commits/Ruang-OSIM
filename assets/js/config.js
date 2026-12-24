/* Konfigurasi publik frontend. Isi URL Cloudflare Worker setelah backend selesai dipasang. */
window.OSIM_CONFIG = {
  APP_NAME: 'Ruang OSIM',
  // GitHub Pages project site. Kosongkan ('') bila kelak memakai domain/root Pages.
  BASE_PATH: window.location.hostname.endsWith('.github.io') ? '/OSIM_Workspace_Database' : '',
  API_URL: '', // Diisi setelah Cloudflare Worker berhasil di-deploy.
  SUPER_ADMIN_USERNAME: 'admin_OSIM_irfan(^_^)',
  TIMEZONE: 'Asia/Jakarta',
  CURRENCY: 'IDR',
  DEFAULT_THEME: 'system'
};
