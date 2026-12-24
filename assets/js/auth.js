(function () {
  const KEY = 'osim_cloudflare_session_token';
  const USER = 'osim_cloudflare_session_user';
  // Token Apps Script lama tidak dapat dipakai pada backend Cloudflare.
  sessionStorage.removeItem('osim_session_token');
  sessionStorage.removeItem('osim_session_user');
  window.OSIM_AUTH = {
    token: () => sessionStorage.getItem(KEY) || '',
    user: () => { try { return JSON.parse(sessionStorage.getItem(USER) || 'null'); } catch (_) { return null; } },
    set(session) {
      sessionStorage.setItem(KEY, session.token);
      sessionStorage.setItem(USER, JSON.stringify(session.user || {}));
    },
    setUser(user) { sessionStorage.setItem(USER, JSON.stringify(user || {})); },
    clear() { sessionStorage.removeItem(KEY); sessionStorage.removeItem(USER); },
    isLoggedIn() { return Boolean(this.token()); }
  };
})();
