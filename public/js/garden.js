/* Florexia - oda bahçesi: joystick ile gezinme (sunucu kontrollü), akşam ışıklı sahne */
(function () {
  const F = window.F, MAPS = window.FLOREX_MAPS, G = MAPS.garden;
  const SHOE = { shoes_basic: '#3b3b44', shoes_sneakers: '#f4f4f4', shoes_boots: '#6b3e1d', shoes_heels: '#d81b60', shoes_neon: '#00e5ff' };
  let canvas, ctx, dpr = 1, raf = 0, running = false, lastTs = 0;
  let room = null, meId = null;
  let gJoy = null, gKnob = null, gJoyId = null;
  let keys = { up: false, down: false, left: false, right: false };
  let pos = {}, walk = {}, moving = {};
  let bg = null;
  let hiddenFlag = false, snapPending = false;
  let bgPat = null;
  const TEX = { grass: new Image(), stone: new Image() };
  TEX.grass.src = '/img/garden/grass.jpg?v=1';
  TEX.stone.src = '/img/garden/stone.jpg?v=1';
  let bubbles = {};
  let lastChatTs = 0;
  const ICO = {};
  function icoImg(name) { if (!ICO[name]) { const im = new Image(); im.src = '/img/icons/' + name + '.svg?v=1'; ICO[name] = im; } return ICO[name]; }
  function drawIco(name, x, y, size) { const im = icoImg(name); if (im.complete && im.naturalWidth) ctx.drawImage(im, x - size / 2, y - size / 2, size, size); }

  /* deterministik rastgele */
  function rng(seed) {
    let s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function resize() {
    if (!canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  }

  function sendInput() {
    if (!F.socket) return;
    F.socket.emit('lobby:input', { up: keys.up, down: keys.down, left: keys.left, right: keys.right });
  }
  function resetKeys() {
    if (gKnob) gKnob.style.transform = 'translate(0px, 0px)';
    gJoyId = null;
    if (!(keys.up || keys.down || keys.left || keys.right)) return;
    keys = { up: false, down: false, left: false, right: false };
    sendInput();
  }

  function hitsWall(x, y, r) {
    if (x < G.edge + r || x > G.W - G.edge - r || y < G.edge + r || y > G.H - G.edge - r) return true;
    for (let i = 0; i < G.walls.length; i++) {
      const w = G.walls[i];
      const cx = Math.max(w[0], Math.min(x, w[0] + w[2]));
      const cy = Math.max(w[1], Math.min(y, w[1] + w[3]));
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
    for (let i = 0; i < G.circles.length; i++) {
      const c = G.circles[i];
      const dx = x - c.x, dy = y - c.y, rr2 = c.r + r;
      if (dx * dx + dy * dy < rr2 * rr2) return true;
    }
    return false;
  }

  function skinColor(id) {
    const s = ((F.catalog && F.catalog.skins) || []).find(x => x.id === id);
    return s ? s.color : '#ffe0bd';
  }

  /* ---------- çizim yardımcıları ---------- */
  function rrect(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y); c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad); c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad); c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }
  function shadowEllipse(c, x, y, rx, ry, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, 1);
    c.save();
    c.translate(x, y); c.scale(rx, ry);
    const sg = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    sg.addColorStop(0, 'rgba(4,6,8,' + a + ')');
    sg.addColorStop(0.65, 'rgba(4,6,8,' + (a * 0.55) + ')');
    sg.addColorStop(1, 'rgba(4,6,8,0)');
    c.fillStyle = sg;
    c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill();
    c.restore();
    return g;
  }

  /* ============================================================
     STATİK SAHNE (bir kez çizilir, dünya boyutunda tuvale)
     ============================================================ */
  function grass(b) {
    b.fillStyle = (bgPat && bgPat.grass) || '#264430';
    b.fillRect(0, 0, G.W, G.H);
    const r = rng(77123);
    // geniş renk yamaları (dokunun üstünde hafif ışık/gölge çeşitliliği)
    for (let i = 0; i < 46; i++) {
      const x = r() * G.W, y = r() * G.H, rad = 140 + r() * 320;
      const g = b.createRadialGradient(x, y, 0, x, y, rad);
      const warm = r() > 0.45;
      g.addColorStop(0, warm ? 'rgba(110,132,60,0.20)' : 'rgba(12,40,26,0.24)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = g; b.beginPath(); b.arc(x, y, rad, 0, 7); b.fill();
    }
    // çim biçme izleri (çok hafif)
    for (let y = 0; y < G.H; y += 150) {
      b.fillStyle = (y / 150) % 2 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.035)';
      b.fillRect(0, y, G.W, 75);
    }
    // toprak/doku noktaları
    for (let i = 0; i < 3200; i++) {
      const x = r() * G.W, y = r() * G.H, s = 1.5 + r() * 3.5, k = r();
      if (k < 0.45) b.fillStyle = 'rgba(10,24,15,' + (0.10 + r() * 0.16) + ')';
      else if (k < 0.9) b.fillStyle = 'rgba(86,124,78,' + (0.06 + r() * 0.12) + ')';
      else b.fillStyle = 'rgba(150,140,86,' + (0.05 + r() * 0.08) + ')';
      b.fillRect(x, y, s, s * (0.5 + r()));
    }
    // çim tutamları
    b.lineCap = 'round';
    for (let i = 0; i < 200; i++) {
      const x = r() * G.W, y = r() * G.H;
      b.strokeStyle = r() > 0.5 ? 'rgba(96,138,88,0.35)' : 'rgba(14,32,20,0.45)';
      b.lineWidth = 1.3;
      for (let k = -1; k <= 1; k++) {
        b.beginPath(); b.moveTo(x + k * 2.4, y); b.lineTo(x + k * 3.4 + (r() - 0.5) * 2, y - 5 - r() * 4); b.stroke();
      }
    }
  }

  function fence(b) {
    const e = G.edge - 8, len = 1900;
    // gölge
    b.strokeStyle = 'rgba(0,0,0,0.35)'; b.lineWidth = 16;
    b.strokeRect(e + 6, e + 8, G.W - e * 2, G.H - e * 2);
    // ahşap çit: iki ray + direkler
    const rail = (x1, y1, x2, y2) => {
      b.lineCap = 'butt';
      b.strokeStyle = '#2e1d10'; b.lineWidth = 16;
      b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
      b.strokeStyle = '#5c3d24'; b.lineWidth = 10;
      b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
      b.strokeStyle = 'rgba(255,220,170,0.22)'; b.lineWidth = 2.5;
      b.beginPath(); b.moveTo(x1 + 1, y1 - 3); b.lineTo(x2, y2 - 3); b.stroke();
      b.strokeStyle = 'rgba(0,0,0,0.28)'; b.lineWidth = 1.5;
      for (let t = 0; t < 1; t += 0.018) {
        const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
        b.beginPath(); b.moveTo(px, py - 5); b.lineTo(px, py + 5); b.stroke();
      }
    };
    rail(e, e, G.W - e, e);
    rail(e, G.H - e, G.W - e, G.H - e);
    rail(e, e, e, G.H - e);
    rail(G.W - e, e, G.W - e, G.H - e);
    // direkler
    const post = (x, y) => {
      shadowEllipse(b, x + 5, y + 9, 20, 10, 0.5);
      const g = b.createRadialGradient(x - 5, y - 6, 1, x, y, 17);
      g.addColorStop(0, '#8a6038'); g.addColorStop(0.55, '#5e3f24'); g.addColorStop(1, '#2f1e11');
      b.fillStyle = g; b.beginPath(); b.arc(x, y, 15, 0, 7); b.fill();
      b.fillStyle = 'rgba(255,225,180,0.25)'; b.beginPath(); b.ellipse(x - 5, y - 6, 7, 4, -0.5, 0, 7); b.fill();
      b.fillStyle = 'rgba(0,0,0,0.25)'; b.beginPath(); b.arc(x, y, 15, 0.2, 1.1); b.lineTo(x, y); b.fill();
    };
    for (let x = e; x <= G.W - e + 1; x += 108) { post(x, e); post(x, G.H - e); }
    for (let y = e + 108; y < G.H - e; y += 108) { post(e, y); post(G.W - e, y); }
    // kapı (alt orta)
    const gx = G.W / 2;
    b.fillStyle = 'rgba(0,0,0,0.4)'; rrect(b, gx - 104, G.H - e - 22, 208, 44, 8); b.fill();
    let wg = b.createLinearGradient(gx - 100, 0, gx + 100, 0);
    wg.addColorStop(0, '#3f2816'); wg.addColorStop(0.5, '#6b4526'); wg.addColorStop(1, '#3f2816');
    b.fillStyle = wg; rrect(b, gx - 100, G.H - e - 18, 200, 36, 6); b.fill();
    b.strokeStyle = 'rgba(0,0,0,0.4)'; b.lineWidth = 2;
    for (let i = -3; i <= 3; i++) { b.beginPath(); b.moveTo(gx + i * 26, G.H - e - 16); b.lineTo(gx + i * 26, G.H - e + 16); b.stroke(); }
    // pirinç tokmaklar
    [-78, 78].forEach(dx => {
      const hg = b.createRadialGradient(gx + dx - 3, G.H - e - 6, 1, gx + dx, G.H - e, 9);
      hg.addColorStop(0, '#ffe6a8'); hg.addColorStop(1, '#8a6524');
      b.fillStyle = hg; b.beginPath(); b.arc(gx + dx, G.H - e, 8, 0, 7); b.fill();
    });
  }

  /* taş döşeli yol */
  function stonePath(b, x1, y1, x2, y2, w) {
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len, px = -uy, py = ux;
    b.save(); b.lineCap = 'round';
    b.strokeStyle = 'rgba(6,10,8,0.55)'; b.lineWidth = w + 16;
    b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    b.strokeStyle = '#565047'; b.lineWidth = w;
    b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    b.strokeStyle = (bgPat && bgPat.stone) || '#928b7c'; b.lineWidth = w - 8;
    b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    // yol kenarlarında ince gölge
    b.strokeStyle = 'rgba(8,10,8,0.35)'; b.lineWidth = 4;
    b.beginPath(); b.moveTo(x1 + px * (w / 2 - 6), y1 + py * (w / 2 - 6)); b.lineTo(x2 + px * (w / 2 - 6), y2 + py * (w / 2 - 6)); b.stroke();
    b.beginPath(); b.moveTo(x1 - px * (w / 2 - 6), y1 - py * (w / 2 - 6)); b.lineTo(x2 - px * (w / 2 - 6), y2 - py * (w / 2 - 6)); b.stroke();
    // kenar ışığı (sol üst)
    b.strokeStyle = 'rgba(255,240,214,0.16)'; b.lineWidth = 3;
    b.beginPath(); b.moveTo(x1 - px * (w / 2 - 6), y1 - py * (w / 2 - 6)); b.lineTo(x2 - px * (w / 2 - 6), y2 - py * (w / 2 - 6)); b.stroke();
    // derz çizgileri
    const r = rng(Math.round(x1 * 3 + y1 * 7 + x2 * 5 + y2 * 11));
    b.strokeStyle = 'rgba(26,22,18,0.55)'; b.lineWidth = 2;
    let d = 14;
    while (!bgPat && d < len - 6) {
      const bx = x1 + ux * d, by = y1 + uy * d, skew = (r() - 0.5) * 22;
      b.beginPath();
      b.moveTo(bx - px * w / 2 + ux * skew, by - py * w / 2 + uy * skew);
      b.lineTo(bx + px * w / 2 + ux * skew, by + py * w / 2 + uy * skew);
      b.stroke();
      d += 30 + r() * 22;
    }
    // taş lekesi
    for (let i = 0; i < len / 26; i++) {
      const t = r(), off = (r() - 0.5) * (w - 26);
      const lx = x1 + ux * len * t + px * off, ly = y1 + uy * len * t + py * off;
      b.fillStyle = r() > 0.5 ? 'rgba(255,246,228,0.06)' : 'rgba(0,0,0,0.10)';
      b.beginPath(); b.ellipse(lx, ly, 8 + r() * 10, 5 + r() * 6, r() * 3, 0, 7); b.fill();
    }
    b.restore();
  }

  function paths(b) {
    stonePath(b, G.fountain.x, G.fountain.y, 760, 1210, 88);
    stonePath(b, G.fountain.x, G.fountain.y, 2040, 540, 88);
    stonePath(b, G.fountain.x, G.fountain.y, G.fountain.x, 60, 88);
    stonePath(b, G.fountain.x, G.fountain.y, G.fountain.x, G.H - 30, 100);
  }

  function plazaOld(b) {
    const f = G.fountain, R = 310;
    // dış gölge ve bordür
    b.fillStyle = 'rgba(4,8,6,0.45)'; b.beginPath(); b.arc(f.x + 6, f.y + 10, R + 14, 0, 7); b.fill();
    const base = b.createRadialGradient(f.x - 90, f.y - 110, 30, f.x, f.y, R + 12);
    base.addColorStop(0, '#a39b89'); base.addColorStop(0.6, '#7e7769'); base.addColorStop(1, '#555046');
    b.fillStyle = base; b.beginPath(); b.arc(f.x, f.y, R + 12, 0, 7); b.fill();
    // arnavut kaldırımı halkaları
    const r = rng(9051);
    const rings = [112, 142, 174, 208, 244, 282];
    for (let ri = 0; ri < rings.length; ri++) {
      const r0 = rings[ri];
      const r1 = ri + 1 < rings.length ? rings[ri + 1] : 300;
      const n = Math.round(((r0 + r1) / 2) * 2 * Math.PI / 40);
      const off = r() * 0.3;
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2 + off, a1 = ((k + 1) / n) * Math.PI * 2 + off;
        const tone = 134 + Math.floor(r() * 42);
        b.fillStyle = 'rgb(' + tone + ',' + (tone - 6) + ',' + (tone - 20) + ')';
        b.beginPath();
        b.arc(f.x, f.y, r1 - 1.5, a0, a1);
        b.arc(f.x, f.y, r0 + 1.5, a1, a0, true);
        b.closePath(); b.fill();
        // üst-sol ışık kenarı
        b.strokeStyle = 'rgba(255,244,224,0.10)'; b.lineWidth = 1.5;
        b.beginPath(); b.arc(f.x, f.y, r1 - 3, a0 + 0.02, a1 - 0.02); b.stroke();
      }
      b.strokeStyle = 'rgba(20,16,12,0.32)'; b.lineWidth = 2;
      b.beginPath(); b.arc(f.x, f.y, r0, 0, 7); b.stroke();
    }
    // iç disk (fıskiyenin dibi)
    const cg = b.createRadialGradient(f.x - 30, f.y - 40, 10, f.x, f.y, 112);
    cg.addColorStop(0, '#bcb4a0'); cg.addColorStop(1, '#7a7264');
    b.fillStyle = cg; b.beginPath(); b.arc(f.x, f.y, 112, 0, 7); b.fill();
    b.strokeStyle = 'rgba(20,16,12,0.45)'; b.lineWidth = 2;
    for (let i = 0; i < 20; i++) {
      const a = i * Math.PI / 10;
      b.beginPath(); b.moveTo(f.x + Math.cos(a) * 98, f.y + Math.sin(a) * 98); b.lineTo(f.x + Math.cos(a) * 111, f.y + Math.sin(a) * 111); b.stroke();
    }
    // dış halka bitişi
    b.strokeStyle = '#3a352d'; b.lineWidth = 7; b.beginPath(); b.arc(f.x, f.y, R + 9, 0, 7); b.stroke();
    b.strokeStyle = 'rgba(255,240,215,0.16)'; b.lineWidth = 2; b.beginPath(); b.arc(f.x, f.y, R + 4, Math.PI * 0.95, Math.PI * 1.75); b.stroke();
  }

  function pondShape(b, p, mul) {
    const n = 18, r = rng(4421);
    const pts = [];
    for (let i = 0; i < n; i++) pts.push(1 + (r() - 0.5) * 0.11);
    b.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i % n) / n * Math.PI * 2, rr2 = p.r * mul * pts[i % n];
      const x = p.x + Math.cos(a) * rr2, y = p.y + Math.sin(a) * rr2;
      if (i === 0) b.moveTo(x, y); else b.lineTo(x, y);
    }
    b.closePath();
  }

  const POND_R = rng(4421), POND_MUL = (function () { const r = rng(4421), a = []; for (let i = 0; i < 18; i++) a.push(1 + (r() - 0.5) * 0.11); return a; })();
  function pondBlob(b, p, mul, grow) {
    const n = 18;
    b.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i % n, a = k / n * Math.PI * 2, rr2 = p.r * mul * POND_MUL[k] + (grow || 0);
      const x = p.x + Math.cos(a) * rr2, y = p.y + Math.sin(a) * rr2;
      if (i === 0) b.moveTo(x, y); else b.lineTo(x, y);
    }
    b.closePath();
  }

  function pondStatic(b) {
    const p = G.pond, r = rng(1188);
    // gölge + kumlu kıyı
    b.fillStyle = 'rgba(4,8,6,0.4)';
    b.save(); b.translate(p.x + 8, p.y + 12); pondBlob(b, { x: 0, y: 0, r: p.r }, 1.14, 0); b.fill(); b.restore();
    pondBlob(b, p, 1, 34); b.fillStyle = '#5b5442'; b.fill();
    pondBlob(b, p, 1, 24); b.fillStyle = '#7d7359'; b.fill();
    pondBlob(b, p, 1, 12); b.fillStyle = '#6a6149'; b.fill();
    // su
    const wg = b.createRadialGradient(p.x - 60, p.y - 70, 20, p.x, p.y, p.r + 12);
    wg.addColorStop(0, '#3f7580'); wg.addColorStop(0.5, '#1e4753'); wg.addColorStop(1, '#0d2a35');
    pondBlob(b, p, 1, 0); b.fillStyle = wg; b.fill();
    // kıyı taşları
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2, k = Math.floor((a / (Math.PI * 2)) * 18) % 18;
      const rad = p.r * 1.02 * POND_MUL[k] + 16 + r() * 10;
      const x = p.x + Math.cos(a) * rad, y = p.y + Math.sin(a) * rad;
      const sr = 9 + r() * 13;
      shadowEllipse(b, x + 4, y + 6, sr * 1.3, sr * 0.8, 0.5);
      const sg = b.createRadialGradient(x - sr * 0.35, y - sr * 0.4, 1, x, y, sr * 1.1);
      sg.addColorStop(0, '#b3ab9a'); sg.addColorStop(0.6, '#7c766a'); sg.addColorStop(1, '#45413a');
      b.fillStyle = sg; b.beginPath(); b.ellipse(x, y, sr, sr * 0.78, r() * 2, 0, 7); b.fill();
    }
    // nilüfer yaprakları
    const pads = [[-74, -44, 24], [56, -86, 18], [92, 38, 26], [-34, 76, 20], [-108, 32, 16], [16, 112, 22], [130, -30, 15]];
    pads.forEach(([dx, dy, pr], i) => {
      const x = p.x + dx, y = p.y + dy;
      b.fillStyle = 'rgba(0,0,0,0.35)'; b.beginPath(); b.arc(x + 3, y + 5, pr, 0, 7); b.fill();
      const lg = b.createRadialGradient(x - pr * 0.3, y - pr * 0.35, 1, x, y, pr);
      lg.addColorStop(0, '#5f9c58'); lg.addColorStop(0.6, '#3d7a48'); lg.addColorStop(1, '#234b30');
      b.fillStyle = lg;
      b.beginPath(); b.arc(x, y, pr, 0.3, Math.PI * 2 - 0.15); b.lineTo(x, y); b.closePath(); b.fill();
      b.strokeStyle = 'rgba(180,225,170,0.30)'; b.lineWidth = 1.4;
      b.beginPath(); b.arc(x, y, pr - 3, 0.5, Math.PI * 1.4); b.stroke();
      if (i === 0 || i === 3) {
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          b.fillStyle = k % 2 ? '#f3c9dc' : '#fbe3ee';
          b.beginPath(); b.ellipse(x + Math.cos(a) * 6.5, y + Math.sin(a) * 6.5, 5.5, 2.8, a, 0, 7); b.fill();
        }
        b.fillStyle = '#f7d774'; b.beginPath(); b.arc(x, y, 3.4, 0, 7); b.fill();
      }
    });
    // sazlıklar
    b.lineCap = 'round';
    [[150, 106], [168, 118], [138, 128], [-164, -96], [-146, -112], [158, -116], [-120, 152], [70, -150]].forEach(([dx, dy]) => {
      const sx = p.x + dx, sy = p.y + dy;
      for (let k = 0; k < 5; k++) {
        const ox = (k - 2) * 5, h = 26 + r() * 22, bend = (r() - 0.5) * 14;
        b.strokeStyle = k % 2 ? '#3f6a3c' : '#2c512f'; b.lineWidth = 2.6;
        b.beginPath(); b.moveTo(sx + ox, sy + 6); b.quadraticCurveTo(sx + ox + bend * 0.3, sy - h * 0.5, sx + ox + bend, sy - h); b.stroke();
        if (k === 1 || k === 3) {
          b.fillStyle = '#6a4a2a';
          b.beginPath(); b.ellipse(sx + ox + bend, sy - h - 5, 3.6, 9, bend * 0.01, 0, 7); b.fill();
        }
      }
    });
  }

  function gazeboStatic(b) {
    const z = G.gazebo, cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    // zemin gölgesi
    b.fillStyle = 'rgba(3,6,5,0.55)'; rrect(b, z.x - 4, z.y + 8, z.w + 26, z.h + 30, 30); b.fill();
    // ahşap güverte
    const deck = b.createLinearGradient(z.x, z.y, z.x + z.w, z.y + z.h);
    deck.addColorStop(0, '#7a5433'); deck.addColorStop(0.5, '#61401f'); deck.addColorStop(1, '#3f2a17');
    b.fillStyle = deck; rrect(b, z.x, z.y, z.w, z.h, 24); b.fill();
    b.save(); rrect(b, z.x, z.y, z.w, z.h, 24); b.clip();
    // kalaslar
    const r = rng(606);
    for (let y = z.y + 26; y < z.y + z.h; y += 26) {
      b.strokeStyle = 'rgba(16,9,4,0.55)'; b.lineWidth = 2.2;
      b.beginPath(); b.moveTo(z.x, y); b.lineTo(z.x + z.w, y); b.stroke();
      b.strokeStyle = 'rgba(255,214,160,0.09)'; b.lineWidth = 1.6;
      b.beginPath(); b.moveTo(z.x, y + 3); b.lineTo(z.x + z.w, y + 3); b.stroke();
      for (let x = z.x + 30 + r() * 60; x < z.x + z.w; x += 70 + r() * 90) {
        b.beginPath(); b.moveTo(x, y - 24); b.lineTo(x + (r() - 0.5) * 6, y); b.strokeStyle = 'rgba(16,9,4,0.4)'; b.stroke();
      }
    }
    // çatı gölgesi güverteye düşer
    const rs = b.createRadialGradient(cx - 30, cy - 40, 40, cx - 20, cy - 30, 250);
    rs.addColorStop(0, 'rgba(6,4,8,0.62)'); rs.addColorStop(0.75, 'rgba(6,4,8,0.42)'); rs.addColorStop(1, 'rgba(6,4,8,0.10)');
    b.fillStyle = rs; b.fillRect(z.x, z.y, z.w, z.h);
    b.restore();
    // korkuluk / direkler
    const posts = [[z.x + 22, z.y + 22], [z.x + z.w - 22, z.y + 22], [z.x + 22, z.y + z.h - 22], [z.x + z.w - 22, z.y + z.h - 22], [cx, z.y + 26], [cx, z.y + z.h - 26]];
    posts.forEach(([px, py]) => {
      shadowEllipse(b, px + 6, py + 8, 16, 9, 0.6);
      const pg = b.createRadialGradient(px - 4, py - 4, 1, px, py, 13);
      pg.addColorStop(0, '#9c7046'); pg.addColorStop(0.6, '#5c3a20'); pg.addColorStop(1, '#2a190d');
      b.fillStyle = pg; b.beginPath(); b.arc(px, py, 12, 0, 7); b.fill();
      b.fillStyle = 'rgba(255,220,170,0.3)'; b.beginPath(); b.ellipse(px - 4, py - 4, 5, 3, -0.5, 0, 7); b.fill();
    });
    // çatı (hafif yukarı-sola kaymış, yükseklik hissi)
    const rx = cx - 18, ry = cy - 26, RR = 196;
    b.fillStyle = 'rgba(0,0,0,0.4)'; b.beginPath(); b.arc(rx + 8, ry + 12, RR + 6, 0, 7); b.fill();
    const roof = b.createRadialGradient(rx - 55, ry - 60, 20, rx, ry, RR);
    roof.addColorStop(0, '#8e3a4d'); roof.addColorStop(0.45, '#6d2237'); roof.addColorStop(0.85, '#471426'); roof.addColorStop(1, '#2a0a16');
    b.fillStyle = roof; b.beginPath(); b.arc(rx, ry, RR, 0, 7); b.fill();
    // kiremit sıraları
    for (let rad = RR - 14; rad > 30; rad -= 24) {
      b.strokeStyle = 'rgba(16,4,10,0.45)'; b.lineWidth = 2.4;
      b.beginPath(); b.arc(rx, ry, rad, 0, 7); b.stroke();
      b.strokeStyle = 'rgba(255,190,200,0.10)'; b.lineWidth = 1.6;
      b.beginPath(); b.arc(rx, ry, rad - 4, Math.PI * 0.85, Math.PI * 1.9); b.stroke();
    }
    b.strokeStyle = 'rgba(10,2,6,0.45)'; b.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9;
      b.beginPath(); b.moveTo(rx + Math.cos(a) * 26, ry + Math.sin(a) * 26); b.lineTo(rx + Math.cos(a) * (RR - 4), ry + Math.sin(a) * (RR - 4)); b.stroke();
    }
    // saçak
    b.strokeStyle = '#240913'; b.lineWidth = 9; b.beginPath(); b.arc(rx, ry, RR, 0, 7); b.stroke();
    b.strokeStyle = 'rgba(230,180,90,0.55)'; b.lineWidth = 2.5; b.beginPath(); b.arc(rx, ry, RR - 6, Math.PI * 1.02, Math.PI * 1.86); b.stroke();
    // tepe süsü
    const fg = b.createRadialGradient(rx - 5, ry - 6, 1, rx, ry, 22);
    fg.addColorStop(0, '#ffe7a8'); fg.addColorStop(0.6, '#c99337'); fg.addColorStop(1, '#6b4715');
    b.fillStyle = fg; b.beginPath(); b.arc(rx, ry, 20, 0, 7); b.fill();
    b.fillStyle = 'rgba(0,0,0,0.3)'; b.beginPath(); b.arc(rx, ry, 20, 0.2, 1.2); b.lineTo(rx, ry); b.fill();
  }

  function hedgesStatic(b) {
    G.hedges.forEach((h, hi) => {
      const r = rng(300 + hi * 17);
      b.fillStyle = 'rgba(2,6,4,0.5)'; rrect(b, h.x + 10, h.y + 14, h.w, h.h, h.r); b.fill();
      const g = b.createLinearGradient(h.x, h.y, h.x + h.w * 0.4, h.y + h.h);
      g.addColorStop(0, '#30563a'); g.addColorStop(0.45, '#1f3d28'); g.addColorStop(1, '#112417');
      b.fillStyle = g; rrect(b, h.x, h.y, h.w, h.h, h.r); b.fill();
      b.save(); rrect(b, h.x, h.y, h.w, h.h, h.r); b.clip();
      // yaprak kümeleri
      const n = Math.round(h.w * h.h / 160);
      for (let i = 0; i < n; i++) {
        const x = h.x + r() * h.w, y = h.y + r() * h.h;
        const lr = 5 + r() * 9;
        const lit = (1 - (x - h.x) / h.w) * 0.5 + (1 - (y - h.y) / h.h) * 0.5;
        const k = r();
        b.fillStyle = k < 0.45 ? 'rgba(58,100,64,0.55)' : (k < 0.8 ? 'rgba(26,54,36,0.6)' : 'rgba(96,138,86,0.38)');
        b.beginPath(); b.arc(x - lit * 4, y - lit * 4, lr, 0, 7); b.fill();
        b.fillStyle = 'rgba(170,205,140,0.16)';
        b.beginPath(); b.arc(x - lr * 0.35, y - lr * 0.4, lr * 0.45, 0, 7); b.fill();
      }
      // alt gölge
      const sh = b.createLinearGradient(0, h.y + h.h * 0.55, 0, h.y + h.h);
      sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.5)');
      b.fillStyle = sh; b.fillRect(h.x, h.y, h.w, h.h);
      b.restore();
    });
  }

  function treesStatic(b) {
    G.trees.forEach((t, ti) => {
      const s = t.s || 1, r = rng(900 + ti * 31);
      // gölge (ışık sol üstten → sağ alta)
      shadowEllipse(b, t.x + 26 * s, t.y + 30 * s, 86 * s, 44 * s, 0.62);
      // gövde
      const tg = b.createRadialGradient(t.x - 7 * s, t.y - 8 * s, 2, t.x, t.y, 24 * s);
      tg.addColorStop(0, '#7a5636'); tg.addColorStop(0.5, '#4d321e'); tg.addColorStop(1, '#231309');
      b.fillStyle = tg; b.beginPath(); b.arc(t.x, t.y, 21 * s, 0, 7); b.fill();
      b.strokeStyle = 'rgba(12,6,2,0.45)'; b.lineWidth = 2 * s;
      for (let i = 0; i < 7; i++) {
        const a = r() * Math.PI * 2;
        b.beginPath(); b.moveTo(t.x + Math.cos(a) * 6 * s, t.y + Math.sin(a) * 6 * s);
        b.lineTo(t.x + Math.cos(a) * 19 * s, t.y + Math.sin(a) * 19 * s); b.stroke();
      }
      // yaprak tacı: koyu taban + kümeler
      const cy = t.y - 30 * s;
      const blobs = [[0, 0, 52], [-30, 10, 34], [30, 12, 34], [-14, -28, 36], [16, -24, 36], [-38, -10, 26], [40, -8, 26]];
      blobs.forEach(([dx, dy, br]) => {
        const x = t.x + dx * s, y = cy + dy * s;
        const bg = b.createRadialGradient(x - br * 0.35 * s, y - br * 0.4 * s, 2, x, y, br * 1.05 * s);
        bg.addColorStop(0, '#2f5c39'); bg.addColorStop(0.55, '#1c3d27'); bg.addColorStop(1, '#0e2317');
        b.fillStyle = bg; b.beginPath(); b.arc(x, y, br * s, 0, 7); b.fill();
      });
      // yaprak detayları
      for (let i = 0; i < 90; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 62 * s;
        const x = t.x + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.82;
        const lr = (3 + r() * 6) * s;
        const lightSide = (-Math.cos(a) - Math.sin(a)) / 2;
        if (lightSide > 0.05) b.fillStyle = 'rgba(92,140,84,' + (0.25 + r() * 0.3) + ')';
        else b.fillStyle = 'rgba(10,28,18,' + (0.25 + r() * 0.3) + ')';
        b.beginPath(); b.arc(x, y, lr, 0, 7); b.fill();
        if (r() > 0.6) {
          b.fillStyle = 'rgba(180,215,150,0.18)';
          b.beginPath(); b.arc(x - lr * 0.3, y - lr * 0.35, lr * 0.45, 0, 7); b.fill();
        }
      }
    });
  }

  function benchesStatic(b) {
    G.benches.forEach(bn => {
      b.save(); b.translate(bn.x, bn.y); b.rotate(bn.a || 0);
      b.fillStyle = 'rgba(2,5,4,0.5)'; rrect(b, -40, -6, 88, 32, 12); b.fill();
      // ahşap latalar
      for (let i = 0; i < 2; i++) {
        const y = -14 + i * 12;
        const g = b.createLinearGradient(0, y, 0, y + 11);
        g.addColorStop(0, '#7c5230'); g.addColorStop(0.4, '#5e3b20'); g.addColorStop(1, '#35200f');
        b.fillStyle = g; rrect(b, -42, y, 84, 11, 5); b.fill();
        b.fillStyle = 'rgba(255,220,170,0.18)'; rrect(b, -38, y + 1.5, 76, 2.4, 1.2); b.fill();
      }
      // demir ayaklar
      b.fillStyle = '#1c1512'; rrect(b, -36, 8, 8, 10, 3); b.fill(); rrect(b, 28, 8, 8, 10, 3); b.fill();
      b.restore();
    });
  }

  function flowersStatic(b) {
    G.flowers.forEach((f, i) => {
      const s = (f.s || 1) * 0.9, r = rng(500 + i * 7);
      shadowEllipse(b, f.x + 3, f.y + 4, 15 * s, 7 * s, 0.45);
      // yapraklar
      for (let k = 0; k < 5; k++) {
        const a = r() * Math.PI * 2, len = (7 + r() * 7) * s;
        b.strokeStyle = r() > 0.5 ? '#3a6a40' : '#284d31'; b.lineWidth = 2.4 * s; b.lineCap = 'round';
        b.beginPath(); b.moveTo(f.x, f.y + 2); b.lineTo(f.x + Math.cos(a) * len, f.y + Math.sin(a) * len * 0.8); b.stroke();
      }
      // birkaç çiçek
      const cnt = 2 + Math.floor(r() * 3);
      for (let k = 0; k < cnt; k++) {
        const ox = (r() - 0.5) * 16 * s, oy = (r() - 0.5) * 13 * s, pr = (3 + r() * 2.2) * s;
        const cols = [f.c, '#f4efe2', '#e8c9d6', '#d9c7a8'];
        const col = k === 0 ? f.c : cols[Math.floor(r() * cols.length)];
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 + k;
          b.fillStyle = col;
          b.beginPath(); b.arc(f.x + ox + Math.cos(a) * pr * 1.3, f.y + oy + Math.sin(a) * pr * 1.3, pr, 0, 7); b.fill();
        }
        b.fillStyle = '#f2d27a'; b.beginPath(); b.arc(f.x + ox, f.y + oy, pr * 0.62, 0, 7); b.fill();
        b.fillStyle = 'rgba(255,255,255,0.35)'; b.beginPath(); b.arc(f.x + ox - pr * 0.2, f.y + oy - pr * 0.25, pr * 0.28, 0, 7); b.fill();
      }
    });
  }

  function lanternBasesStatic(b) {
    G.lanterns.forEach(l => {
      shadowEllipse(b, l.x + 8, l.y + 10, 30, 15, 0.55);
      // direk dibi (üstten görünüm)
      const g = b.createRadialGradient(l.x - 4, l.y - 5, 1, l.x, l.y, 13);
      g.addColorStop(0, '#5c5148'); g.addColorStop(0.6, '#2f2822'); g.addColorStop(1, '#110d0a');
      b.fillStyle = g; b.beginPath(); b.arc(l.x, l.y, 12, 0, 7); b.fill();
      b.strokeStyle = 'rgba(255,220,170,0.25)'; b.lineWidth = 1.5;
      b.beginPath(); b.arc(l.x, l.y, 9, Math.PI * 1.05, Math.PI * 1.8); b.stroke();
    });
  }

  function plaza(b) {
    const f = G.fountain, R = 310;
    b.fillStyle = 'rgba(4,8,6,0.45)'; b.beginPath(); b.arc(f.x + 6, f.y + 10, R + 14, 0, 7); b.fill();
    // dış bordür
    const base = b.createRadialGradient(f.x - 90, f.y - 110, 30, f.x, f.y, R + 12);
    base.addColorStop(0, '#a39b89'); base.addColorStop(0.6, '#7e7769'); base.addColorStop(1, '#555046');
    b.fillStyle = base; b.beginPath(); b.arc(f.x, f.y, R + 12, 0, 7); b.fill();
    // taş döşeme dokusu
    b.save();
    b.beginPath(); b.arc(f.x, f.y, R, 0, 7); b.clip();
    b.fillStyle = (bgPat && bgPat.stone) || '#928b7c';
    b.fillRect(f.x - R, f.y - R, R * 2, R * 2);
    // akşam tonu + ışık
    b.fillStyle = 'rgba(16,18,28,0.24)'; b.fillRect(f.x - R, f.y - R, R * 2, R * 2);
    const hl = b.createRadialGradient(f.x - 120, f.y - 140, 20, f.x, f.y, R);
    hl.addColorStop(0, 'rgba(255,228,190,0.18)'); hl.addColorStop(0.55, 'rgba(0,0,0,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.40)');
    b.fillStyle = hl; b.fillRect(f.x - R, f.y - R, R * 2, R * 2);
    b.restore();
    // fıskiye çanağının çevresi
    b.fillStyle = 'rgba(20,16,12,0.35)'; b.beginPath(); b.arc(f.x, f.y, 118, 0, 7); b.fill();
    b.fillStyle = (bgPat && bgPat.stone) || '#8a8377'; b.beginPath(); b.arc(f.x, f.y, 112, 0, 7); b.fill();
    b.fillStyle = 'rgba(16,16,26,0.30)'; b.beginPath(); b.arc(f.x, f.y, 112, 0, 7); b.fill();
    // dış halka bitişi
    b.strokeStyle = '#3a352d'; b.lineWidth = 7; b.beginPath(); b.arc(f.x, f.y, R + 9, 0, 7); b.stroke();
    b.strokeStyle = 'rgba(255,240,215,0.16)'; b.lineWidth = 2; b.beginPath(); b.arc(f.x, f.y, R + 4, Math.PI * 0.95, Math.PI * 1.75); b.stroke();
  }

  function buildBackground() {
    bg = document.createElement('canvas');
    bg.width = G.W; bg.height = G.H;
    const b = bg.getContext('2d');
    const mk = (img, size) => { const cv = document.createElement('canvas'); cv.width = size; cv.height = size; cv.getContext('2d').drawImage(img, 0, 0, size, size); return cv; };
    bgPat = { grass: b.createPattern(mk(TEX.grass, 900), 'repeat'), stone: b.createPattern(mk(TEX.stone, 720), 'repeat') };
    grass(b);
    fence(b);
    paths(b);
    plaza(b);
    pondStatic(b);
    gazeboStatic(b);
    hedgesStatic(b);
    benchesStatic(b);
    treesStatic(b);
    lanternBasesStatic(b);
    flowersStatic(b);
    // genel renk düzenleme: koyu, sıcak-soğuk karışımı
    const vg = b.createRadialGradient(G.W / 2, G.H / 2, 300, G.W / 2, G.H / 2, 1650);
    vg.addColorStop(0, 'rgba(20,14,30,0)'); vg.addColorStop(0.7, 'rgba(10,10,24,0.06)'); vg.addColorStop(1, 'rgba(4,6,14,0.22)');
    b.fillStyle = vg; b.fillRect(0, 0, G.W, G.H);
    // hafif sıcak ışık lekesi (ay/akşam güneşi sol üstten)
    const sun = b.createRadialGradient(700, 380, 40, 700, 380, 1300);
    sun.addColorStop(0, 'rgba(255,210,155,0.24)'); sun.addColorStop(1, 'rgba(255,200,140,0)');
    b.fillStyle = sun; b.fillRect(0, 0, G.W, G.H);
  }
  function ensureBg() {
    if (bg) return true;
    if (!TEX.grass.complete || !TEX.grass.naturalWidth || !TEX.stone.complete || !TEX.stone.naturalWidth) return false;
    buildBackground();
    return true;
  }

  /* ============================================================
     DİNAMİK PARÇALAR
     ============================================================ */
  function pondDynamic(ts) {
    const p = G.pond;
    ctx.save();
    pondBlob(ctx, p, 1, 0); ctx.clip();
    ctx.lineCap = 'round';
    // kıpırtılar
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1 + ts / 5200, rad = 50 + i * 26 + Math.sin(ts / 900 + i) * 8;
      ctx.strokeStyle = 'rgba(210,240,250,' + (0.10 + 0.06 * Math.sin(ts / 700 + i)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x - 30, p.y - 30, rad, rad * 0.55, 0.5, a, a + 0.9); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(p.x + 20, p.y + 10, rad * 0.8, rad * 0.45, -0.4, a + 2, a + 2.8); ctx.stroke();
    }
    // parıltılar
    for (let i = 0; i < 12; i++) {
      const a = (i * 2.399) % (Math.PI * 2), d = ((i * 53) % 170) + 12;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.8;
      const al = 0.25 + 0.25 * Math.sin(ts / 420 + i * 2.2);
      ctx.fillStyle = 'rgba(230,250,255,' + Math.max(0, al) + ')';
      ctx.beginPath(); ctx.ellipse(x, y, 5 + (i % 3), 1.6, 0.3, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function fountain(ts) {
    const f = G.fountain, r = 96;
    // dış gölge
    shadowEllipse(ctx, f.x + 8, f.y + 12, r + 30, r + 22, 0.55);
    // taş hazne
    let g = ctx.createRadialGradient(f.x - 36, f.y - 46, 8, f.x, f.y, r + 12);
    g.addColorStop(0, '#d8d0bf'); g.addColorStop(0.5, '#928b7c'); g.addColorStop(1, '#4a453d');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r + 12, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,12,0.5)'; ctx.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const a = i * Math.PI / 14;
      ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * (r + 3), f.y + Math.sin(a) * (r + 3));
      ctx.lineTo(f.x + Math.cos(a) * (r + 11), f.y + Math.sin(a) * (r + 11)); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20,16,12,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(f.x, f.y, r + 2, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,246,228,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(f.x, f.y, r + 1, Math.PI * 0.95, Math.PI * 1.75); ctx.stroke();
    // iç gölge
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(f.x, f.y + 4, r - 6, 0, 7); ctx.fill();
    // su yüzeyi
    g = ctx.createRadialGradient(f.x - 24, f.y - 30, 4, f.x, f.y, r - 8);
    g.addColorStop(0, '#7fc4cf'); g.addColorStop(0.45, '#2f7482'); g.addColorStop(1, '#123a46');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r - 8, 0, 7); ctx.fill();
    // dalgalar
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const rad = 30 + i * 14 + Math.sin(ts / 520 + i) * 3;
      const a0 = (ts / 900) * (i % 2 ? 1 : -1) + i;
      ctx.strokeStyle = 'rgba(235,250,255,0.28)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, rad, a0, a0 + 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(f.x, f.y, rad, a0 + Math.PI, a0 + Math.PI + 1.2); ctx.stroke();
    }
    // orta kaide (iki katlı)
    shadowEllipse(ctx, f.x + 5, f.y + 8, 34, 18, 0.5);
    g = ctx.createRadialGradient(f.x - 8, f.y - 10, 2, f.x, f.y, 26);
    g.addColorStop(0, '#e6dfcf'); g.addColorStop(0.55, '#9d9686'); g.addColorStop(1, '#4d483f');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 24, 0, 7); ctx.fill();
    ctx.fillStyle = '#173f4a'; ctx.beginPath(); ctx.arc(f.x, f.y, 15, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(160,220,235,0.55)'; ctx.beginPath(); ctx.arc(f.x - 3, f.y - 3, 8, 0, 7); ctx.fill();
    g = ctx.createRadialGradient(f.x - 4, f.y - 5, 1, f.x, f.y, 10);
    g.addColorStop(0, '#f1ebdd'); g.addColorStop(1, '#766f61');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 8, 0, 7); ctx.fill();
    // su fışkırması
    for (let i = 0; i < 14; i++) {
      const ph = (ts / 1100 + i / 14) % 1;
      const a = i * 2.399;
      const d = 8 + ph * 52;
      const x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d * 0.9 + ph * ph * 8;
      ctx.fillStyle = 'rgba(225,248,255,' + (0.75 * (1 - ph)) + ')';
      ctx.beginPath(); ctx.arc(x, y, 2.4 * (1 - ph * 0.4), 0, 7); ctx.fill();
    }
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, ph = (ts / 800) % 1;
      ctx.fillStyle = 'rgba(240,252,255,' + (0.55 * (1 - ph)) + ')';
      ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * (6 + ph * 26), f.y + Math.sin(a) * (6 + ph * 26), 2, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,252,255,0.8)';
    ctx.beginPath(); ctx.arc(f.x, f.y, 4, 0, 7); ctx.fill();
  }

  function lampGlow(ts) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    G.lanterns.forEach((l, i) => {
      const pulse = 0.82 + 0.18 * Math.sin(ts / 620 + i * 1.9);
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 210);
      g.addColorStop(0, 'rgba(255,196,112,' + (0.45 * pulse) + ')');
      g.addColorStop(0.28, 'rgba(255,170,84,' + (0.16 * pulse) + ')');
      g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(l.x, l.y, 210, 0, 7); ctx.fill();
      // ampul
      const c = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 14);
      c.addColorStop(0, '#fff6dc'); c.addColorStop(0.5, '#ffd38a'); c.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(l.x, l.y, 14, 0, 7); ctx.fill();
    });
    // çardak kandili
    const z = G.gazebo, gx = z.x + z.w / 2 - 18, gy = z.y + z.h / 2 - 26;
    const pulse = 0.8 + 0.2 * Math.sin(ts / 520);
    const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 150);
    gg.addColorStop(0, 'rgba(255,214,130,' + (0.42 * pulse) + ')');
    gg.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, 150, 0, 7); ctx.fill();
    ctx.restore();
  }

  function fireflies(ts) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 18; i++) {
      const x = 180 + ((i * 397) % (G.W - 360)) + Math.sin(ts / 1900 + i * 2.1) * 90;
      const y = 180 + ((i * 251) % (G.H - 360)) + Math.cos(ts / 2300 + i * 1.3) * 70;
      const a = 0.25 + 0.3 * Math.sin(ts / 640 + i * 1.9);
      if (a <= 0.03) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 16);
      g.addColorStop(0, 'rgba(255,240,170,' + a + ')');
      g.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function drawWorld(ts) {
    if (!ensureBg()) { ctx.fillStyle = '#1c2f22'; ctx.fillRect(0, 0, G.W, G.H); return; }
    ctx.drawImage(bg, 0, 0);
    pondDynamic(ts);
    fountain(ts);
    lampGlow(ts);
    fireflies(ts);
  }

  /* ---------- oyuncular + mesaj balonları ---------- */
  function wrapBubble(text) {
    const maxW = 168, words = String(text || '').trim().split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; if (lines.length === 2) break; }
      else cur = test;
    }
    if (lines.length < 2 && cur) lines.push(cur);
    let more = false;
    if (lines.length === 2) {
      // devamı var mı?
      const used = lines[0] + ' ' + lines[1];
      if (used.replace(/\s+/g, ' ').length < words.join(' ').length) more = true;
    }
    if (more) {
      let l2 = lines[1];
      while (l2.length > 3 && ctx.measureText(l2 + '…').width > maxW) l2 = l2.slice(0, -1);
      lines[1] = l2.replace(/\s+\S*$/, '') + '…';
    }
    return lines;
  }

  function drawBubble(cx, bottomY, text, alpha, isMe) {
    ctx.save();
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const lines = wrapBubble(text);
    const lh = 16, padX = 11, padY = 8;
    let tw = 0;
    lines.forEach(l => { tw = Math.max(tw, ctx.measureText(l).width); });
    const bw = Math.max(46, tw + padX * 2), bh = lines.length * lh + padY * 2 - 2;
    const x = cx - bw / 2, y = bottomY - bh - 8;
    ctx.globalAlpha = alpha;
    // kuyruk
    ctx.fillStyle = isMe ? 'rgba(255,236,190,0.97)' : 'rgba(252,249,252,0.97)';
    ctx.beginPath();
    ctx.moveTo(cx - 7, y + bh - 1); ctx.lineTo(cx + 7, y + bh - 1); ctx.lineTo(cx, y + bh + 9); ctx.closePath(); ctx.fill();
    // gölge
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    rrect(ctx, x + 2, y + 3, bw, bh, 13); ctx.fill();
    // balon
    const g = ctx.createLinearGradient(0, y, 0, y + bh);
    if (isMe) { g.addColorStop(0, '#fff3d6'); g.addColorStop(1, '#ffe2ad'); }
    else { g.addColorStop(0, '#fdfbfd'); g.addColorStop(1, '#ece6ef'); }
    ctx.fillStyle = g; rrect(ctx, x, y, bw, bh, 13); ctx.fill();
    ctx.strokeStyle = isMe ? 'rgba(190,140,50,0.65)' : 'rgba(40,24,44,0.35)'; ctx.lineWidth = 1.5;
    rrect(ctx, x, y, bw, bh, 13); ctx.stroke();
    // metin
    ctx.fillStyle = '#231522';
    lines.forEach((l, i) => ctx.fillText(l, x + padX, y + padY + lh * i + lh / 2 - 1));
    ctx.restore();
  }

  function drawPlayers(ts) {
    if (!room) return;
    const now = performance.now();
    const list = (room.players || []).filter(p => pos[p.id]);
    list.sort((a, b) => pos[a.id].y - pos[b.id].y);
    list.forEach(p => {
      const cur = pos[p.id];
      if (!cur) return;
      const isMe = p.id === meId;
      const eq = p.equipped || {};
      const girl = p.gender !== 'e';
      // oyuncu ışığı (karakterin etrafında hafif aydınlık)
      if (isMe) {
        ctx.strokeStyle = 'rgba(255,214,90,0.45)'; ctx.lineWidth = 2.5;
        ctx.setLineDash([9, 7]);
        ctx.beginPath(); ctx.ellipse(cur.x, cur.y + 4, 27, 10, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      F.drawChar(ctx, {
        x: cur.x, y: cur.y,
        body: F.colorHex(eq.color),
        head: skinColor(eq.skin),
        hat: eq.hat || 'hat_none',
        shoes: SHOE[eq.shoes] || '#3b3b44',
        walk: walk[p.id] || 0, moving: !!moving[p.id], t: ts
      });
      const label = Array.from(String(p.name || '?')).slice(0, 22).join('') + (isMe ? ' (' + t('you') + ')' : '');
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(label).width + 16;
      if (p.id === room.hostId) drawIco('crown', cur.x - w / 2 - 9, cur.y - 112, 16);
      ctx.fillStyle = isMe ? 'rgba(255,214,90,0.95)' : 'rgba(14,10,18,0.82)';
      rrect(ctx, cur.x - w / 2, cur.y - 122, w, 21, 10); ctx.fill();
      ctx.fillStyle = isMe ? '#2a1a00' : '#ffffff';
      ctx.fillText(label, cur.x, cur.y - 111);

      // mesaj balonu
      const bub = bubbles[p.id];
      if (bub) {
        const age = now - bub.at;
        if (age > 6000) delete bubbles[p.id];
        else {
          const alpha = age > 5300 ? Math.max(0, (6000 - age) / 700) : Math.min(1, age / 140 + 0.35);
          drawBubble(cur.x, cur.y - 132, bub.text, alpha, isMe);
        }
      }
    });
  }

  function draw(ts) {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#060f0c';
    ctx.fillRect(0, 0, W, H);
    const scale = Math.max(0.66, Math.min(1.5, Math.min(W / 640, H / 620)));
    const halfW = W / (2 * scale), halfH = H / (2 * scale);
    const me = pos[meId] || { x: G.W / 2, y: G.H / 2 };
    let camX = me.x, camY = me.y;
    camX = halfW * 2 >= G.W ? G.W / 2 : Math.max(halfW, Math.min(G.W - halfW, camX));
    camY = halfH * 2 >= G.H ? G.H / 2 : Math.max(halfH, Math.min(G.H - halfH, camY));
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-camX, -camY);
    drawWorld(ts);
    // oyuncular yukarıdaki dünyada değil, aynı dönüşümle çizilir
    drawPlayers(ts);
    ctx.restore();

    // ekran üstü ışık ve vinyet (akşam atmosferi)
    const moon = ctx.createLinearGradient(0, 0, W * 0.8, H * 0.9);
    moon.addColorStop(0, 'rgba(150,180,230,0.10)');
    moon.addColorStop(0.5, 'rgba(150,180,230,0)');
    ctx.fillStyle = moon; ctx.fillRect(0, 0, W, H);
    const warm = ctx.createRadialGradient(W * 0.5, H * 0.55, Math.min(W, H) * 0.24, W * 0.5, H * 0.55, Math.max(W, H) * 0.78);
    warm.addColorStop(0, 'rgba(255,196,130,0.06)'); warm.addColorStop(0.68, 'rgba(0,0,0,0)'); warm.addColorStop(1, 'rgba(4,5,12,0.36)');
    ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
  }

  /* ---------- döngü ---------- */
  function frame(ts) {
    if (!running) return;
    if (document.hidden) { raf = requestAnimationFrame(frame); return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (room && !room.playing) {
      const rk = Math.min(1, dt * 10);
      (room.players || []).forEach(p => {
        const cur = pos[p.id];
        if (!cur || p.id === meId) return;
        const d = Math.hypot(cur.tx - cur.x, cur.ty - cur.y);
        moving[p.id] = d > 1.2;
        cur.x += (cur.tx - cur.x) * rk;
        cur.y += (cur.ty - cur.y) * rk;
        if (moving[p.id]) walk[p.id] = (walk[p.id] || 0) + dt * 12;
      });
      const my = pos[meId];
      if (my) {
        const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        const hasInput = !!(dx || dy);
        if (hasInput) {
          const l = Math.hypot(dx, dy) || 1;
          const nx = my.x + (dx / l) * 210 * dt, ny = my.y + (dy / l) * 210 * dt;
          if (!hitsWall(nx, my.y, 13)) my.x = nx;
          if (!hitsWall(my.x, ny, 13)) my.y = ny;
        }
        const err = Math.hypot(my.tx - my.x, my.ty - my.y);
        if (err > 100) { my.x = my.tx; my.y = my.ty; }
        else if (!hasInput && err > 2) {
          const fk = Math.min(1, dt * 8);
          my.x += (my.tx - my.x) * fk;
          my.y += (my.ty - my.y) * fk;
        }
        moving[meId] = hasInput || err > 2;
        if (moving[meId]) walk[meId] = (walk[meId] || 0) + dt * 12;
        else walk[meId] = walk[meId] || 0;
      }
      draw(ts);
    }
    raf = requestAnimationFrame(frame);
  }

  function onLobby(d) {
    if (!room || !d || !Array.isArray(d.players)) return;
    const seen = new Set();
    d.players.forEach(p => {
      seen.add(p.id);
      const cur = pos[p.id];
      const isMe = p.id === meId;
      if (snapPending) {
        pos[p.id] = { x: p.x, y: p.y, tx: p.x, ty: p.y };
        walk[p.id] = 0; moving[p.id] = false;
      } else if (isMe) {
        // Kendi karakterimiz istemci tarafında hareket eder; sunucu yalnızca büyük sapmalarda konumu düzeltir.
        if (!cur) pos[p.id] = { x: p.x, y: p.y, tx: p.x, ty: p.y };
        else {
          const err = Math.hypot(p.x - cur.x, p.y - cur.y);
          if (err > 100) { cur.x = p.x; cur.y = p.y; cur.tx = p.x; cur.ty = p.y; walk[p.id] = 0; }
          else { cur.tx = p.x; cur.ty = p.y; }
        }
      } else if (!cur || Math.hypot(p.x - cur.x, p.y - cur.y) > 80) {
        pos[p.id] = { x: p.x, y: p.y, tx: p.x, ty: p.y };
      } else {
        if (!cur) pos[p.id] = { x: p.x, y: p.y, tx: p.x, ty: p.y };
        else { cur.tx = p.x; cur.ty = p.y; }
      }
    });
    if (snapPending) snapPending = false;
    Object.keys(pos).forEach(id => { if (!seen.has(id)) { delete pos[id]; delete bubbles[id]; } });
  }

  function scanChat(r) {
    if (!r || !Array.isArray(r.chat)) return;
    let maxTs = lastChatTs;
    for (const m of r.chat) {
      if (m.ts > lastChatTs) {
        if (r.players && r.players.some(p => p.id === m.from)) bubbles[m.from] = { text: String(m.text || ''), at: performance.now() };
        if (m.ts > maxTs) maxTs = m.ts;
      }
    }
    lastChatTs = maxTs;
  }

  /* ---------- girdi ---------- */
  const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  function onKeyDown(e) {
    if (!running || (F.gameVisible && F.gameVisible())) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = KEYMAP[e.code];
    if (k) { if (!keys[k]) { keys[k] = true; sendInput(); } e.preventDefault(); }
  }
  function onKeyUp(e) {
    if (!running) return;
    const k = KEYMAP[e.code];
    if (k) { keys[k] = false; sendInput(); }
  }

  function bindInput() {
    if (!window._gardenKeys) {
      window._gardenKeys = true;
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('resize', resize);
      window.addEventListener('blur', () => { if (running) { resetKeys(); lastTs = 0; hiddenFlag = true; } });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (running) { resetKeys(); lastTs = 0; hiddenFlag = true; } }
        else { lastTs = 0; if (hiddenFlag) { snapPending = true; hiddenFlag = false; } }
      });
    }
    const joy = document.getElementById('gardenJoy');
    gKnob = document.getElementById('gardenKnob');
    gJoy = joy;
    if (!joy || joy._gBound) return;
    joy._gBound = true;
    const DEAD = 0.12;
    let maxR = () => joy.getBoundingClientRect().width * 0.34;
    const getCenter = () => { const r = joy.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; };
    const applyJoy = (cx, cy) => {
      const c = getCenter();
      let dx = cx - c.x, dy = cy - c.y;
      const dist = Math.hypot(dx, dy);
      const max = maxR();
      const k = dist ? Math.min(1, dist / max) : 0;
      const nx = dist ? dx / dist : 0, ny = dist ? dy / dist : 0;
      const px = nx * k * max, py = ny * k * max;
      if (gKnob) gKnob.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
      const vx = nx * k, vy = ny * k;
      const up = vy < -DEAD, down = vy > DEAD, left = vx < -DEAD, right = vx > DEAD;
      if (up !== keys.up || down !== keys.down || left !== keys.left || right !== keys.right) {
        keys.up = up; keys.down = down; keys.left = left; keys.right = right;
        sendInput();
      }
    };
    const startJoy = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pid = (e.pointerId != null) ? e.pointerId : (e.changedTouches && e.changedTouches.length ? e.changedTouches[0].identifier : 0);
      gJoyId = pid;
      try { joy.setPointerCapture(pid); } catch (err) { /* yok */ }
      const cx = (e.touches && e.touches.length) ? e.touches[0].clientX : e.clientX;
      const cy = (e.touches && e.touches.length) ? e.touches[0].clientY : e.clientY;
      applyJoy(cx, cy);
    };
    const moveJoy = (e) => {
      if (gJoyId === null) return;
      if (e.pointerId != null && e.pointerId !== gJoyId) return;
      e.preventDefault();
      const cx = (e.touches && e.touches.length) ? e.touches[0].clientX : e.clientX;
      const cy = (e.touches && e.touches.length) ? e.touches[0].clientY : e.clientY;
      applyJoy(cx, cy);
    };
    const endJoy = (e) => {
      if (gJoyId === null) return;
      if (e && e.pointerId != null && e.pointerId !== gJoyId) return;
      resetKeys();
    };
    joy.addEventListener('pointerdown', startJoy, { passive: false });
    joy.addEventListener('pointermove', moveJoy, { passive: false });
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);
    joy.addEventListener('lostpointercapture', endJoy);
    // Touch fallback (some mobile browsers)
    joy.addEventListener('touchstart', startJoy, { passive: false });
    joy.addEventListener('touchmove', moveJoy, { passive: false });
    joy.addEventListener('touchend', endJoy, { passive: false });
    joy.addEventListener('touchcancel', endJoy, { passive: false });
    window.addEventListener('pointerup', (e) => { if (gJoyId !== null && (e.pointerId == null || e.pointerId === gJoyId)) resetKeys(); });
    window.addEventListener('touchend', () => { if (gJoyId !== null) resetKeys(); });
  }

  /* ---------- dışa açık API ---------- */
  function stopLoop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    resetKeys();
  }

  F.showGarden = (r) => {
    room = r;
    if (!room || room.playing || !room.players.some(p => p.id === F.me.id)) { stopLoop(); return; }
    meId = F.me.id;
    const cv = document.getElementById('gardenCanvas');
    if (!cv) return;
    canvas = cv;
    ctx = canvas.getContext('2d');
    bindInput();
    resize();
    if (!running) {
      running = true; lastTs = 0;
      if (Array.isArray(room.chat) && room.chat.length) lastChatTs = room.chat[room.chat.length - 1].ts || 0;
      raf = requestAnimationFrame(frame);
    }
  };

  F.hideGarden = () => {
    hiddenFlag = false; snapPending = false;
    stopLoop();
    room = null;
    pos = {}; walk = {}; moving = {}; bubbles = {}; lastChatTs = 0;
    canvas = null; ctx = null;
  };

  F.updateGardenRoom = (r) => {
    if (!r) return;
    if (running) scanChat(r);
    room = r;
    if (r.playing) { stopLoop(); return; }
    const el = document.getElementById('roomScreen');
    if (el && el.classList.contains('hidden')) return;
    if (!running) F.showGarden(r);
  };

  F.initGardenSockets = () => {
    const s = F.socket;
    if (!s || s._gardenBound) return;
    s._gardenBound = true;
    s.on('lobby', onLobby);
  };
})();
