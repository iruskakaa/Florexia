/* Florexia - çekirdek: durum, API, yardımcılar, avatar, müzik, modal, bildirim */
(function () {
  const F = window.F = window.F || {};
  F.token = localStorage.getItem('florexia_token') || '';
  F.me = null;
  F.lang = localStorage.getItem('florexia_lang') || 'tr';
  F.presence = new Set();
  F.views = {};
  F.currentRoom = null;
  F.role = null;
  F.gameState = null;
  F.unread = 0;
  F.shopFilter = 'all';
  F.wardrobeCat = 'colors';
  F.lbTab = 'innocent';
  F.profileUserId = null;
  F.profilePreview = false;
  F.profileGuestbook = [];
  F.activeConv = null;
  F.authTab = 'login';

  // Karakter renkleri (sunucudaki COLORS listesiyle aynı)
  F.COLORS = [
    { id: 'color_burgundy', color: '#9c1730' }, { id: 'color_navy', color: '#2a4a8c' }, { id: 'color_pink', color: '#ff9cc4' },
    { id: 'color_red', color: '#e01020' }, { id: 'color_green', color: '#2aa04a' }, { id: 'color_blue', color: '#2f7fe0' },
    { id: 'color_yellow', color: '#f5c62e' }, { id: 'color_purple', color: '#8f2fbc' }, { id: 'color_lilac', color: '#c9a0f0' },
    { id: 'color_black', color: '#1d1d24' }, { id: 'color_brown', color: '#8a532d' }, { id: 'color_orange', color: '#f07a25' }
  ];
  F.colorHex = (id) => { const c = F.COLORS.find(x => x.id === id); return c ? c.color : '#9c1730'; };
  F.$ = (sel, root) => (root || document).querySelector(sel);
  F.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  // Süslü (şekilli) Unicode harfleri normal harfe çevirir: "Lᴀᴠɪɴɪᴀ" -> "Lavinia"
  const FANCY = {
    '\u1D00': 'a', '\u0299': 'b', '\u1D04': 'c', '\u1D05': 'd', '\u1D07': 'e', '\uA730': 'f', '\u0262': 'g', '\u029C': 'h',
    '\u026A': 'i', '\u1D0A': 'j', '\u1D0B': 'k', '\u029F': 'l', '\u1D0D': 'm', '\u0274': 'n', '\u1D0F': 'o', '\u1D18': 'p',
    '\u0280': 'r', '\uA731': 's', '\u1D1B': 't', '\u1D1C': 'u', '\u1D20': 'v', '\u1D21': 'w', '\u028F': 'y', '\u1D22': 'z',
    '\u1D43': 'a', '\u1D47': 'b', '\u1D9C': 'c', '\u1D48': 'd', '\u1D49': 'e', '\u1DA0': 'f', '\u1D4D': 'g', '\u02B0': 'h',
    '\u2071': 'i', '\u02B2': 'j', '\u1D4F': 'k', '\u02E1': 'l', '\u1D50': 'm', '\u207F': 'n', '\u1D52': 'o', '\u1D56': 'p',
    '\u02B3': 'r', '\u02E2': 's', '\u1D57': 't', '\u1D58': 'u', '\u1D5B': 'v', '\u02B7': 'w', '\u02E3': 'x', '\u02B8': 'y', '\u1DBB': 'z',
    '\u1D2C': 'A', '\u1D2E': 'B', '\u1D30': 'D', '\u1D31': 'E', '\u1D33': 'G', '\u1D34': 'H', '\u1D35': 'I', '\u1D36': 'J',
    '\u1D37': 'K', '\u1D38': 'L', '\u1D39': 'M', '\u1D3A': 'N', '\u1D3C': 'O', '\u1D3E': 'P', '\u1D3F': 'R', '\u1D40': 'T',
    '\u1D41': 'U', '\u2C7D': 'V', '\u1D42': 'W', '\u1D4A': 'a', '\u2090': 'a', '\u2091': 'e', '\u2092': 'o', '\u2093': 'x',
    '\u2095': 'h', '\u2096': 'k', '\u2097': 'l', '\u2098': 'm', '\u2099': 'n', '\u209A': 'p', '\u209B': 's', '\u209C': 't'
  };
  F.plain = (s) => {
    s = String(s == null ? '' : s);
    if (/^[\x20-\x7E\u00A0-\u024F\u2000-\u206F]*$/.test(s)) return s;
    let n = s;
    try { n = s.normalize('NFKC'); } catch (e) { /* yok */ }
    let out = '';
    for (const ch of n) out += FANCY[ch] || ch;
    return out;
  };
  F.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  F.fmt = (n) => Number(n || 0).toLocaleString('tr-TR');
  F.fmtDate = (ts, withTime) => {
    if (!ts) return '';
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    const opt = { day: '2-digit', month: 'short', year: 'numeric' };
    if (withTime) { opt.hour = '2-digit'; opt.minute = '2-digit'; }
    try { return d.toLocaleDateString(F.lang === 'en' ? 'en-GB' : 'tr-TR', opt); } catch (e) { return d.toLocaleDateString(); }
  };
  F.days = (n) => n + ' ' + t('daysUnit');
  // İlk gün 1. gün: takvim günü farkı + 1 (UTC+3)
  F.dayCount = (since, nowTs) => {
    const s = Number(since);
    if (!s || !Number.isFinite(s)) return 1;
    const tz = 3 * 3600000;
    const a = Math.floor((s + tz) / 86400000);
    const b = Math.floor(((nowTs == null ? Date.now() : nowTs) + tz) / 86400000);
    return Math.max(1, b - a + 1);
  };
  F.err = (code) => t('err_' + (code || 'BAD'));
  F.icon = (name, cls) => {
    if (!name) return '';
    const map = { gift_rose: 'rose', gift_teddy: 'teddy', gift_choco: 'choco', gift_cake: 'cake', gift_fireworks: 'fireworks', gift_crown: 'crown', gift_dragon: 'dragon' };
    const n = map[name] || name;
    if (!/^[a-z0-9-]+$/.test(n)) return '';
    return '<img class="ic' + (cls ? ' ' + cls : '') + '" src="/img/icons/' + n + '.svg?v=1" alt="">';
  };
  /* @kullanici etiketlerini tıklanabilir bağlantıya çevirir (metin önce kaçırılır). */
  F.linkify = (s) => F.esc(s).replace(/(^|[^\w@\/])@([a-zA-Z0-9_]{3,16})(?![a-zA-Z0-9_])/g, (m, pre, un) => pre + '<a href="#" class="mention" data-mention="' + un.toLowerCase() + '">@' + un + '</a>');
  F._mentionCache = {};
  F.resolveMention = async (username) => {
    const un = String(username || '').toLowerCase();
    if (!/^[a-z0-9_]{3,16}$/.test(un)) return;
    let id = F._mentionCache[un];
    if (id === undefined) {
      const r = await F.api('/user/by-username/' + encodeURIComponent(un));
      if (r.ok && r.data && r.data.id) { id = r.data.id; F._mentionCache[un] = id; }
      else { F._mentionCache[un] = null; id = null; }
    }
    if (id) F.openUserProfile(id);
    else F.toast(t('userNotFound'), 'info');
  };

  F.api = async (path, method, body) => {
    try {
      const res = await fetch((window.FLOREXIA_API || '') + '/api' + path, {
        method: method || 'GET',
        headers: { 'Content-Type': 'application/json', 'x-token': F.token || '' },
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      let data = {};
      try { data = await res.json(); } catch (e) { /* boş */ }
      if (res.status === 401 && path !== '/login' && path !== '/register') {
        F.logoutLocal();
        if (window.showAuth) window.showAuth();
      }
      if (data && data.error === 'BANNED') {
        F.logoutLocal();
        if (window.showAuth) window.showAuth();
        F.toast(F.err('BANNED'), 'error');
      }
      return { ok: res.ok, status: res.status, data, error: data.error || (res.ok ? undefined : 'HTTP') };
    } catch (e) {
      return { ok: false, status: 0, data: {}, error: 'NET' };
    }
  };

  F.toast = (msg, type) => {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || 'info');
    el.textContent = msg;
    root.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3400);
  };
  F.toastErr = (code) => F.toast(F.err(code), 'error');
  /* #view kalıcıdır: her görünüm çiziminde eski tıklama dinleyicisini kaldır */
  F.viewClick = (root, handler) => {
    if (root._viewClick) root.removeEventListener('click', root._viewClick);
    root._viewClick = handler;
    root.addEventListener('click', handler);
  };

  /* ---- Modal ---- */
  F.modal = (html, opts) => {
    opts = opts || {};
    const root = document.getElementById('modalRoot');
    root.innerHTML = '<div class="modal-backdrop"><div class="modal ' + (opts.cls || '') + '">' + html + '</div></div>';
    root.classList.remove('hidden');
    const back = root.querySelector('.modal-backdrop');
    if (opts.dismiss !== false) back.addEventListener('mousedown', (e) => { if (e.target === back) F.closeModal(); });
    return root.querySelector('.modal');
  };
  F.closeModal = () => {
    const root = document.getElementById('modalRoot');
    root.classList.add('hidden');
    root.innerHTML = '';
  };
  F.confirm = (title, text, okText, danger) => new Promise((resolve) => {
    const m = F.modal(
      '<h3>' + F.esc(title) + '</h3><p class="muted">' + F.esc(text) + '</p>' +
      '<div class="row end gap"><button class="btn ghost" data-cf="no">' + F.esc(t('cancel')) + '</button>' +
      '<button class="btn ' + (danger ? 'danger' : 'primary') + '" data-cf="yes">' + F.esc(okText || t('confirm')) + '</button></div>'
    );
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cf]');
      if (!b) return;
      F.closeModal();
      resolve(b.dataset.cf === 'yes');
    });
  });
  F.prompt = (title, placeholder, value, multiline) => new Promise((resolve) => {
    const field = multiline
      ? '<textarea id="pmInput" rows="4" placeholder="' + F.esc(placeholder || '') + '">' + F.esc(value || '') + '</textarea>'
      : '<input id="pmInput" placeholder="' + F.esc(placeholder || '') + '" value="' + F.esc(value || '') + '">';
    const m = F.modal(
      '<h3>' + F.esc(title) + '</h3>' + field +
      '<div class="row end gap"><button class="btn ghost" data-pm="no">' + F.esc(t('cancel')) + '</button>' +
      '<button class="btn primary" data-pm="yes">' + F.esc(t('ok')) + '</button></div>'
    );
    const input = m.querySelector('#pmInput');
    setTimeout(() => input.focus(), 30);
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pm]');
      if (!b) return;
      const val = input.value;
      F.closeModal();
      resolve(b.dataset.pm === 'yes' ? val : null);
    });
  });

  /* ---- Avatar / çerçeve ---- */
  F.FRAME_IDS = ['frame_lace', 'frame_ornate', 'frame_birds', 'frame_text', 'frame_heart', 'frame_flowers', 'frame_net', 'frame_gothic', 'frame_flag', 'frame_snow', 'frame_bow', 'frame_ribbon', 'frame_lily', 'frame_master', 'frame_pearl', 'frame_gothic2', 'frame_lacebow', 'frame_smoke', 'frame_snake', 'frame_floral', 'frame_heartlace', 'frame_wings', 'frame_music', 'frame_piano', 'frame_thorns', 'frame_inkring', 'frame_cathedral', 'frame_rosegarland', 'frame_inksplash', 'frame_silverfiligree', 'frame_crystal', 'frame_blueskulls', 'frame_diamondwreath', 'frame_heroic', 'frame_billionaire'];
  F.FRAME_SVG = new Set(['frame_flag', 'frame_snow', 'frame_bow', 'frame_ribbon', 'frame_lily', 'frame_master', 'frame_pearl', 'frame_gothic2', 'frame_lacebow', 'frame_smoke', 'frame_snake', 'frame_floral', 'frame_heartlace', 'frame_wings', 'frame_music', 'frame_piano']);
  F.FRAME_GIF = new Set(['frame_diamondwreath', 'frame_heroic', 'frame_billionaire']);
  F.avatar = (u, size, extra) => {
    size = size || 56;
    const frame = (u && u.frame) || 'frame_default';
    const avatar = (u && u.avatar) || '';
    const name = (u && (u.name || u.username)) || '?';
    const inner = avatar
      ? '<img src="' + F.esc(avatar) + '" alt="">'
      : '<span class="av-letter">' + F.esc((Array.from(String(name))[0] || '?').toUpperCase()) + '</span>';
    const g = (u && u.gender) === 'e' ? 'g-m' : 'g-f';
    const hasFrame = F.FRAME_IDS.includes(frame);
    const isSvgFrame = F.FRAME_SVG.has(frame);
    const isGifFrame = F.FRAME_GIF.has(frame);
    const frameImg = hasFrame ? '<img class="av-frame" src="/img/frames/' + F.esc(frame) + (isGifFrame ? '.gif?v=1' : isSvgFrame ? '.svg?v=5' : '.png?v=4') + '" alt="">' : '';
    return '<div class="av f-' + F.esc(frame) + ' ' + g + ' ' + (isSvgFrame ? 'svg-frame ' : '') + (extra || '') + '" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.42) + 'px">' + frameImg + '<div class="av-core">' + inner + '</div></div>';
  };

  /* ---- Çoklu avatar önizlemeleri ---- */
  /* Büyük (ör. animasyonlu GIF) avatarlar mağaza kartlarında onlarca kez tekrarlanmasın:
     bir kez 128px küçük JPEG'e indirilir, tüm önizlemeler bu kopyayı kullanır. */
  F.BIG_AVATAR = 60000;
  F.thumbFor = null; F.thumb = null;
  F.makeAvatarThumb = (src, cb) => {
    if (!src) return;
    if (F.thumbFor === src && F.thumb) { if (cb) cb(F.thumb); return; }
    if (F._thumbFor === src) { if (cb) F._thumbWait.push(cb); return; }
    F._thumbFor = src; F._thumbWait = cb ? [cb] : [];
    const done = (url) => {
      F.thumbFor = src; F.thumb = url;
      const list = F._thumbWait || []; F._thumbWait = []; F._thumbFor = null;
      list.forEach(fn => { try { fn(url); } catch (e) { /* yok */ } });
    };
    const img = new Image();
    img.onload = () => {
      try {
        const S = 128;
        const w = img.naturalWidth || img.width || S, h = img.naturalHeight || img.height || S;
        const sc = Math.max(S / w, S / h);
        const dw = w * sc, dh = h * sc;
        const c = document.createElement('canvas'); c.width = S; c.height = S;
        c.getContext('2d').drawImage(img, (S - dw) / 2, (S - dh) / 2, dw, dh);
        done(c.toDataURL('image/jpeg', 0.85));
      } catch (e) { done(src); }
    };
    img.onerror = () => done(src);
    img.src = src;
  };
  /* Önizlemede kullanılacak avatar kaynağı: büyükse küçük kopya hazır olana dek boş (harf) döner */
  F.previewAvatarSrc = (avatar) => {
    avatar = avatar || '';
    if (avatar.length <= F.BIG_AVATAR) return avatar;
    if (F.thumbFor === avatar && F.thumb) return F.thumb;
    F.makeAvatarThumb(avatar);
    return '';
  };

  /* ---- Kazanılan rozetler (seviyenin yanında gösterilir) ---- */
  F.badgeChips = (u) => {
    const ids = (u && u.badges) || [];
    if (!ids.length) return '';
    const map = {};
    ((F.catalog && F.catalog.badges) || []).forEach(b => { map[b.id] = b; });
    let chips = '';
    ids.forEach(id => {
      const b = map[id];
      if (!b) return;
      const nm = (b.name && (b.name[F.lang] || b.name.tr)) || id;
      chips += '<span class="b-chip">' + F.icon(b.icon) + ' ' + F.esc(nm) + '</span>';
    });
    return chips ? '<span class="badge-chips">' + chips + '</span>' : '';
  };

  /* ---- Kulüp avatarı ---- */
  F.clubAvatar = (c, size) => {
    size = size || 48;
    const name = (c && c.name) || '?';
    const inner = c && c.avatar
      ? '<img src="' + F.esc(c.avatar) + '" alt="">'
      : '<span class="av-letter">' + F.esc((Array.from(String(name))[0] || '?').toUpperCase()) + '</span>';
    return '<div class="av club-av" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.42) + 'px"><div class="av-core">' + inner + '</div></div>';
  };

  /* ---- Dosya -> dataURL ---- */
  F.readImage = (file, max) => new Promise((resolve, reject) => {
    max = max || 900;
    if (!file) return reject('NO_MEDIA');
    if (file.size > 9 * 1024 * 1024) return reject('TOO_BIG');
    const fr = new FileReader();
    fr.onload = () => {
      if (file.type === 'image/gif' && file.size <= 1.5 * 1024 * 1024) return resolve(fr.result);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        try { resolve(c.toDataURL('image/jpeg', 0.86)); } catch (e) { reject('BAD_IMAGE'); }
      };
      img.onerror = () => reject('BAD_IMAGE');
      img.src = fr.result;
    };
    fr.onerror = () => reject('READ');
    fr.readAsDataURL(file);
  });

  /* ---- Profil fotoğrafı kırpma: sürükle, yakınlaştır, daireye yerleştir ---- */
  /* Çözünürlüğü opts.size kadar kare JPEG dataURL döner. Vazgeçilirse null. */
  F.cropImage = (file, opts) => new Promise((resolve, reject) => {
    opts = opts || {};
    const OUT = opts.size || 512;
    if (!file) return reject('NO_MEDIA');
    if (file.size > 9 * 1024 * 1024) return reject('TOO_BIG');
    /* Küçük GIF'ler animasyonlu kalsın, kırpılmaz */
    if (file.type === 'image/gif' && file.size <= 1.5 * 1024 * 1024) return F.readImage(file, OUT).then(resolve, reject);
    const fr = new FileReader();
    fr.onerror = () => reject('READ');
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject('BAD_IMAGE');
      img.onload = () => {
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        if (!iw || !ih) return reject('BAD_IMAGE');
        const ov = document.createElement('div');
        ov.className = 'crop-ov';
        ov.innerHTML =
          '<div class="crop-box"><h3>' + F.esc(t('cropTitle')) + '</h3>' +
          '<div class="crop-stage"><img class="crop-img" alt="" draggable="false"><div class="crop-ring"></div></div>' +
          '<input type="range" class="crop-zoom" min="1" max="4" step="0.01" value="1" aria-label="zoom">' +
          '<p class="muted small">' + F.esc(t('cropHint')) + '</p>' +
          '<div class="row end gap"><button class="btn ghost" data-crop="cancel">' + F.esc(t('cancel')) + '</button>' +
          '<button class="btn primary" data-crop="ok">' + F.esc(t('cropOk')) + '</button></div></div>';
        document.body.appendChild(ov);
        const stage = ov.querySelector('.crop-stage'), imgEl = ov.querySelector('.crop-img'), slider = ov.querySelector('.crop-zoom');
        imgEl.src = img.src;
        const SW = stage.clientWidth || 300;
        const k = Math.max(SW / iw, SW / ih);   // zoom 1: daireyi tamamen kaplar
        const w = iw * k, h = ih * k;
        let z = 1, x = 0, y = 0;
        const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
        const apply = () => {
          const mx = Math.max(0, (w * z - SW) / 2), my = Math.max(0, (h * z - SW) / 2);
          x = clamp(x, -mx, mx); y = clamp(y, -my, my);
          imgEl.style.width = w + 'px'; imgEl.style.height = h + 'px';
          imgEl.style.transform = 'translate(-50%,-50%) translate(' + x + 'px,' + y + 'px) scale(' + z + ')';
        };
        apply();
        const pts = new Map();
        let pinchDist = 0;
        const dist = () => { const a = [...pts.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
        stage.addEventListener('pointerdown', (e) => {
          stage.setPointerCapture(e.pointerId);
          pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pts.size === 2) pinchDist = dist();
        });
        stage.addEventListener('pointermove', (e) => {
          const p = pts.get(e.pointerId);
          if (!p) return;
          if (pts.size === 1) {
            x += e.clientX - p.x; y += e.clientY - p.y;
            p.x = e.clientX; p.y = e.clientY;
            apply();
          } else if (pts.size === 2) {
            p.x = e.clientX; p.y = e.clientY;
            const d = dist();
            if (pinchDist > 0 && d > 0) { z = clamp(z * (d / pinchDist), 1, 4); slider.value = z; apply(); }
            pinchDist = d;
          }
        });
        const up = (e) => { pts.delete(e.pointerId); pinchDist = 0; };
        stage.addEventListener('pointerup', up);
        stage.addEventListener('pointercancel', up);
        stage.addEventListener('wheel', (e) => {
          e.preventDefault();
          z = clamp(z * (e.deltaY < 0 ? 1.1 : 0.9), 1, 4); slider.value = z; apply();
        }, { passive: false });
        slider.addEventListener('input', () => { z = clamp(+slider.value, 1, 4); apply(); });
        ov.addEventListener('click', (e) => {
          const b = e.target.closest('[data-crop]');
          if (!b) return;
          if (b.dataset.crop === 'cancel') { ov.remove(); return resolve(null); }
          try {
            const sw = SW / (k * z);
            const sx = clamp(iw / 2 - x / (k * z), 0, Math.max(0, iw - sw));
            const sy = clamp(ih / 2 - y / (k * z), 0, Math.max(0, ih - sw));
            const c = document.createElement('canvas'); c.width = OUT; c.height = OUT;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, OUT, OUT);
            ctx.drawImage(img, sx, sy, sw, sw, 0, 0, OUT, OUT);
            const out = c.toDataURL('image/jpeg', 0.88);
            ov.remove();
            resolve(out);
          } catch (err) { ov.remove(); reject('BAD_IMAGE'); }
        });
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });

  F.readMedia = (file, max) => new Promise((resolve, reject) => {
    if (!file) return reject('NO_MEDIA');
    if (file.size > 9 * 1024 * 1024) return reject('TOO_BIG');
    const isVideo = /^video\//.test(file.type);
    if (isVideo) {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject('READ');
      fr.readAsDataURL(file);
      return;
    }
    F.readImage(file, max || 1200).then(resolve, reject);
  });
  F.copy = (text) => {
    const done = () => F.toast(t('copied'), 'ok');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
    else {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) { /* yok */ }
      ta.remove(); done();
    }
  };

  /* ---- Müzik (WebAudio, oyunun kendi besteleri) ---- */
  F.music = {
    ctx: null, timer: null, current: null, step: 0,
    TRACKS: {
      track_florex: { ms: 250, wave: 'triangle', notes: [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 76, 74, 72, 0] },
      track_garden: { ms: 300, wave: 'sine', notes: [76, 79, 84, 79, 81, 79, 76, 74, 76, 72, 74, 76, 79, 76, 72, 0] },
      track_mansion: { ms: 280, wave: 'sawtooth', notes: [69, 72, 76, 72, 71, 74, 79, 74, 69, 72, 76, 81, 79, 76, 74, 72] },
      track_wedding: { ms: 260, wave: 'triangle', notes: [72, 77, 81, 77, 76, 81, 84, 81, 79, 84, 88, 84, 83, 81, 79, 77] }
    },
    note(midi, wave, vol, dur) {
      if (!this.ctx) return;
      try {
        const f = 440 * Math.pow(2, (midi - 69) / 12);
        const t0 = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = wave || 'triangle';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol || 0.05, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.34));
        osc.connect(g); g.connect(this.ctx.destination);
        osc.start(t0); osc.stop(t0 + (dur || 0.34) + 0.03);
      } catch (e) { /* yok */ }
    },
    play(id) {
      if (!id || !this.TRACKS[id]) return this.stop();
      if (this.current === id && this.timer) return;
      this.stop();
      try {
        this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) { return; }
      const tr = this.TRACKS[id];
      this.current = id; this.step = 0;
      const tick = () => {
        const n = tr.notes[this.step % tr.notes.length];
        if (n) {
          this.note(n, tr.wave, 0.045, (tr.ms * 1.5) / 1000);
          if (this.step % 4 === 0) this.note(n - 24, 'sine', 0.07, (tr.ms * 4) / 1000);
        }
        this.step++;
      };
      tick();
      this.timer = setInterval(tick, tr.ms);
    },
    stop() { if (this.timer) clearInterval(this.timer); this.timer = null; this.current = null; },
    isPlaying(id) { return this.current === id && !!this.timer; }
  };

  /* ---- Hediye animasyonu (ekran katmanı) ---- */
  F.giftIcon = (g, cls) => {
    if (typeof g === 'string') g = (F.giftItem && F.giftItem(g)) || { icon: g };
    if (!g) return F.icon('gift');
    if (g.img) return '<img class="ic gift-pic' + (cls ? ' ' + cls : '') + '" src="' + F.esc(g.img) + '?v=1" alt="">';
    return F.icon(g.icon || 'gift');
  };
  F.giftAnim = (from, gift, to) => {
    const layer = document.getElementById('giftLayer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = 'gift-anim';
    el.innerHTML =
      '<div class="ga-card">' +
      F.avatar(from, 54, 'ga-av') +
      '<div class="ga-mid"><div class="ga-gift">' + F.giftIcon(gift) + '</div>' +
      '<div class="ga-text"><b>' + F.esc(from.name || '') + '</b> → <b>' + F.esc(to ? to.name : '') + '</b><br><span>' + F.esc(lname(gift.name)) + ' +' + (gift.fame || 0) + ' ' + F.icon('fame') + '</span></div></div>' +
      '</div>';
    layer.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 3600);
  };

  F.roleLabel = (role) => {
    if (role === 'killer') return t('roleKillerShort');
    if (role === 'sheriff') return t('roleSheriffShort');
    if (role === 'rescuer') return t('roleRescuerShort');
    return t('roleInnocentShort');
  };
  F.roleEmoji = (role) => role === 'killer' ? 'knife' : role === 'sheriff' ? 'gun' : role === 'rescuer' ? 'shield' : 'innocent';
})();
