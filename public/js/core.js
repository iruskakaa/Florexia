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
  F.wardrobeCat = 'frames';
  F.lbTab = 'fame';
  F.profileUserId = null;
  F.activeConv = null;
  F.authTab = 'login';

  F.$ = (sel, root) => (root || document).querySelector(sel);
  F.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  F.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  F.fmt = (n) => Number(n || 0).toLocaleString('tr-TR');
  F.days = (n) => n + ' ' + t('daysUnit');
  F.err = (code) => t('err_' + (code || 'BAD'));
  F.icon = (name, cls) => {
    if (!name) return '';
    const map = { gift_rose: 'rose', gift_teddy: 'teddy', gift_choco: 'choco', gift_cake: 'cake', gift_fireworks: 'fireworks', gift_crown: 'crown', gift_dragon: 'dragon' };
    const n = map[name] || name;
    if (!/^[a-z0-9-]+$/.test(n)) return '';
    return '<img class="ic' + (cls ? ' ' + cls : '') + '" src="/img/icons/' + n + '.svg?v=1" alt="">';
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
  F.avatar = (u, size, extra) => {
    size = size || 56;
    const frame = (u && u.frame) || 'frame_default';
    const avatar = (u && u.avatar) || '';
    const name = (u && (u.name || u.username)) || '?';
    const inner = avatar
      ? '<img src="' + F.esc(avatar) + '" alt="">'
      : '<span class="av-letter">' + F.esc(String(name).charAt(0).toUpperCase()) + '</span>';
    const g = (u && u.gender) === 'e' ? 'g-m' : 'g-f';
    return '<div class="av f-' + F.esc(frame) + ' ' + g + ' ' + (extra || '') + '" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.42) + 'px"><div class="av-core">' + inner + '</div></div>';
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
  F.giftAnim = (from, gift, to) => {
    const layer = document.getElementById('giftLayer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = 'gift-anim';
    el.innerHTML =
      '<div class="ga-card">' +
      F.avatar(from, 54, 'ga-av') +
      '<div class="ga-mid"><div class="ga-gift">' + F.icon(gift.icon || 'gift') + '</div>' +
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
