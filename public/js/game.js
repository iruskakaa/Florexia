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
  const view = { players: [], pos: {}, guns: [], bodies: [], alive: [], meeting: null, state: null, timeLeft: 0, result: null, reason: '', results: null, walk: {}, moving: {} };
  let meetingChat = [];
  let meetingVote = null;
  const fmtSec = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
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
    closeMeetingUI();
    view.players = []; view.pos = {}; view.guns = []; view.bodies = []; view.alive = []; view.meeting = null; view.state = 'playing'; view.timeLeft = 0;
    view.result = null; view.reason = ''; view.results = null; view.walk = {}; view.moving = {};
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
    closeMeetingUI();
    view.players = []; view.pos = {}; view.guns = []; view.bodies = []; view.alive = []; view.meeting = null; view.results = null; view.result = null; view.walk = {}; view.moving = {};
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
    if (view.meeting) return;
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

  /* ---------- mobilya / dekor ---------- */
  function drawFurniture(fl) {
    fl.rooms.forEach(r => {
      const x = r.x, y = r.y, w = r.w, h = r.h, cx = x + w / 2, cy = y + h / 2;
      const box = (bx, by, bw, bh, color, rad) => { ctx.fillStyle = color; rr(ctx, bx, by, bw, bh, rad || 6); ctx.fill(); };
      switch (r.key) {
        case 'living':
          ctx.fillStyle = 'rgba(120,40,60,0.22)'; rr(ctx, x + 40, y + 40, w - 80, h - 80, 16); ctx.fill();
          box(x + 60, y + 70, w - 120, 70, '#7a3b4a', 12);
          box(x + 60, y + 70, w - 120, 24, '#9a4b5a', 12);
          box(cx - 45, cy - 20, 90, 50, '#8b5a3a', 8);
          box(x + 80, y + h - 90, w - 160, 40, '#4a3028', 8);
          box(x + 120, y + h - 150, w - 240, 70, '#2a1a14', 6);
          break;
        case 'kitchen':
          box(x + 30, y + 60, 60, h - 120, '#e8e0d0', 8);
          box(x + 30, y + 70, 55, 95, '#f2f2f2', 6);
          box(x + 35, y + 95, 8, 2, '#999', 1);
          box(x + 30, y + 180, 55, 60, '#333', 6);
          box(x + w - 90, y + 60, 60, h - 120, '#e8e0d0', 8);
          box(cx - 60, cy - 40, 120, 80, '#8b5a3a', 10);
          box(cx - 75, cy - 30, 20, 40, '#5a3a2a', 6);
          box(cx + 55, cy - 30, 20, 40, '#5a3a2a', 6);
          break;
        case 'bath':
          box(x + 60, y + 80, w - 120, 110, '#f0f6fb', 16);
          box(x + 70, y + 90, w - 140, 90, '#dceaf5', 12);
          box(x + 60, y + h - 120, 90, 60, '#f0f6fb', 10);
          box(x + w - 150, y + h - 130, 70, 80, '#f0f6fb', 10);
          break;
        case 'wc':
          box(x + w / 2 - 35, y + h / 2 - 40, 70, 80, '#f0f6fb', 10);
          box(x + 40, y + 40, 80, 40, '#f0f6fb', 8);
          break;
        case 'bed1': case 'bed2': case 'bed3': case 'bed4': case 'bed5':
          box(x + 60, y + 60, w - 120, 120, '#f2e6ea', 10);
          box(x + 70, y + 70, w - 140, 100, '#ffffff', 8);
          box(x + 80, y + 75, 60, 30, '#e8d8e0', 6);
          box(x + 60, y + h - 90, 50, 50, '#8b5a3a', 6);
          box(x + w - 110, y + 60, 80, h - 120, '#6b4a3a', 8);
          break;
        case 'master':
          box(x + 50, y + 70, w - 100, 150, '#f2e6ea', 12);
          box(x + 60, y + 80, w - 120, 130, '#ffffff', 10);
          box(x + 70, y + 85, 70, 35, '#e8d8e0', 6);
          box(x + w - 120, y + 70, 90, h - 140, '#6b4a3a', 8);
          box(x + 60, y + h - 90, 70, 60, '#8b5a3a', 6);
          break;
        case 'library':
          box(x + 20, y + 40, 40, h - 80, '#6b4a3a', 6);
          box(x + w - 60, y + 40, 40, h - 80, '#6b4a3a', 6);
          box(x + 80, y + 40, w - 160, 30, '#8b5a3a', 6);
          box(cx - 70, cy - 30, 140, 60, '#8b5a3a', 8);
          box(cx - 85, cy - 20, 20, 40, '#5a3a2a', 6);
          box(cx + 65, cy - 20, 20, 40, '#5a3a2a', 6);
          ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, cy - 60, 8, 0, 7); ctx.fill();
          break;
        case 'visitors':
          box(x + 60, y + h - 120, w - 120, 60, '#8b5a3a', 8);
          box(cx - 40, y + h - 170, 80, 50, '#2a2a33', 6);
          box(cx - 30, y + h - 160, 60, 30, '#4fc3f7', 4);
          box(cx - 90, y + h - 105, 30, 40, '#5a3a2a', 6);
          box(cx + 60, y + h - 105, 30, 40, '#5a3a2a', 6);
          box(x + 40, y + 40, w - 80, 90, '#f0f6fb', 8);
          ctx.fillStyle = '#999'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('ZİYARETÇİLER', cx, y + 85);
          break;
        case 'gifts':
          for (let i = 0; i < 3; i++) box(x + 50, y + 50 + i * 70, w - 100, 40, '#8b5a3a', 6);
          const gcols = ['#ff8fb8', '#ffd166', '#c79bff', '#ff9d6c'];
          for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
            ctx.fillStyle = gcols[(i + j) % gcols.length];
            rr(ctx, x + 70 + j * 95, y + 55 + i * 70, 26, 26, 4); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.6)'; rr(ctx, x + 78 + j * 95, y + 58 + i * 70, 10, 10, 2); ctx.fill();
          }
          box(cx - 50, cy + 40, 100, 50, '#8b5a3a', 8);
          break;
        case 'cinema':
          box(x + 60, y + 40, w - 120, 24, '#2a2a33', 6);
          box(x + 80, y + 44, w - 160, 16, '#4fc3f7', 4);
          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 5; col++) {
              box(x + 70 + col * 85, y + 110 + row * 60, 60, 40, '#5a2a3a', 6);
              box(x + 75 + col * 85, y + 115 + row * 60, 50, 25, '#7a3a4a', 4);
            }
          }
          break;
        case 'terrace':
          ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          rr(ctx, x + 10, y + 10, w - 20, h - 20, 8); ctx.stroke();
          ctx.setLineDash([]);
          box(cx - 40, cy - 30, 80, 60, '#8b5a3a', 8);
          box(cx - 60, cy - 20, 20, 40, '#5a3a2a', 6);
          box(cx + 40, cy - 20, 20, 40, '#5a3a2a', 6);
          ctx.fillStyle = '#43a047'; ctx.beginPath(); ctx.arc(x + 60, y + 50, 18, 0, 7); ctx.fill();
          ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(x + w - 60, y + h - 50, 16, 0, 7); ctx.fill();
          break;
        case 'bodrum': case 'bodrum2':
          box(x + 60, y + 60, 90, 70, '#8b7355', 6);
          box(x + 180, y + 80, 70, 60, '#7a6345', 6);
          box(x + 60, y + h - 140, 120, 80, '#6b5335', 6);
          box(x + w - 140, y + 60, 100, h - 120, '#5a4325', 6);
          for (let i = 0; i < 5; i++) { ctx.fillStyle = '#8b7355'; rr(ctx, x + w - 130, y + 70 + i * 60, 80, 8, 2); ctx.fill(); }
          ctx.fillStyle = '#999'; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 45, 0, 7); ctx.fill();
          ctx.fillStyle = '#666'; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 30, 0, 7); ctx.fill();
          break;
        case 'lounge':
          box(x + 60, y + 60, w - 120, 80, '#7a3b4a', 12);
          box(cx - 40, cy - 20, 80, 60, '#8b5a3a', 8);
          box(x + 80, y + h - 80, w - 160, 30, '#4a3028', 6);
          break;
        default:
          ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, x + 40, y + 40, w - 80, h - 80, 12); ctx.fill();
      }
    });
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
    // mobilya / dekor
    drawFurniture(fl);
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

  function drawPlayer(p, pos, nowTs) {
    const info = pInfo(p.id);
    const isMe = p.id === meId;
    const dead = !p.a;
    const eq = (info && info.equipped) || {};
    const girl = info ? info.gender !== 'e' : true;
    const role = (isMe && F.role && view.state === 'playing') ? F.role : (view.results && view.results[p.id] ? view.results[p.id].role : null);
    let weapon = null;
    if (isMe && !dead && F.role && view.state === 'playing') {
      if (F.role === 'sheriff' || F.role === 'rescuer') weapon = { type: 'gun', color: '#2b2b33' };
      else if (F.role === 'killer') weapon = { type: 'knife', color: '#2b2b33' };
    }
    if (isMe && role && role !== 'innocent' && !dead) {
      const pulse = 0.5 + 0.5 * Math.sin(nowTs / 250);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.strokeStyle = role === 'killer' ? 'rgba(255,60,90,' + (0.4 + pulse * 0.5) + ')' : 'rgba(80,220,255,' + (0.4 + pulse * 0.5) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 8, 23, 9, 0, 0, 7); ctx.stroke();
      ctx.restore();
    }
    F.drawChar(ctx, {
      x: pos.x, y: pos.y,
      body: F.colorHex(eq.color),
      head: skinColor(eq.skin),
      hat: eq.hat || 'hat_none',
      shoes: eq.shoes || 'shoe_none',
      dead,
      walk: view.walk[p.id] || 0,
      moving: !!view.moving[p.id],
      t: nowTs,
      weapon
    });
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const roleIc = dead ? 'ghost' : (role ? F.roleEmoji(role) : null);
    if (roleIc) drawIco(roleIc, 0, -103, 20);
    const label = Array.from(String(info ? info.name : '?')).slice(0, 22).join('') + (isMe ? ' (' + t('you') + ')' : '');
    ctx.font = 'bold 13px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = isMe ? 'rgba(255,214,90,0.95)' : 'rgba(18,12,30,0.82)';
    rr(ctx, -w / 2, -133, w, 21, 10); ctx.fill();
    ctx.fillStyle = isMe ? '#2a1a00' : '#ffffff';
    ctx.fillText(label, 0, -122);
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

    // ölü bedenler (rapor edilebilir)
    (view.bodies || []).forEach(b => {
      if (b.f !== floorIdx) return;
      ctx.save();
      ctx.translate(b.x, b.y);
      const pulse = 0.5 + 0.5 * Math.sin(ts / 250);
      ctx.fillStyle = 'rgba(255,60,90,' + (0.14 + 0.12 * pulse).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(0, 0, 27, 0, 7); ctx.fill();
      drawIco('skull', 0, 0, 34);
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
    const inMeeting = !!view.meeting;
    if (btn) {
      if (!canAct || !meP || !meP.a || view.state !== 'playing' || inMeeting) btn.classList.add('hidden');
      else {
        btn.classList.remove('hidden');
        btn.className = 'action-btn r-' + r + (localCd > 0 ? ' cd' : '');
        btn.innerHTML = localCd > 0 ? F.icon('hourglass') + ' ' + localCd.toFixed(1) : (r === 'killer' ? F.icon('knife') + ' ' + t('actionKill') : F.icon('gun') + ' ' + t('actionShoot'));
      }
    }
    // Rapor et: sadece masum/şerif (kurtarıcı dahil) yakındaki bedeni bildirebilir.
    const rpt = document.getElementById('hudReport');
    if (rpt) {
      let nearBody = null;
      const mpos = view.pos[meId];
      if (!inMeeting && meP && meP.a && view.state === 'playing' && r && r !== 'killer' && mpos) {
        let bd = 82;
        (view.bodies || []).forEach(b => {
          if (!b.reportable || b.f !== mpos.f) return;
          const d = Math.hypot(b.x - mpos.x, b.y - mpos.y);
          if (d < bd) { bd = d; nearBody = b; }
        });
      }
      if (nearBody) {
        rpt.classList.remove('hidden');
        rpt.dataset.body = nearBody.id;
        rpt.innerHTML = F.icon('flag') + ' ' + E(t('reportBody'));
      } else {
        rpt.classList.add('hidden');
        rpt.dataset.body = '';
      }
    }
    if (view.meeting) {
      const mt = document.getElementById('mtTimer');
      if (mt) {
        mt.textContent = fmtSec(view.meeting.timeLeft);
        mt.classList.toggle('low', (view.meeting.timeLeft || 0) <= 15);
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
      (meRes ? '<div class="result-reward ' + (meRes.won ? 'won' : 'lost') + '">' + E(meRes.won ? t('youWon', { xp: meRes.xp != null ? meRes.xp : 100 }) : t('youLost', { xp: meRes.xp != null ? meRes.xp : 20 })) + '</div>' : '') +
      '<div class="result-list">' + rows + '</div>' +
      '<div class="center muted small" id="resultCount"></div></div>';
    el.classList.remove('hidden');
    updateHud();
  }

  /* ---------- döngü ---------- */
  function frame(ts) {
    if (!running) return;
    if (document.hidden) { rafId = requestAnimationFrame(frame); return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (localCd > 0) localCd = Math.max(0, localCd - dt);
    const k = Math.min(1, dt * 12);
    view.players.forEach(p => {
      const cur = view.pos[p.id];
      if (!cur) return;
      if (cur.f !== p.f) { cur.f = p.f; cur.x = p.x; cur.y = p.y; return; }
      const d = Math.hypot(p.x - cur.x, p.y - cur.y);
      if (d > 90) { cur.x = p.x; cur.y = p.y; view.moving[p.id] = false; return; }
      view.moving[p.id] = d > 1.2;
      if (d > 1.2) view.walk[p.id] = (view.walk[p.id] || 0) + dt * 16;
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
      view.pos = {}; view.results = null; view.result = null; view.walk = {}; view.moving = {};
      const r = document.getElementById('hudResult');
      if (r) { r.classList.add('hidden'); r.innerHTML = ''; }
    }
    const prevMeeting = view.meeting;
    view.state = s.state;
    view.timeLeft = s.timeLeft;
    view.result = s.result || null;
    view.reason = s.reason || view.reason || '';
    view.players = s.players || [];
    view.guns = s.guns || [];
    view.bodies = s.bodies || [];
    view.alive = s.alive || [];
    view.meeting = s.meeting || null;
    if (view.meeting && !prevMeeting) openMeetingUI();
    else if (!view.meeting && prevMeeting) closeMeetingUI();
    else if (view.meeting) syncMeetingUI();
    const seen = new Set();
    view.players.forEach(p => {
      seen.add(p.id);
      const cur = view.pos[p.id];
      if (!cur || cur.f !== p.f || Math.hypot(p.x - cur.x, p.y - cur.y) > 80) view.pos[p.id] = { x: p.x, y: p.y, f: p.f };
    });
    Object.keys(view.pos).forEach(id => { if (!seen.has(id)) { delete view.pos[id]; delete view.walk[id]; delete view.moving[id]; } });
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
    else if (ev.type === 'report') addFeed(t('eventReport', { name: nm(ev.by) }));
  }

  /* ---------- toplantı arayüzü ---------- */
  function renderMeetingChat() {
    const list = document.getElementById('mtChatList');
    if (!list) return;
    const blocked = (F.me && Array.isArray(F.me.blocked)) ? F.me.blocked : [];
    list.innerHTML = meetingChat.filter(m => m && !blocked.includes(m.from)).map(m =>
      '<div class="mt-msg ' + (m.from === meId ? 'own' : '') + '"><b>' + E(m.name || '?') + '</b> ' + E(m.text || '') + '</div>'
    ).join('');
    list.scrollTop = list.scrollHeight;
  }
  function markMeetingVote() {
    const el = document.getElementById('meetingOverlay');
    if (!el) return;
    el.querySelectorAll('[data-mvote]').forEach(b => b.classList.toggle('sel', !!meetingVote && b.dataset.mvote === meetingVote));
  }
  function syncMeetingUI() {
    const el = document.getElementById('meetingOverlay');
    if (!el || !view.meeting) return;
    const mv = view.meeting.myVote || null;
    if (mv !== meetingVote) { meetingVote = mv; markMeetingVote(); }
    const mt = document.getElementById('mtTimer');
    if (mt) mt.textContent = fmtSec(view.meeting.timeLeft);
  }
  function closeMeetingUI() {
    const el = document.getElementById('meetingOverlay');
    if (el) el.remove();
    meetingChat = [];
    meetingVote = null;
  }
  function openMeetingUI() {
    const el0 = gameEl();
    if (!el0 || !view.meeting) return;
    let el = document.getElementById('meetingOverlay');
    if (el) el.remove();
    el = document.createElement('div');
    el.id = 'meetingOverlay';
    el0.appendChild(el);
    meetingVote = view.meeting.myVote || null;
    const room = F.currentRoom || { players: [] };
    const plist = room.players || [];
    const nameOfP = (id) => { const p = plist.find(x => x.id === id); return p ? p.name : '?'; };
    const reporterName = nameOfP(view.meeting.reporterId);
    const targetName = nameOfP(view.meeting.targetId);
    const aliveIds = Array.isArray(view.alive) ? view.alive : view.players.filter(p => p.a).map(p => p.id);
    const meP = view.players.find(p => p.id === meId);
    const canVote = !!(meP && meP.a);
    const rows = aliveIds.filter(id => id !== meId).map(id => {
      const info = plist.find(x => x.id === id) || { name: '?' };
      return '<button class="mt-vote" data-mvote="' + E(id) + '">' + F.avatar(info, 30) + '<span>' + E(info.name) + '</span></button>';
    }).join('');
    el.innerHTML = '<div class="mt-card">' +
      '<div class="mt-head"><div class="mt-title"><b>' + E(t('meetingTitle')) + '</b><span class="mt-sub">' + E(t('meetingStarted', { name: reporterName, target: targetName })) + '</span></div><span class="mt-timer" id="mtTimer">' + fmtSec(view.meeting.timeLeft) + '</span></div>' +
      (canVote
        ? '<div class="mt-votes"><div class="mt-votes-title">' + E(t('meetingVoteTitle')) + '</div><div class="mt-vote-grid">' + rows + '<button class="mt-vote mt-skip" data-mvote="skip">' + F.icon('cross') + '<span>' + E(t('meetingSkip')) + '</span></button></div></div>'
        : '<p class="mt-ghost">' + E(t('meetingGhostNoVote')) + '</p>') +
      '<div class="mt-chat"><div class="mt-chat-list" id="mtChatList"></div><div class="chat-input"><input id="mtChatInput" maxlength="200" placeholder="' + E(t('meetingChatPlaceholder')) + '"><button class="btn small primary" id="mtChatSend">' + E(t('send')) + '</button></div></div>' +
      '</div>';
    el.querySelectorAll('[data-mvote]').forEach(b => b.addEventListener('click', () => {
      if (!F.socket) return;
      F.socket.emit('meeting:vote', { targetId: b.dataset.mvote });
    }));
    const inp = el.querySelector('#mtChatInput');
    const send = () => {
      const tx = inp ? inp.value.trim() : '';
      if (!tx) return;
      if (inp) inp.value = '';
      if (F.socket) F.socket.emit('meeting:chat', { text: tx });
    };
    const sb = el.querySelector('#mtChatSend');
    if (sb) sb.addEventListener('click', send);
    if (inp) {
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
      inp.addEventListener('keyup', (e) => e.stopPropagation());
    }
    if (F.resetJoy) F.resetJoy();
    markMeetingVote();
    renderMeetingChat();
  }
  function onMeetingEnd(d) {
    closeMeetingUI();
    if (!d) return;
    if (d.tie) addFeed(t('meetingTie'));
    else if (d.noVotes) addFeed(t('meetingNone'));
    else if (d.ejected) {
      addFeed(d.ejected === meId ? t('meetingEjectedSelf') : t('meetingEjected', { name: d.ejectedName, role: F.roleLabel(d.role) }));
      if (d.gunTo) addFeed(t('meetingGunPassed', { name: d.gunToName }));
    }
  }
  function tryReport() {
    const rpt = document.getElementById('hudReport');
    if (!rpt || rpt.classList.contains('hidden') || !rpt.dataset.body) return;
    if (F._reportBusy) return;
    F._reportBusy = true;
    setTimeout(() => { F._reportBusy = false; }, 900);
    if (F.socket) F.socket.emit('game:report', { bodyId: rpt.dataset.body });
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
    if ((e.code === 'KeyE' || e.code === 'Space') && !e.repeat) { doAction(); e.preventDefault(); return; }
    if (e.code === 'KeyR' && !e.repeat) { tryReport(); e.preventDefault(); }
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
      s.on('meetingvoted', (d) => { meetingVote = d && d.targetId ? d.targetId : null; markMeetingVote(); });
      s.on('meetingchat', (m) => { if (!m) return; meetingChat.push(m); if (meetingChat.length > 80) meetingChat.shift(); renderMeetingChat(); });
      s.on('meetinglog', (d) => { meetingChat = (d && Array.isArray(d.chat)) ? d.chat.slice() : []; renderMeetingChat(); });
      s.on('meetingend', onMeetingEnd);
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
    document.addEventListener('visibilitychange', () => {
      if (!F.gameVisible()) return;
      if (document.hidden) {
        if (F.resetJoy) F.resetJoy();
        else { keys = { up: false, down: false, left: false, right: false }; sendInput(false); }
        lastTs = 0;
      } else {
        lastTs = 0;
      }
    });
    const el = gameEl();
    if (!el) return;
    const joy = el.querySelector('#joystick');
    const knob = el.querySelector('#joyKnob');
    if (joy) {
      let joyId = null;
      const DEAD = 0.12;
      F.resetJoy = () => {
        joyId = null;
        if (knob) knob.style.transform = 'translate(0px, 0px)';
        if (keys.up || keys.down || keys.left || keys.right) {
          keys.up = false; keys.down = false; keys.left = false; keys.right = false;
          sendInput(false);
        }
      };
      const getCenter = () => { const r = joy.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; };
      const maxR = () => joy.getBoundingClientRect().width * 0.34;
      const applyJoy = (cx, cy) => {
        const c = getCenter();
        let dx = cx - c.x, dy = cy - c.y;
        const dist = Math.hypot(dx, dy);
        const max = maxR();
        const k = dist ? Math.min(1, dist / max) : 0;
        const nx = dist ? dx / dist : 0, ny = dist ? dy / dist : 0;
        const px = nx * k * max, py = ny * k * max;
        if (knob) knob.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
        const vx = nx * k, vy = ny * k;
        const up = vy < -DEAD, down = vy > DEAD, left = vx < -DEAD, right = vx > DEAD;
        if (up !== keys.up || down !== keys.down || left !== keys.left || right !== keys.right) {
          keys.up = up; keys.down = down; keys.left = left; keys.right = right;
          sendInput(false);
        }
      };
      const startJoy = (e) => {
        e.preventDefault();
        e.stopPropagation();
        joyId = (e.pointerId != null) ? e.pointerId : (e.changedTouches && e.changedTouches.length ? e.changedTouches[0].identifier : 0);
        try { joy.setPointerCapture(joyId); } catch (err) { /* yok */ }
        const cx = (e.touches && e.touches.length) ? e.touches[0].clientX : e.clientX;
        const cy = (e.touches && e.touches.length) ? e.touches[0].clientY : e.clientY;
        applyJoy(cx, cy);
      };
      const moveJoy = (e) => {
        if (joyId === null) return;
        if (e.pointerId != null && e.pointerId !== joyId) return;
        e.preventDefault();
        const cx = (e.touches && e.touches.length) ? e.touches[0].clientX : e.clientX;
        const cy = (e.touches && e.touches.length) ? e.touches[0].clientY : e.clientY;
        applyJoy(cx, cy);
      };
      const endJoy = (e) => {
        if (joyId === null) return;
        if (e && e.pointerId != null && e.pointerId !== joyId) return;
        F.resetJoy();
      };
      joy.addEventListener('pointerdown', startJoy, { passive: false });
      joy.addEventListener('pointermove', moveJoy, { passive: false });
      joy.addEventListener('pointerup', endJoy);
      joy.addEventListener('pointercancel', endJoy);
      joy.addEventListener('lostpointercapture', endJoy);
      joy.addEventListener('touchstart', startJoy, { passive: false });
      joy.addEventListener('touchmove', moveJoy, { passive: false });
      joy.addEventListener('touchend', endJoy, { passive: false });
      joy.addEventListener('touchcancel', endJoy, { passive: false });
      window.addEventListener('pointerup', (e) => { if (joyId !== null && (e.pointerId == null || e.pointerId === joyId)) F.resetJoy(); });
      window.addEventListener('touchend', () => { if (joyId !== null) F.resetJoy(); });
    }
    const act = el.querySelector('#hudAction');
    if (act) act.addEventListener('pointerdown', (e) => { e.preventDefault(); doAction(); });
    const rptBtn = el.querySelector('#hudReport');
    if (rptBtn) rptBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); tryReport(); });
    const full = el.querySelector('#hudFull');
    if (full) full.addEventListener('click', () => {
      if (document.fullscreenElement) F.exitLandscape(); else enterLandscape();
    });
  };
})();
