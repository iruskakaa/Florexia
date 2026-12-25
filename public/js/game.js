/* Florexia - oyun ekranı: canvas çizim, hareket, eylem, sonuç */
(function () {
  const F = window.F;
  const MAPS = window.FLOREX_MAPS;
  const E = F.esc;
  const ICO = {};
  function icoImg(name) { if (!ICO[name]) { const im = new Image(); im.src = '/img/icons/' + name + '.svg?v=1'; ICO[name] = im; } return ICO[name]; }
  function drawIco(name, x, y, size) { const im = icoImg(name); if (im.complete && im.naturalWidth) ctx.drawImage(im, x - size / 2, y - size / 2, size, size); }
  let canvas, ctx, dpr = 1;
  let running = false, rafId = 0, lastTs = 0;
  let meId = null;
  let keys = { up: false, down: false, left: false, right: false };
  let localCd = 0;
  let feed = [];
  let endedAt = 0;
  let resultShown = false;
  const view = { players: [], pos: {}, guns: [], state: null, timeLeft: 0, result: null, reason: '', results: null };
  const SHOE = { shoes_basic: '#3b3b44', shoes_sneakers: '#f4f4f4', shoes_boots: '#6b3e1d', shoes_heels: '#d81b60', shoes_neon: '#00e5ff' };
  const WEAPON = { weapon_black: '#2b2b33', weapon_gold: '#f5c542', weapon_ruby: '#e0355c', weapon_neon: '#00e5ff', weapon_ice: '#a8e6ff' };
  const KNIFE = { knife_black: '#2b2b33', knife_gold: '#f5c542', knife_ruby: '#e0355c', knife_neon: '#00e5ff', knife_ice: '#a8e6ff' };

  const gameEl = () => document.getElementById('gameScreen');
  F.gameVisible = () => { const el = gameEl(); return !!el && !el.classList.contains('hidden'); };

  function resize() {
    if (!canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  }

  function enterLandscape() {
    const el = gameEl();
    if (!el) return;
    try {
      const req = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
      if (req && req.then) {
        req.then(() => {
          try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* yok */ }
        }).catch(() => {});
      }
    } catch (e) { /* yok */ }
  }
  F.exitLandscape = () => {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* yok */ }
    try { if (document.fullscreenElement && document.exitFullscreen) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* yok */ }
  };

  F.showGameScreen = () => {
    const el = gameEl();
    if (!el) return;
    const hint = document.getElementById('rotateHint');
    if (hint) hint.textContent = t('rotateHint');
    meId = F.me.id;
    keys = { up: false, down: false, left: false, right: false };
    if (F.resetJoy) F.resetJoy();
    localCd = 0; feed = []; endedAt = 0; resultShown = false;
    view.players = []; view.pos = {}; view.guns = []; view.state = 'playing'; view.timeLeft = 0;
    view.result = null; view.reason = ''; view.results = null;
    el.classList.remove('hidden');
    document.body.classList.add('in-game');
    enterLandscape();
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');
    resize();
    const res = document.getElementById('hudResult');
    if (res) { res.classList.add('hidden'); res.innerHTML = ''; }
    if (!running) { running = true; lastTs = 0; rafId = requestAnimationFrame(frame); }
  };

  F.hideGameScreen = () => {
    const el = gameEl();
    if (!el) return;
    el.classList.add('hidden');
    document.body.classList.remove('in-game');
    F.exitLandscape();
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    keys = { up: false, down: false, left: false, right: false };
    if (F.resetJoy) F.resetJoy();
    view.players = []; view.pos = {}; view.guns = []; view.results = null; view.result = null;
    resultShown = false;
  };

  function sendInput(action) {
    if (!F.socket) return;
    const payload = { up: keys.up, down: keys.down, left: keys.left, right: keys.right };
    if (action) payload.action = true;
    F.socket.emit('game:input', payload);
  }
  function doAction() {
    if (!F.gameVisible()) return;
    if (localCd > 0) return;
    const r = F.role;
    if (!r || r === 'innocent') return;
    sendInput(true);
    localCd = r === 'killer' ? 5 : 3;
  }

  function pInfo(id) {
    const room = F.currentRoom;
    if (!room) return null;
    return room.players.find(p => p.id === id) || null;
  }
  function skinColor(id) {
    const s = ((F.catalog && F.catalog.skins) || []).find(x => x.id === id);
    return s ? s.color : '#ffe0bd';
  }
  function rr(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y); c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad); c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad); c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  /* ---------- çizim ---------- */
  function drawFloor(flIdx) {
    const fl = MAPS.floors[flIdx];
    ctx.fillStyle = '#12080b';
    ctx.fillRect(0, 0, MAPS.W, MAPS.H);
    // odalar
    fl.rooms.forEach(r => {
      ctx.fillStyle = r.color;
      rr(ctx, r.x + 8, r.y + 8, r.w - 16, r.h - 16, 12); ctx.fill();
      // hafif iç gölge
      ctx.strokeStyle = 'rgba(120,20,45,0.16)';
      ctx.lineWidth = 3;
      rr(ctx, r.x + 14, r.y + 14, r.w - 28, r.h - 28, 10); ctx.stroke();
    });
    // halı / dekor noktaları
    fl.rooms.forEach(r => {
      if (r.key === 'hall') return;
    });
    // oda isimleri
    fl.rooms.forEach(r => {
      const label = lname(r.name);
      ctx.font = 'bold 21px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const ty = r.key === 'hall' ? r.y + 26 : (r.y + 38);
      const tw = ctx.measureText(label).width + 22;
      ctx.fillStyle = 'rgba(70,15,28,0.3)';
      rr(ctx, r.x + r.w / 2 - tw / 2, ty - 16, tw, 32, 16); ctx.fill();
      ctx.fillStyle = '#421420';
      ctx.fillText(label, r.x + r.w / 2, ty);
    });
    // duvarlar
    fl.walls.forEach(w => {
      ctx.fillStyle = '#e8d4d8';
      ctx.fillRect(w[0], w[1], w[2], w[3]);
      ctx.fillStyle = 'rgba(120,20,45,0.35)';
      ctx.fillRect(w[0], w[1] + w[3] - 4, w[2], 4);
    });
    // merdivenler
    fl.stairs.forEach(s => {
      const g = ctx.createLinearGradient(s.x, s.y, s.x, s.y + s.h);
      g.addColorStop(0, s.dir === 'up' ? '#c2183f' : '#5a3a42');
      g.addColorStop(1, s.dir === 'up' ? '#7a0f2a' : '#2e1a20');
      ctx.fillStyle = g;
      rr(ctx, s.x, s.y, s.w, s.h, 10); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
      rr(ctx, s.x + 3, s.y + 3, s.w - 6, s.h - 6, 8); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(s.dir === 'up' ? '▲' : '▼', s.x + s.w / 2, s.y + s.h / 2 - 6);
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(s.dir === 'up' ? lname(MAPS.floors[s.to].name) : lname(MAPS.floors[s.to].name), s.x + s.w / 2, s.y + s.h - 14);
    });
  }

  function drawHair(hair, dead) {
    ctx.fillStyle = dead ? '#d8d8f0' : '#3a2418';
    if (hair === 'hair_long') {
      ctx.beginPath(); ctx.arc(0, -20, 13.5, Math.PI, 0); ctx.fill();
      rr(ctx, -15, -21, 6, 22, 3); ctx.fill();
      rr(ctx, 9, -21, 6, 22, 3); ctx.fill();
    } else if (hair === 'hair_bun') {
      ctx.beginPath(); ctx.arc(0, -20, 13, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -34, 7, 0, 7); ctx.fill();
    } else if (hair === 'hair_spiky') {
      ctx.beginPath(); ctx.arc(0, -20, 13, Math.PI, 0); ctx.fill();
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 6 - 4, -28); ctx.lineTo(i * 6, -40); ctx.lineTo(i * 6 + 4, -28);
        ctx.closePath(); ctx.fill();
      }
    } else if (hair === 'hair_mohawk') {
      rr(ctx, -4, -42, 8, 24, 4); ctx.fill();
    } else if (hair === 'hair_twin') {
      ctx.beginPath(); ctx.arc(0, -20, 13, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.arc(-15, -16, 6, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(15, -16, 6, 0, 7); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, -20, 13, Math.PI * 1.03, Math.PI * 1.97); ctx.fill();
    }
  }

  function drawPlayer(p, pos, nowTs) {
    const info = pInfo(p.id);
    const isMe = p.id === meId;
    const dead = !p.a;
    const eq = (info && info.equipped) || {};
    ctx.save();
    ctx.translate(pos.x, pos.y);
    if (dead) ctx.globalAlpha = 0.6;
    // gölge
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(0, 24, 16, 6, 0, 0, 7); ctx.fill();
    // ayakkabılar
    ctx.fillStyle = dead ? '#babae0' : (SHOE[eq.shoes] || '#3b3b44');
    rr(ctx, -10, 16, 8, 8, 3); ctx.fill();
    rr(ctx, 2, 16, 8, 8, 3); ctx.fill();
    // gövde
    const girl = info ? info.gender !== 'e' : true;
    ctx.fillStyle = dead ? '#e3e3ff' : (girl ? '#ff8fb8' : '#6bb8ff');
    rr(ctx, -12, -6, 24, 25, 9); ctx.fill();
    if (info && info.gender !== 'e' && !dead) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, -12, 6, 24, 5, 2); ctx.fill(); }
    // kendi silahım / bıçağım (mağazadan alınan renk)
    if (isMe && !dead && F.role && view.state === 'playing') {
      if (F.role === 'sheriff' || F.role === 'rescuer') {
        ctx.fillStyle = WEAPON[eq.weapon] || '#2b2b33';
        rr(ctx, 8, -3, 17, 7, 2); ctx.fill();
        rr(ctx, 9, 3, 5, 9, 2); ctx.fill();
      } else if (F.role === 'killer') {
        ctx.fillStyle = KNIFE[eq.knife] || '#2b2b33';
        ctx.beginPath(); ctx.moveTo(10, 1); ctx.lineTo(31, -9); ctx.lineTo(32, -4); ctx.lineTo(12, 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(15,10,25,0.6)'; rr(ctx, 6, 2, 8, 5, 2); ctx.fill();
      }
    }
    // kafa
    ctx.fillStyle = dead ? '#f6f6ff' : skinColor(eq.skin);
    ctx.beginPath(); ctx.arc(0, -19, 12, 0, 7); ctx.fill();
    // saç
    if (!dead) drawHair(eq.hair || 'hair_short', false);
    // yüz
    if (dead) {
      ctx.strokeStyle = '#7777aa'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-7, -22); ctx.lineTo(-2, -17); ctx.moveTo(-2, -22); ctx.lineTo(-7, -17);
      ctx.moveTo(2, -22); ctx.lineTo(7, -17); ctx.moveTo(7, -22); ctx.lineTo(2, -17); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -12, 2.5, 0, 7); ctx.fillStyle = '#7777aa'; ctx.fill();
    } else {
      ctx.fillStyle = '#2b1b12';
      ctx.beginPath(); ctx.arc(-4.5, -19, 1.9, 0, 7); ctx.arc(4.5, -19, 1.9, 0, 7); ctx.fill();
      ctx.strokeStyle = '#b04a5a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, -14, 3.4, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
    // rol işareti
    const role = (isMe && F.role && view.state === 'playing') ? F.role : (view.results && view.results[p.id] ? view.results[p.id].role : null);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (dead) drawIco('ghost', 0, -45, 22);
    else if (role) drawIco(F.roleEmoji(role), 0, -44, 20);
    if (isMe && role && role !== 'innocent' && !dead) {
      const pulse = 0.5 + 0.5 * Math.sin(nowTs / 250);
      ctx.strokeStyle = role === 'killer' ? 'rgba(255,60,90,' + (0.4 + pulse * 0.5) + ')' : 'rgba(80,220,255,' + (0.4 + pulse * 0.5) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 22, 22, 9, 0, 0, 7); ctx.stroke();
    }
    // isim
    const label = ((info ? info.name : '?') + (isMe ? ' (' + t('you') + ')' : '')).slice(0, 22);
    ctx.font = 'bold 13px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = isMe ? 'rgba(255,214,90,0.95)' : 'rgba(18,12,30,0.82)';
    rr(ctx, -w / 2, -82, w, 21, 10); ctx.fill();
    ctx.fillStyle = isMe ? '#2a1a00' : '#ffffff';
    ctx.fillText(label, 0, -71);
    ctx.restore();
  }

  function draw(ts) {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#080405';
    ctx.fillRect(0, 0, W, H);

    const mePos = view.pos[meId];
    const floorIdx = mePos ? mePos.f : 0;
    const scale = Math.max(0.6, Math.min(1.3, Math.min(W / 760, H / 900)));
    const halfW = W / (2 * scale), halfH = H / (2 * scale);
    let camX = mePos ? mePos.x : MAPS.W / 2;
    let camY = mePos ? mePos.y : MAPS.H / 2;
    camX = halfW * 2 >= MAPS.W ? MAPS.W / 2 : Math.max(halfW, Math.min(MAPS.W - halfW, camX));
    camY = halfH * 2 >= MAPS.H ? MAPS.H / 2 : Math.max(halfH, Math.min(MAPS.H - halfH, camY));

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-camX, -camY);

    drawFloor(floorIdx);

    // düşen silahlar
    view.guns.forEach(g => {
      if (g.f !== floorIdx) return;
      ctx.save();
      ctx.translate(g.x, g.y);
      const pulse = 0.6 + 0.4 * Math.sin(ts / 200);
      ctx.fillStyle = 'rgba(255,220,90,' + (0.22 * pulse) + ')';
      ctx.beginPath(); ctx.arc(0, 0, 22 + pulse * 6, 0, 7); ctx.fill();
      drawIco('gun', 0, 0, 30);
      ctx.restore();
    });

    // oyuncular
    view.players.forEach(p => {
      const pos = view.pos[p.id];
      if (!pos || pos.f !== floorIdx) return;
      drawPlayer(p, pos, ts);
    });
    ctx.restore();
  }

  /* ---------- HUD ---------- */
  function feedHTML() {
    const now = Date.now();
    feed = feed.filter(f => now - f.ts < 6500);
    return feed.map((f, i) => '<div class="feed-item" style="opacity:' + Math.max(0.25, 1 - (now - f.ts) / 6500).toFixed(2) + '">' + E(f.text) + '</div>').join('');
  }

  function updateHud() {
    const timer = document.getElementById('hudTimer');
    if (!timer) return;
    const tl = Math.max(0, view.timeLeft || 0);
    timer.innerHTML = F.icon('clock') + ' ' + Math.floor(tl / 60) + ':' + String(tl % 60).padStart(2, '0');
    const alive = view.players.filter(p => p.a).length;
    document.getElementById('hudAlive').innerHTML = F.icon('heart') + ' ' + t('alive', { n: alive });
    const mePos = view.pos[meId];
    const fl = mePos ? mePos.f : 0;
    document.getElementById('hudFloor').innerHTML = F.icon('house') + ' ' + t('floor', { n: fl + 1 }) + ' • ' + lname(MAPS.floors[fl].name);

    const roleEl = document.getElementById('hudRole');
    const r = F.role || 'innocent';
    roleEl.className = 'hud-role r-' + r;
    roleEl.innerHTML = '<span class="role-ic">' + F.icon(F.roleEmoji(r)) + '</span><b>' + E(F.roleLabel(r)) + '</b>';

    const btn = document.getElementById('hudAction');
    const meP = view.players.find(p => p.id === meId);
    const canAct = r === 'killer' || r === 'sheriff' || r === 'rescuer';
    if (btn) {
      if (!canAct || !meP || !meP.a || view.state !== 'playing') btn.classList.add('hidden');
      else {
        btn.classList.remove('hidden');
        btn.className = 'action-btn r-' + r + (localCd > 0 ? ' cd' : '');
        btn.innerHTML = localCd > 0 ? F.icon('hourglass') + ' ' + localCd.toFixed(1) : (r === 'killer' ? F.icon('knife') + ' ' + t('actionKill') : F.icon('gun') + ' ' + t('actionShoot'));
      }
    }
    const deadEl = document.getElementById('hudDead');
    if (deadEl) {
      const show = view.state === 'playing' && meP && !meP.a;
      deadEl.classList.toggle('hidden', !show);
      deadEl.innerHTML = F.icon('ghost') + ' ' + E(t('youDied'));
    }
    const hint = document.querySelector('.hud-hint');
    if (hint) hint.textContent = F.isTouch ? t('controlsTouch') : t('controlsKb');
    const fEl = document.getElementById('hudFeed');
    if (fEl) fEl.innerHTML = feedHTML();
    if (resultShown) {
      const c = document.getElementById('resultCount');
      if (c) c.textContent = t('waitingGarden', { n: Math.max(0, Math.ceil((endedAt - Date.now()) / 1000)) });
    }
  }

  function renderResult() {
    const el = document.getElementById('hudResult');
    if (!el || !view.results || !view.result) return;
    const winner = view.result;
    const meRes = view.results[meId];
    const reasonText = view.reason === 'time' ? t('timeUp') : winner === 'killers' ? t('allGood') : t('allKillers');
    const room = F.currentRoom;
    const rows = Object.entries(view.results).map(([id, r]) => {
      const info = (room && room.players.find(p => p.id === id)) || { name: '?', frame: 'frame_default' };
      return '<div class="result-row ' + (r.won ? 'won' : 'lost') + '">' + F.avatar(info, 34) +
        '<span class="rr-name">' + E(info.name) + '</span>' +
        '<span class="rr-role">' + F.icon(F.roleEmoji(r.role)) + ' ' + E(F.roleLabel(r.role)) + '</span>' +
        '<span class="rr-won">' + F.icon(r.won ? 'leaderboard' : 'skull') + '</span></div>';
    }).join('');
    el.innerHTML = '<div class="result-card ' + winner + '">' +
      '<div class="result-banner">' + (winner === 'killers' ? F.icon('knife') + ' ' + E(t('killerWin')) : F.icon('innocent') + ' ' + E(t('innocentWin'))) + '</div>' +
      '<p class="center muted">' + E(reasonText) + '</p>' +
      (meRes ? '<div class="result-reward ' + (meRes.won ? 'won' : 'lost') + '">' + E(meRes.won ? t('youWon', { xp: 80, d: 40 }) : t('youLost', { xp: 30, d: 15 })) + '</div>' : '') +
      '<div class="result-list">' + rows + '</div>' +
      '<div class="center muted small" id="resultCount"></div></div>';
    el.classList.remove('hidden');
    updateHud();
  }

  /* ---------- döngü ---------- */
  function frame(ts) {
    if (!running) return;
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (localCd > 0) localCd = Math.max(0, localCd - dt);
    const k = Math.min(1, dt * 15);
    view.players.forEach(p => {
      const cur = view.pos[p.id];
      if (!cur) return;
      if (cur.f !== p.f) { cur.f = p.f; cur.x = p.x; cur.y = p.y; return; }
      cur.x += (p.x - cur.x) * k;
      cur.y += (p.y - cur.y) * k;
    });
    draw(ts);
    updateHud();
    rafId = requestAnimationFrame(frame);
  }

  /* ---------- olaylar ---------- */
  function addFeed(text) {
    feed.push({ text, ts: Date.now() });
    if (feed.length > 5) feed.shift();
  }

  function onGame(s) {
    if (!F.gameVisible()) {
      if (s.state === 'playing' && F.currentRoom) F.showGameScreen();
      else return;
    }
    if (s.state === 'playing' && resultShown) {
      resultShown = false; endedAt = 0; feed = [];
      view.pos = {}; view.results = null; view.result = null;
      const r = document.getElementById('hudResult');
      if (r) { r.classList.add('hidden'); r.innerHTML = ''; }
    }
    view.state = s.state;
    view.timeLeft = s.timeLeft;
    view.result = s.result || null;
    view.reason = s.reason || view.reason || '';
    view.players = s.players || [];
    view.guns = s.guns || [];
    const seen = new Set();
    view.players.forEach(p => {
      seen.add(p.id);
      const cur = view.pos[p.id];
      if (!cur || cur.f !== p.f || Math.hypot(p.x - cur.x, p.y - cur.y) > 280) view.pos[p.id] = { x: p.x, y: p.y, f: p.f };
    });
    Object.keys(view.pos).forEach(id => { if (!seen.has(id)) delete view.pos[id]; });
    if (s.results) {
      view.results = s.results;
      if (!resultShown) { resultShown = true; endedAt = Date.now(); renderResult(); }
    }
  }

  function onEvent(ev) {
    const room = F.currentRoom;
    if (!room) return;
    const nm = (id) => { const p = room.players.find(x => x.id === id); return p ? p.name : '?'; };
    if (ev.type === 'shot') addFeed(t('eventShot', { name: nm(ev.by) }));
    else if (ev.type === 'death') addFeed(t('eventDeath', { name: nm(ev.target) }));
    else if (ev.type === 'pickup') addFeed(t('eventPickup', { name: nm(ev.by) }));
  }

  function onEnd(d) {
    view.results = d.results; view.result = d.winner; view.reason = d.reason || '';
    endedAt = Date.now();
    if (!resultShown) { resultShown = true; renderResult(); }
    setTimeout(() => { if (F.gameVisible() && resultShown) F.hideGameScreen(); }, 9600);
  }

  const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  function onKeyDown(e) {
    if (!F.gameVisible()) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = KEYMAP[e.code];
    if (k) { if (!keys[k]) { keys[k] = true; sendInput(false); } e.preventDefault(); return; }
    if ((e.code === 'KeyE' || e.code === 'Space') && !e.repeat) { doAction(); e.preventDefault(); }
  }
  function onKeyUp(e) {
    if (!F.gameVisible()) return;
    const k = KEYMAP[e.code];
    if (k) { keys[k] = false; sendInput(false); }
  }

  F.onRole = () => { localCd = 0; };
  F.initGameSockets = () => {
    const s = F.socket;
    if (s && !s._gameBound) {
      s._gameBound = true;
      s.on('game', onGame);
      s.on('gameev', onEvent);
      s.on('gameend', onEnd);
    }
    if (F._gameInit) return;
    F._gameInit = true;
    F.isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => {
      if (!F.gameVisible()) return;
      if (F.resetJoy) { F.resetJoy(); return; }
      keys = { up: false, down: false, left: false, right: false };
      sendInput(false);
    });
    const el = gameEl();
    if (!el) return;
    const joy = el.querySelector('#joystick');
    const knob = el.querySelector('#joyKnob');
    if (joy) {
      let joyId = null;
      const DEAD = 0.3;
      F.resetJoy = () => {
        joyId = null;
        if (knob) knob.style.transform = 'translate(0px, 0px)';
        if (keys.up || keys.down || keys.left || keys.right) {
          keys.up = false; keys.down = false; keys.left = false; keys.right = false;
          sendInput(false);
        }
      };
      const moveJoy = (e) => {
        const r = joy.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const dist = Math.hypot(dx, dy);
        const max = r.width * 0.32;
        const k = dist ? Math.min(1, dist / max) : 0;
        const nx = dist ? dx / dist : 0, ny = dist ? dy / dist : 0;
        if (knob) knob.style.transform = 'translate(' + (nx * k * max).toFixed(1) + 'px,' + (ny * k * max).toFixed(1) + 'px)';
        const vx = nx * k, vy = ny * k;
        const up = vy < -DEAD, down = vy > DEAD, left = vx < -DEAD, right = vx > DEAD;
        if (up !== keys.up || down !== keys.down || left !== keys.left || right !== keys.right) {
          keys.up = up; keys.down = down; keys.left = left; keys.right = right;
          sendInput(false);
        }
      };
      joy.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        joyId = e.pointerId;
        try { joy.setPointerCapture(joyId); } catch (err) { /* yok */ }
        moveJoy(e);
      });
      joy.addEventListener('pointermove', (e) => { if (joyId !== e.pointerId) return; e.preventDefault(); moveJoy(e); });
      const joyEnd = (e) => { if (joyId !== null && e.pointerId === joyId) F.resetJoy(); };
      joy.addEventListener('pointerup', joyEnd);
      joy.addEventListener('pointercancel', joyEnd);
      joy.addEventListener('lostpointercapture', joyEnd);
    }
    const act = el.querySelector('#hudAction');
    if (act) act.addEventListener('pointerdown', (e) => { e.preventDefault(); doAction(); });
    const full = el.querySelector('#hudFull');
    if (full) full.addEventListener('click', () => {
      if (document.fullscreenElement) F.exitLandscape(); else enterLandscape();
    });
  };
})();
