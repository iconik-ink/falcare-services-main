/* Falcare auth: Supabase sessions, role routing, per-account cart/profile.
   Load order in <head>:  supabase-js CDN → js/supabase.js → js/auth.js
   Protected pages then call:  FalcareAuth.guard(['client']);
   NOTE: guard() only decides what the page shows. The real protection is Row Level Security in the database. */
(function () {
  var ls = window.localStorage, sb = window.sb;
  var getI = Storage.prototype.getItem, setI = Storage.prototype.setItem, remI = Storage.prototype.removeItem;
  var HOME = { client: 'dashboard.html', worker: 'worker-chat.html', admin: 'admin-chat.html' };
  var ref = (window.FALCARE_SUPABASE_URL || '').replace(/^https:\/\/([^.]+)\..*$/, '$1');
  var PER_USER = /^falcare_(cart|orders|profile)$/;

  /* Supabase keeps its session in localStorage, so the account email is known synchronously. */
  function cachedUser() {
    try { var s = JSON.parse(getI.call(ls, 'sb-' + ref + '-auth-token')); return s && s.user ? s.user : null; }
    catch (e) { return null; }
  }
  var u = cachedUser();
  var who = ((u && u.email) || 'guest').toLowerCase();
  function key(k) { return k + ':' + who; }

  /* Existing pages keep using falcare_cart / falcare_orders / falcare_profile unchanged;
     the data is stored per account (or under "guest" before login). */
  Storage.prototype.getItem = function (k) { return this === ls && PER_USER.test(k) ? getI.call(this, key(k)) : getI.call(this, k); };
  Storage.prototype.setItem = function (k, v) { return this === ls && PER_USER.test(k) ? setI.call(this, key(k), v) : setI.call(this, k, v); };
  Storage.prototype.removeItem = function (k) { return this === ls && PER_USER.test(k) ? remI.call(this, key(k)) : remI.call(this, k); };

  /* A cart built before logging in moves into the account on first login. */
  if (who !== 'guest') {
    try {
      var g = getI.call(ls, 'falcare_cart:guest');
      if (g) { if (!getI.call(ls, key('falcare_cart'))) setI.call(ls, key('falcare_cart'), g); remI.call(ls, 'falcare_cart:guest'); }
    } catch (e) {}
  }

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function profile() {
    if (!sb) return Promise.resolve(null);
    return sb.auth.getSession().then(function (r) {
      var s = r.data && r.data.session;
      if (!s) return null;
      return sb.from('profiles').select('id,role,status,display_name,email').eq('id', s.user.id).maybeSingle()
        .then(function (q) { return q.data || { id: s.user.id, role: null, status: null, email: s.user.email }; });
    });
  }

  function signOut() {
    var done = function () { location.href = 'index.html'; };
    if (sb) sb.auth.signOut().then(done, done); else done();
  }

  function chip(p) {
    var side = document.querySelector('aside.side');
    if (!side || document.getElementById('fc-acct')) return;
    var st = document.createElement('style');
    st.textContent = '#fc-acct{display:flex;align-items:center;gap:10px;margin-top:auto;padding:10px;border-radius:14px;background:rgba(255,255,255,.08)}' +
      '#fc-acct+.bottom{margin-top:0}#fc-acct .fc-av{width:38px;height:38px;border-radius:50%;flex:none;background:#6428B3;display:grid;place-items:center;font-weight:700;color:#fff}' +
      '#fc-acct div{min-width:0;font-size:.8rem;line-height:1.25}#fc-acct b{display:block;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '#fc-acct small{display:block;color:#b8a3cc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '#fc-acct button{margin-top:2px;background:none;border:0;padding:0;color:#CBA5ED;text-decoration:underline;font:inherit;cursor:pointer}';
    document.head.appendChild(st);
    var d = document.createElement('div');
    d.id = 'fc-acct';
    d.innerHTML = '<span class="fc-av">' + esc((p.display_name || p.email || '?')[0].toUpperCase()) + '</span>' +
      '<div><b>' + esc(p.display_name || 'My account') + '</b><small>' + esc(p.email) + '</small><button type="button" id="fc-out">Sign out</button></div>';
    side.insertBefore(d, side.querySelector('.bottom') || null);
    d.querySelector('#fc-out').onclick = signOut;
  }

  function guard(roles) {
    var hide = document.createElement('style');
    hide.id = 'fc-hide'; hide.textContent = 'html{visibility:hidden}';
    document.head.appendChild(hide);
    function show() { var e = document.getElementById('fc-hide'); if (e) e.remove(); }
    function go(url) { location.replace(url); }
    if (!sb) { console.error('Supabase did not load; guard skipped.'); return show(); }
    return profile().then(function (p) {
      var here = (location.pathname.split('/').pop() || 'index.html') + location.hash;
      if (!p) return go('login.html?next=' + encodeURIComponent(here));
      if (!p.role) return go('login.html?state=noprofile');
      if (p.status !== 'active') return go('login.html?state=' + encodeURIComponent(p.status));
      if (roles.indexOf(p.role) < 0) return go(HOME[p.role]);
      try { if (!getI.call(ls, key('falcare_profile'))) setI.call(ls, key('falcare_profile'), JSON.stringify({ name: p.display_name || '', email: p.email })); } catch (e) {}
      var ready = function () { chip(p); show(); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
    }).catch(function () { go('login.html'); });
  }

  /* Public pages: turn <a id="loginLink"> into a link to the person's own dashboard once signed in. */
  document.addEventListener('DOMContentLoaded', function () {
    var a = document.getElementById('loginLink');
    if (!a || !u) return;
    profile().then(function (p) {
      if (p && p.role && p.status === 'active') { a.textContent = 'My account'; a.href = HOME[p.role]; }
    });
  });

  window.FalcareAuth = { profile: profile, guard: guard, signOut: signOut, home: HOME };
})();
