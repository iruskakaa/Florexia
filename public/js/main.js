/* Florexia - giriş, gezinme, soket bağlantısı, bildirimler */
(function () {
  const F = window.F;
  const E = F.esc;
  const $ = F.$;
  const NAV = [
    ['lobby', 'lobby', 'nav_lobby'], ['profile', 'profile', 'nav_profile'], ['friends', 'friends', 'nav_friends'],
    ['messages', 'messages', 'nav_messages'], ['leaderboard', 'leaderboard', 'nav_leaderboard'], ['wardrobe', 'wardrobe', 'nav_wardrobe'],
    ['shop', 'shop', 'nav_shop'], ['quests', 'quests', 'nav_quests'], ['clubs', 'clubs', 'nav_clubs'],
    ['newspaper', 'news', 'nav_newspaper'], ['confessions', 'confession', 'nav_confessions'], ['settings', 'settings', 'nav_settings']
  ];
  // Arama motorları ve yapay zeka araçları için tanıtım metni sayfada kalır; sadece gizlenir.
  const siteIntro = document.getElementById('siteIntro');
  if (siteIntro) siteIntro.style.display = 'none';

  F.view = 'lobby';
  F.catalog = null;

  F.cachedMe = () => {
    try { return JSON.parse(localStorage.getItem('florexia_me') || 'null'); } catch (e) { return null; }
  };
  F.cacheMe = (user) => {
    if (!user) return;
    try { localStorage.setItem('florexia_me', JSON.stringify(user)); } catch (e) { /* dolu */ }
  };
  F.setMe = (user) => {
    if (!user) return;
    F.me = user;
    F.cacheMe(user);
    if (user.settings && user.settings.lang && user.settings.lang !== F.lang) {
      F.lang = user.settings.lang;
      localStorage.setItem('florexia_lang', F.lang);
      document.documentElement.lang = F.lang;
    }
    F.renderChrome();
  };
  F.refreshMe = async () => { const r = await F.api('/me'); if (r.ok && r.data.user) { F.setMe(r.data.user); if (Array.isArray(r.data.levelRewards)) r.data.levelRewards.forEach(showLevelReward); } return F.me; };
  function showLevelReward(r) {
    if (!r) return;
    F.toast(t(r.frame ? 'n_levelreward_frame' : 'n_levelreward', { level: r.level, diamonds: r.diamonds }), 'ok');
  }
  F.ensureCatalog = async () => {
    if (F.catalog) return F.catalog;
    const r = await F.api('/catalog');
    if (r.ok) F.catalog = r.data;
    return F.catalog;
  };
  F.updateBadges = () => F.renderChrome();

  F.renderChrome = () => {
    const me = F.me;
    if (!me) return;
    const tb = $('#topbar');
    const lvl = Math.max(1, me.level || 1);
    const xp = me.xp || 0;
    const xpPrev = (me.xpForCurrent != null) ? me.xpForCurrent : (5 * lvl * (lvl - 1));
    const xpNext = (me.xpForNext != null) ? me.xpForNext : (5 * (lvl + 1) * lvl);
    const xpNeeded = Math.max(1, xpNext - xpPrev);
    const xpProgress = Math.max(0, Math.min(xpNeeded, xp - xpPrev));
    const xpPct = Math.max(0, Math.min(100, Math.round((xpProgress / xpNeeded) * 100)));
    tb.innerHTML = '<button class="brand" id="brandBtn"><img class="brand-cat" src="/img/splash/cat-sit.svg" alt=""><span>Florexia</span></button>' +
      '<div class="hud-xp">' +
      '<span class="lv-badge" title="' + E(t('level')) + '">' + F.fmt(lvl) + '</span>' +
      F.badgeChips(me) +
      '<div class="xp-wrap"><div class="xp-top"><span>' + E(me.name) + '</span><span>' + F.fmt(xpProgress) + ' / ' + F.fmt(xpNeeded) + ' XP</span></div>' +
      '<div class="xp-bar"><i style="width:' + xpPct + '%"></i></div></div></div>' +
      '<div class="tb-right">' +
      '<span class="chip coin" title="' + E(t('diamonds')) + '">' + F.icon('diamond') + ' <b>' + F.fmt(me.diamonds) + '</b></span>' +
      '<button class="tb-profile" id="tbProfile">' + F.avatar({ name: me.name, avatar: me.avatar, frame: me.equipped.frame, gender: me.gender }, 38) + '<span class="tb-name">' + E(me.name) + '</span></button>' +
      '</div>';
    tb.querySelector('#brandBtn').addEventListener('click', () => F.showView('lobby'));
    tb.querySelector('#tbProfile').addEventListener('click', () => F.openUserProfile(me.id));

    const nav = $('#nav');
    nav.innerHTML = NAV.map(([k, ic, key]) => {
      let badge = '';
      if (k === 'messages' && F.unread) badge = '<span class="nav-badge">' + F.unread + '</span>';
      if (k === 'friends' && me.friendReqs && me.friendReqs.length) badge = '<span class="nav-badge">' + me.friendReqs.length + '</span>';
      return '<button class="nav-item ' + (F.view === k ? 'active' : '') + '" data-nav="' + k + '"><span class="ni">' + F.icon(ic) + '</span><span class="nl">' + E(t(key)) + '</span>' + badge + '</button>';
    }).join('');
    nav.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.nav === 'messages') F.activeConv = null;
      if (b.dataset.nav === 'clubs') F.clubId = null;
      F.showView(b.dataset.nav);
    }));
  };

  F.showView = (name, opts) => {
    opts = opts || {};
    if (!F.me) return;
    if (typeof F.views[name] !== 'function') name = 'lobby';
    if (name !== 'profile') { F.profileUserId = null; F.profilePreview = false; }
    if (name !== 'clubs') F.clubId = null;
    if (name !== 'messages' || !opts.keepConv) {
      if (name !== 'messages') { F.activeConv = null; F.chatRedraw = null; F.activeConvData = null; }
    }
    F.view = name;
    F.renderChrome();
    const view = $('#view');
    if (view) view.scrollTop = 0;
    try { F.views[name](); } catch (e) { console.error(e); }
  };

  F.setLang = (lang) => {
    F.lang = lang === 'en' ? 'en' : 'tr';
    localStorage.setItem('florexia_lang', F.lang);
    document.documentElement.lang = F.lang;
    F.renderChrome();
    if (F.currentRoom && F.showRoom) F.showRoom(F.currentRoom);
    if (F.me && typeof F.views[F.view] === 'function') F.views[F.view]();
  };

  F.logoutLocal = () => {
    localStorage.removeItem('florexia_token');
    localStorage.removeItem('florexia_me');
    F.token = ''; F.me = null; F.unread = 0; F.currentRoom = null; F.role = null;
    if (F.socket) { try { F.socket.removeAllListeners(); F.socket.disconnect(); } catch (e) { /* yok */ } F.socket = null; }
    if (F.hideGameScreen) F.hideGameScreen();
    const rs = $('#roomScreen'); if (rs) { rs.classList.add('hidden'); rs.innerHTML = ''; }
    const app = $('#app'); if (app) app.classList.add('hidden');
    F.closeModal();
  };
  F.logout = () => { F.logoutLocal(); window.showAuth(); };

  /* ---------- bildirimler ---------- */
  function shareMsg(m) {
    if (m.type === 'msg') return m.name + ': ' + m.text;
    if (m.type === 'groupmsg') return m.group + ' • ' + m.name + ': ' + m.text;
    return '';
  }

  function onNotify(n) {
    if (!n || !n.type) return;
    const fromName = n.from ? n.from.name : (n.by ? n.by.name : '');
    switch (n.type) {
      case 'friendreq':
        F.toast(t('n_friendreq', { name: fromName }), 'info'); F.refreshMe();
        if (F.view === 'friends') F.views.friends();
        break;
      case 'friendaccept':
        F.toast(t('n_friendaccept', { name: fromName }), 'ok'); F.refreshMe();
        if (F.view === 'friends') F.views.friends();
        break;
      case 'msg': {
        if (F.view === 'messages' && F.activeConv === n.convId) break;
        F.toast(n.group ? (n.name + ' • ' + n.from.name + ': ' + n.text) : (n.from.name + ': ' + n.text), 'info');
        F.unread = (F.unread || 0) + 1;
        F.updateBadges();
        if (F.view === 'messages' && !F.activeConv) F.views.messages();
        break;
      }
      case 'added_group':
        F.toast(t('n_added_group', { name: fromName, group: n.name }), 'info');
        break;
      case 'gift':
        F.toast(t('n_gift', { name: fromName, gift: lname(n.gift.name) }), 'ok');
        F.giftAnim(n.from, n.gift, F.miniMe());
        break;
      case 'club_admin':
        F.toast(t(n.admin ? 'n_club_admin_yes' : 'n_club_admin_no', { club: n.club, name: fromName }), 'info');
        if (F.view === 'clubs') F.views.clubs();
        break;
      case 'like': F.toast(t('n_like', { name: fromName }), 'info'); break;
      case 'postlike': F.toast(t('n_postlike', { name: fromName }), 'info'); break;
      case 'storylike': F.toast(t('n_storylike', { name: fromName }), 'info'); break;
      case 'comment': F.toast(t('n_comment', { name: fromName, text: n.text }), 'info'); break;
      case 'invite': showInvite(n); break;
      case 'proposal': F.showProposal(n); break;
      case 'married_yes': F.toast(t('n_married_yes', { name: fromName }), 'ok'); F.refreshMe(); break;
      case 'married_no': F.toast(t('n_married_no', { name: fromName }), 'info'); F.refreshMe(); break;
      case 'divorced': F.toast(t('n_divorced', { name: fromName }), 'info'); F.refreshMe(); break;
      case 'levelup': F.toast(t('n_levelup', { level: n.level, diamonds: n.diamonds }), 'ok'); break;
      case 'levelreward': showLevelReward(n); break;
      case 'gbnote': F.toast(t('n_gbnote', { name: fromName, text: n.text }), 'info'); break;
      case 'gblike': F.toast(t('n_gblike', { name: fromName }), 'info'); break;
      case 'gbreply': F.toast(t('n_gbreply', { name: fromName, text: n.text }), 'info'); break;
      default: break;
    }
  }

  function showInvite(n) {
    const m = F.modal(
      '<h3>' + F.icon('house') + ' ' + E(t('inviteTitle')) + '</h3>' +
      '<div class="row center gap">' + F.avatar(n.from, 56) + '<p>' + E(t('inviteText', { name: n.from.name, code: n.code })) + '</p></div>' +
      '<div class="row end gap"><button class="btn ghost" data-close>' + E(t('close')) + '</button><button class="btn primary" data-join>' + E(t('joinNow')) + '</button></div>'
    );
    m.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      if (!e.target.closest('[data-join]')) return;
      F.closeModal();
      if (F.socket) F.socket.emit('room:code', { code: n.code });
    });
  }

  F.connectSocket = () => {
    if (F.socket) { try { F.socket.removeAllListeners(); F.socket.disconnect(); } catch (e) { /* yok */ } }
    const s = F.socket = window.FLOREXIA_API ? window.io(window.FLOREXIA_API, { forceNew: true, transports: ['websocket'] }) : window.io({ forceNew: true, transports: ['websocket'] });
    s.on('connect', () => s.emit('hello', { token: F.token }));
    s.on('authfail', () => { F.logoutLocal(); window.showAuth(); });
    s.on('banned', () => { F.logoutLocal(); window.showAuth(); F.toast(F.err('BANNED'), 'error'); });
    s.on('me', (u) => F.setMe(u));
    s.on('presence', (d) => {
      F.presence = new Set((d && d.ids) || []);
      F.presenceRooms = (d && d.rooms) || {};
      if (F.view === 'lobby' && F.me && $('#modalRoot').classList.contains('hidden')) {
        const ae = document.activeElement;
        if (!ae || !/INPUT|TEXTAREA|SELECT/.test(ae.tagName)) F.views.lobby();
      }
    });
    s.on('notify', onNotify);
    s.on('convevent', (d) => {
      if (d.updated) { if (F.view === 'messages') F.views.messages(); return; }
      if (F.view === 'messages' && F.activeConv === d.convId) F.refreshChat && F.refreshChat(d.convId);
      else if (F.view === 'messages' && !F.activeConv) F.views.messages();
    });
    s.on('convread', (d) => { if (F.view === 'messages' && F.activeConv === d.convId) F.refreshChat && F.refreshChat(d.convId); });
    if (F.initRoomSockets) F.initRoomSockets();
    if (F.initGameSockets) F.initGameSockets();
  };

  /* ---------- giriş ekranı ---------- */
  window.showAuth = () => {
    if (F.hideGameScreen) F.hideGameScreen();
    const app = $('#app'); if (app) app.classList.add('hidden');
    const rs = $('#roomScreen'); if (rs) { rs.classList.add('hidden'); rs.innerHTML = ''; }
    const scr = $('#authScreen');
    if (!scr) return;
    scr.classList.remove('hidden');
    F.authTab = F.authTab || 'login';
    const tab = F.authTab;
    const lang = F.lang;
    scr.innerHTML = '<div class="auth-wrap"><div class="auth-card">' +
      '<div class="auth-logo"><img src="/img/splash/cat-peek-dark.svg" alt=""></div><h1 class="auth-title">Florexia</h1>' +
      '<p class="muted center">' + E(t('tagline')) + '</p>' +
      '<div class="tabs center-tabs"><button class="tab ' + (tab === 'login' ? 'active' : '') + '" data-authtab="login">' + E(t('login')) + '</button>' +
      '<button class="tab ' + (tab === 'register' ? 'active' : '') + '" data-authtab="register">' + E(t('register')) + '</button></div>' +
      '<form id="authForm" class="auth-form">' +
      '<label class="field"><span>' + E(t('username')) + '</span><input id="auUser" autocomplete="username" maxlength="16" placeholder="' + E(t('usernameHint')) + '"></label>' +
      '<label class="field"><span>' + E(t('password')) + '</span><input id="auPass" type="password" maxlength="64" autocomplete="' + (tab === 'login' ? 'current-password' : 'new-password') + '"></label>' +
      (tab === 'register'
        ? '<label class="field"><span>' + E(t('displayName')) + '</span><input id="auName" maxlength="24"></label>' +
          '<div class="field"><span>' + E(t('gender')) + '</span><div class="seg">' +
          '<button type="button" class="active" data-gender="k">' + E(t('girl')) + '</button><button type="button" data-gender="e">' + E(t('boy')) + '</button></div></div>' +
          '<div class="field"><span>' + E(t('birthday')) + '</span><div class="bday-row">' +
          '<select id="auBdayD"><option value="">' + E(t('birthdayDay')) + '</option>' + Array.from({ length: 31 }, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + '</option>').join('') + '</select>' +
          '<select id="auBdayM"><option value="">' + E(t('birthdayMonth')) + '</option>' + Array.from({ length: 12 }, (_, i) => '<option value="' + (i + 1) + '">' + E(t('month_' + (i + 1))) + '</option>').join('') + '</select></div>' +
          '<span class="muted small">' + E(t('birthdayNoYear')) + '</span></div>'
        : '') +
      '<button class="btn primary big full" type="submit">' + E(t(tab)) + '</button>' +
      '</form>' +
      '<div class="auth-lang"><button class="' + (lang === 'tr' ? 'active' : '') + '" data-alang="tr">Türkçe</button><button class="' + (lang === 'en' ? 'active' : '') + '" data-alang="en">English</button></div>' +
      '</div></div>';
    let gender = 'k';
    scr.querySelectorAll('[data-authtab]').forEach(b => b.addEventListener('click', () => { F.authTab = b.dataset.authtab; window.showAuth(); }));
    scr.querySelectorAll('[data-gender]').forEach(b => b.addEventListener('click', () => {
      gender = b.dataset.gender;
      scr.querySelectorAll('[data-gender]').forEach(x => x.classList.toggle('active', x === b));
    }));
    scr.querySelectorAll('[data-alang]').forEach(b => b.addEventListener('click', () => {
      F.lang = b.dataset.alang; localStorage.setItem('florexia_lang', F.lang); window.showAuth();
    }));
    const authForm = scr.querySelector('#authForm');
    const authBtn = authForm.querySelector('button[type="submit"]');
    let authBusy = false;
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (authBusy) return;
      const username = scr.querySelector('#auUser').value.trim().toLowerCase();
      const password = scr.querySelector('#auPass').value;
      let birthday = null;
      if (tab === 'register') {
        if (!/^[a-z0-9_]{3,16}$/.test(username)) return F.toastErr('BAD_USERNAME');
        if (password.length < 4) return F.toastErr('BAD_PASSWORD');
        const bdM = Number(scr.querySelector('#auBdayM').value || 0);
        const bdD = Number(scr.querySelector('#auBdayD').value || 0);
        if (!bdM || !bdD) return F.toastErr('BAD_BIRTHDAY');
        const dim = new Date(2024, bdM, 0).getDate();
        if (bdD > dim) return F.toastErr('BAD_BIRTHDAY');
        birthday = { month: bdM, day: bdD };
      } else if (!username || !password) return F.toastErr('BAD_LOGIN');
      authBusy = true;
      if (authBtn) authBtn.disabled = true;
      let r;
      if (tab === 'login') r = await F.api('/login', 'POST', { username, password });
      else r = await F.api('/register', 'POST', { username, password, name: (scr.querySelector('#auName').value.trim() || username), gender, birthday });
      authBusy = false;
      if (authBtn) authBtn.disabled = false;
      if (!r.ok) {
        if (tab === 'register' && r.error === 'USERNAME_TAKEN') return F.toast(t('err_USERNAME_TAKEN') + ' ' + t('err_TRY_ANOTHER'), 'error');
        return F.toastErr(r.error);
      }
      enterApp(r.data.token, r.data.user);
    });
  };

  async function enterApp(token, user) {
    F.token = token;
    localStorage.setItem('florexia_token', token);
    F.me = user;
    F.cacheMe(user);
    if (user.settings && user.settings.lang) {
      F.lang = user.settings.lang;
      localStorage.setItem('florexia_lang', F.lang);
    }
    document.documentElement.lang = F.lang;
    await F.ensureCatalog();
    const ascr = $('#authScreen'); if (ascr) ascr.classList.add('hidden');
    const app = $('#app'); if (app) app.classList.remove('hidden');
    F.authTab = 'login';
    F.view = 'lobby';
    F.renderChrome();
    F.connectSocket();
    F.showView('lobby');
    F.toast(t('welcomeUser', { name: user.name }), 'ok');
  }

  /* ---------- @etiketleme: tıklanınca etiketlenen kişinin profiline git ---------- */
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-mention]');
    if (!a) return;
    e.preventDefault();
    if (a.closest('#modalRoot')) F.closeModal();
    F.resolveMention(a.dataset.mention);
  });

  /* ---------- açılış ekranı ---------- */
  let splashTimer = 0;
  F.hideSplash = () => {
    const sp = document.getElementById('splash');
    if (!sp || sp.classList.contains('out')) return;
    sp.classList.add('out');
    clearTimeout(splashTimer);
    setTimeout(() => sp.remove(), 800);
  };
  splashTimer = setTimeout(F.hideSplash, 3300);
  const splashEl = document.getElementById('splash');
  if (splashEl) splashEl.addEventListener('pointerdown', F.hideSplash);

  (async function boot() {
    document.documentElement.lang = F.lang;
    if (F.token) {
      let r = await F.api('/me');
      // Geçici ağ/tünel hatasında oturumu silme; birkaç kez dene.
      for (let i = 0; !r.ok && r.status !== 401 && i < 4; i++) {
        await new Promise(res => setTimeout(res, 1200));
        r = await F.api('/me');
      }
      if (r.ok && r.data.user) { enterApp(F.token, r.data.user); return; }
      if (r.status !== 401 && r.status !== 403) {
        const cached = F.cachedMe();
        if (cached) { enterApp(F.token, cached); return; }
      }
    }
    window.showAuth();
  })();
})();
