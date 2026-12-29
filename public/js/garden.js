/* Florexia - oda bahçesi: joystick ile gezinme (sunucu kontrollü), aydınlık Roblox benzeri sahne */
(function () {
  const F = window.F, MAPS = window.FLOREX_MAPS, G = MAPS.garden;
  let canvas, ctx, dpr = 1, raf = 0, running = false, lastTs = 0;
  let room = null, meId = null;
  let gJoy = null, gKnob = null, gJoyId = null;
  let keys = { up: false, down: false, left: false, right: false };
  let pos = {}, walk = {}, moving = {}, gait = {};
  let bg = null;
  let hiddenFlag = false, snapPending = false;
  let bubbles = {};
  let lastChatTs = 0;
  const ICO = {};
  function icoImg(name) { if (!ICO[name]) { const im = new Image(); im.src = '/img/icons/' + name + '.svg?v=1'; ICO[name] = im; } return ICO[name]; }
  function drawIco(name, x, y, size) { const im = icoImg(name); if (im.complete && im.naturalWidth) ctx.drawImage(im, x - size / 2, y - size / 2, size, size); }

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
    c.save();
    c.translate(x, y); c.scale(rx, ry);
    const sg = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    sg.addColorStop(0, 'rgba(20,30,20,' + a + ')');
    sg.addColorStop(0.65, 'rgba(20,30,20,' + (a * 0.45) + ')');
    sg.addColorStop(1, 'rgba(20,30,20,0)');
    c.fillStyle = sg;
    c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  /* ============================================================
     STATİK SAHNE (bir kez çizilir)
     ============================================================ */
  function grass(b) {
    // parlak yeşil zemin
    const base = b.createLinearGradient(0, 0, 0, G.H);
    base.addColorStop(0, '#6fcf6a');
    base.addColorStop(1, '#47a84a');
    b.fillStyle = base;
    b.fillRect(0, 0, G.W, G.H);

    const r = rng(77123);
    // hafif renk yamaları
    for (let i = 0; i < 24; i++) {
      const x = r() * G.W, y = r() * G.H, rad = 160 + r() * 300;
      const g = b.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, r() > 0.5 ? 'rgba(120,200,90,0.22)' : 'rgba(30,90,40,0.16)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = g; b.beginPath(); b.arc(x, y, rad, 0, 7); b.fill();
    }
    // çim dokusu: seyrek noktalar
    for (let i = 0; i < 1600; i++) {
      const x = r() * G.W, y = r() * G.H, s = 1.5 + r() * 2.5;
      b.fillStyle = r() > 0.5 ? 'rgba(30,80,40,0.18)' : 'rgba(140,220,110,0.16)';
      b.fillRect(x, y, s, s * 0.6);
    }
    // çim tutamları
    b.lineCap = 'round';
    for (let i = 0; i < 180; i++) {
      const x = r() * G.W, y = r() * G.H;
      b.strokeStyle = r() > 0.5 ? 'rgba(40,110,50,0.45)' : 'rgba(160,230,120,0.35)';
      b.lineWidth = 1.2;
      for (let k = -1; k <= 1; k++) {
        b.beginPath(); b.moveTo(x + k * 2.4, y); b.lineTo(x + k * 3 + (r() - 0.5) * 2, y - 6 - r() * 5); b.stroke();
      }
    }
  }

  function fence(b) {
    const e = G.edge - 8;
    // dış gölge
    b.strokeStyle = 'rgba(20,40,20,0.25)'; b.lineWidth = 14;
    b.strokeRect(e + 4, e + 6, G.W - e * 2, G.H - e * 2);
    // çit: beyaz ahşap (Roblox tarzı)
    const rail = (x1, y1, x2, y2) => {
      b.lineCap = 'butt';
      b.strokeStyle = '#cfd8dc'; b.lineWidth = 14;
      b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
      b.strokeStyle = '#ffffff'; b.lineWidth = 10;
      b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
      b.strokeStyle = 'rgba(0,0,0,0.08)'; b.lineWidth = 2;
      b.beginPath(); b.moveTo(x1 + 1, y1 + 4); b.lineTo(x2, y2 + 4); b.stroke();
    };
    rail(e, e, G.W - e, e);
    rail(e, G.H - e, G.W - e, G.H - e);
    rail(e, e, e, G.H - e);
    rail(G.W - e, e, G.W - e, G.H - e);
    // direkler
    const post = (x, y) => {
      shadowEllipse(b, x + 4, y + 6, 16, 9, 0.35);
      const g = b.createRadialGradient(x - 4, y - 4, 1, x, y, 14);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#dfe6ea'); g.addColorStop(1, '#9aa6ae');
      b.fillStyle = g; b.beginPath(); b.arc(x, y, 13, 0, 7); b.fill();
      b.strokeStyle = 'rgba(0,0,0,0.12)'; b.lineWidth = 1.5; b.beginPath(); b.arc(x, y, 13, 0, 7); b.stroke();
    };
    for (let x = e; x <= G.W - e + 1; x += 110) { post(x, e); post(x, G.H - e); }
    for (let y = e + 110; y < G.H - e; y += 110) { post(e, y); post(G.W - e, y); }
    // kapı (alt orta)
    const gx = G.W / 2;
    b.fillStyle = 'rgba(0,0,0,0.18)'; rrect(b, gx - 104, G.H - e - 22, 208, 44, 8); b.fill();
    let wg = b.createLinearGradient(gx - 100, 0, gx + 100, 0);
    wg.addColorStop(0, '#8d6e63'); wg.addColorStop(0.5, '#a1887f'); wg.addColorStop(1, '#8d6e63');
    b.fillStyle = wg; rrect(b, gx - 100, G.H - e - 18, 200, 36, 6); b.fill();
    b.strokeStyle = 'rgba(0,0,0,0.25)'; b.lineWidth = 2;
    for (let i = -3; i <= 3; i++) { b.beginPath(); b.moveTo(gx + i * 26, G.H - e - 16); b.lineTo(gx + i * 26, G.H - e + 16); b.stroke(); }
  }

  function stonePath(b, x1, y1, x2, y2, w) {
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len, px = -uy, py = ux;
    b.save(); b.lineCap = 'round';
    b.strokeStyle = 'rgba(60,60,60,0.35)'; b.lineWidth = w + 10;
    b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    b.strokeStyle = '#b0bec5'; b.lineWidth = w;
    b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    b.strokeStyle = '#e0e0e0'; b.lineWidth = w - 8;
    b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    // kenar gölge
    b.strokeStyle = 'rgba(0,0,0,0.18)'; b.lineWidth = 4;
    b.beginPath(); b.moveTo(x1 + px * (w / 2 - 6), y1 + py * (w / 2 - 6)); b.lineTo(x2 + px * (w / 2 - 6), y2 + py * (w / 2 - 6)); b.stroke();
    b.beginPath(); b.moveTo(x1 - px * (w / 2 - 6), y1 - py * (w / 2 - 6)); b.lineTo(x2 - px * (w / 2 - 6), y2 - py * (w / 2 - 6)); b.stroke();
    // derz çizgileri
    const r = rng(Math.round(x1 * 3 + y1 * 7 + x2 * 5 + y2 * 11));
    b.strokeStyle = 'rgba(90,90,90,0.45)'; b.lineWidth = 2;
    let d = 14;
    while (d < len - 6) {
      const bx = x1 + ux * d, by = y1 + uy * d, skew = (r() - 0.5) * 18;
      b.beginPath();
      b.moveTo(bx - px * w / 2 + ux * skew, by - py * w / 2 + uy * skew);
      b.lineTo(bx + px * w / 2 + ux * skew, by + py * w / 2 + uy * skew);
      b.stroke();
      d += 32 + r() * 20;
    }
    b.restore();
  }

  function paths(b) {
    stonePath(b, G.fountain.x, G.fountain.y, 760, 1210, 88);
    stonePath(b, G.fountain.x, G.fountain.y, 2040, 540, 88);
    stonePath(b, G.fountain.x, G.fountain.y, G.fountain.x, 60, 88);
    stonePath(b, G.fountain.x, G.fountain.y, G.fountain.x, G.H - 30, 100);
  }

  function plaza(b) {
    const f = G.fountain, R = 310;
    b.fillStyle = 'rgba(60,60,60,0.3)'; b.beginPath(); b.arc(f.x + 5, f.y + 8, R + 14, 0, 7); b.fill();
    const base = b.createRadialGradient(f.x - 90, f.y - 110, 30, f.x, f.y, R + 12);
    base.addColorStop(0, '#e8eaf6'); base.addColorStop(0.6, '#c5cae9'); base.addColorStop(1, '#9fa8da');
    b.fillStyle = base; b.beginPath(); b.arc(f.x, f.y, R + 12, 0, 7); b.fill();
    b.save();
    b.beginPath(); b.arc(f.x, f.y, R, 0, 7); b.clip();
    b.fillStyle = '#d7ccc8'; b.fillRect(f.x - R, f.y - R, R * 2, R * 2);
    const hl = b.createRadialGradient(f.x - 120, f.y - 140, 20, f.x, f.y, R);
    hl.addColorStop(0, 'rgba(255,255,255,0.35)'); hl.addColorStop(0.55, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.12)');
    b.fillStyle = hl; b.fillRect(f.x - R, f.y - R, R * 2, R * 2);
    b.restore();
    b.fillStyle = 'rgba(60,60,60,0.25)'; b.beginPath(); b.arc(f.x, f.y, 118, 0, 7); b.fill();
    b.fillStyle = '#bcaaa4'; b.beginPath(); b.arc(f.x, f.y, 112, 0, 7); b.fill();
    b.strokeStyle = '#8d6e63'; b.lineWidth = 7; b.beginPath(); b.arc(f.x, f.y, R + 9, 0, 7); b.stroke();
    b.strokeStyle = 'rgba(255,255,255,0.4)'; b.lineWidth = 2; b.beginPath(); b.arc(f.x, f.y, R + 4, Math.PI * 0.95, Math.PI * 1.75); b.stroke();
  }

  function pondStatic(b) {
    const p = G.pond;
    b.fillStyle = 'rgba(20,40,60,0.3)'; b.save(); b.translate(p.x + 8, p.y + 12);
    // basit blob
    b.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = i / 18 * Math.PI * 2, rr2 = p.r * 1.05;
      const x = Math.cos(a) * rr2, y = Math.sin(a) * rr2;
      if (i === 0) b.moveTo(x, y); else b.lineTo(x, y);
    }
    b.closePath(); b.fill(); b.restore();

    // kıyı
    b.fillStyle = '#bcaaa4'; 
    b.beginPath();
    for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2, rr2 = p.r + 18; const x = p.x + Math.cos(a) * rr2, y = p.y + Math.sin(a) * rr2; if (i === 0) b.moveTo(x, y); else b.lineTo(x, y); }
    b.closePath(); b.fill();

    // su
    const wg = b.createRadialGradient(p.x - 60, p.y - 70, 20, p.x, p.y, p.r + 6);
    wg.addColorStop(0, '#4fc3f7'); wg.addColorStop(0.5, '#0288d1'); wg.addColorStop(1, '#01579b');
    b.fillStyle = wg;
    b.beginPath();
    for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2, rr2 = p.r; const x = p.x + Math.cos(a) * rr2, y = p.y + Math.sin(a) * rr2; if (i === 0) b.moveTo(x, y); else b.lineTo(x, y); }
    b.closePath(); b.fill();

    // nilüfer yaprakları
    const pads = [[-74, -44, 24], [56, -86, 18], [92, 38, 26], [-34, 76, 20], [-108, 32, 16], [16, 112, 22], [130, -30, 15]];
    pads.forEach(([dx, dy, pr], i) => {
      const x = p.x + dx, y = p.y + dy;
      const lg = b.createRadialGradient(x - pr * 0.3, y - pr * 0.35, 1, x, y, pr);
      lg.addColorStop(0, '#66bb6a'); lg.addColorStop(1, '#2e7d32');
      b.fillStyle = lg;
      b.beginPath(); b.arc(x, y, pr, 0.3, Math.PI * 2 - 0.15); b.lineTo(x, y); b.closePath(); b.fill();
      if (i === 0 || i === 3) {
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          b.fillStyle = k % 2 ? '#f48fb1' : '#fce4ec';
          b.beginPath(); b.ellipse(x + Math.cos(a) * 6.5, y + Math.sin(a) * 6.5, 5.5, 2.8, a, 0, 7); b.fill();
        }
        b.fillStyle = '#fff176'; b.beginPath(); b.arc(x, y, 3.4, 0, 7); b.fill();
      }
    });
  }

  function pondBlob(ctx2, p, mul, grow) {
    const n = 18;
    ctx2.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i % n, a = k / n * Math.PI * 2, rr2 = p.r * mul + (grow || 0);
      const x = p.x + Math.cos(a) * rr2, y = p.y + Math.sin(a) * rr2;
      if (i === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
    }
    ctx2.closePath();
  }

  function gazeboStatic(b) {
    const z = G.gazebo, cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    b.fillStyle = 'rgba(60,40,20,0.25)'; rrect(b, z.x - 4, z.y + 8, z.w + 20, z.h + 24, 24); b.fill();
    const deck = b.createLinearGradient(z.x, z.y, z.x + z.w, z.y + z.h);
    deck.addColorStop(0, '#a1887f'); deck.addColorStop(0.5, '#8d6e63'); deck.addColorStop(1, '#6d4c41');
    b.fillStyle = deck; rrect(b, z.x, z.y, z.w, z.h, 24); b.fill();
    // çatı
    const rx = cx - 18, ry = cy - 26, RR = 196;
    b.fillStyle = 'rgba(0,0,0,0.2)'; b.beginPath(); b.arc(rx + 6, ry + 10, RR + 6, 0, 7); b.fill();
    const roof = b.createRadialGradient(rx - 55, ry - 60, 20, rx, ry, RR);
    roof.addColorStop(0, '#ef5350'); roof.addColorStop(0.5, '#c62828'); roof.addColorStop(1, '#8e0000');
    b.fillStyle = roof; b.beginPath(); b.arc(rx, ry, RR, 0, 7); b.fill();
    // saçak
    b.strokeStyle = '#5d1a1a'; b.lineWidth = 8; b.beginPath(); b.arc(rx, ry, RR, 0, 7); b.stroke();
    // direkler
    [[z.x + 22, z.y + 22], [z.x + z.w - 22, z.y + 22], [z.x + 22, z.y + z.h - 22], [z.x + z.w - 22, z.y + z.h - 22]].forEach(([px, py]) => {
      const pg = b.createRadialGradient(px - 4, py - 4, 1, px, py, 13);
      pg.addColorStop(0, '#a1887f'); pg.addColorStop(1, '#5d4037');
      b.fillStyle = pg; b.beginPath(); b.arc(px, py, 12, 0, 7); b.fill();
    });
    // tepe süsü
    const fg = b.createRadialGradient(rx - 5, ry - 6, 1, rx, ry, 20);
    fg.addColorStop(0, '#ffeb3b'); fg.addColorStop(1, '#f57f17');
    b.fillStyle = fg; b.beginPath(); b.arc(rx, ry, 18, 0, 7); b.fill();
  }

  function hedgesStatic(b) {
    G.hedges.forEach((h, hi) => {
      b.fillStyle = 'rgba(20,40,20,0.25)'; rrect(b, h.x + 8, h.y + 10, h.w, h.h, h.r); b.fill();
      const g = b.createLinearGradient(h.x, h.y, h.x + h.w * 0.4, h.y + h.h);
      g.addColorStop(0, '#43a047'); g.addColorStop(0.45, '#2e7d32'); g.addColorStop(1, '#1b5e20');
      b.fillStyle = g; rrect(b, h.x, h.y, h.w, h.h, h.r); b.fill();
      b.save(); rrect(b, h.x, h.y, h.w, h.h, h.r); b.clip();
      const r = rng(300 + hi * 17);
      const n = Math.round(h.w * h.h / 200);
      for (let i = 0; i < n; i++) {
        const x = h.x + r() * h.w, y = h.y + r() * h.h;
        const lr = 5 + r() * 8;
        b.fillStyle = r() > 0.5 ? 'rgba(100,180,90,0.5)' : 'rgba(20,60,30,0.45)';
        b.beginPath(); b.arc(x, y, lr, 0, 7); b.fill();
        b.fillStyle = 'rgba(200,240,170,0.25)';
        b.beginPath(); b.arc(x - lr * 0.3, y - lr * 0.4, lr * 0.4, 0, 7); b.fill();
      }
      b.restore();
    });
  }

  function treesStatic(b) {
    G.trees.forEach((t, ti) => {
      const s = t.s || 1, r = rng(900 + ti * 31);
      shadowEllipse(b, t.x + 20 * s, t.y + 26 * s, 70 * s, 36 * s, 0.4);
      // gövde
      const tg = b.createRadialGradient(t.x - 6 * s, t.y - 6 * s, 2, t.x, t.y, 18 * s);
      tg.addColorStop(0, '#8d6e63'); tg.addColorStop(0.5, '#6d4c41'); tg.addColorStop(1, '#4e342e');
      b.fillStyle = tg; b.beginPath(); b.arc(t.x, t.y, 16 * s, 0, 7); b.fill();
      // yaprak tacı
      const cy = t.y - 30 * s;
      const blobs = [[0, 0, 48], [-26, 8, 30], [26, 10, 30], [-12, -24, 32], [14, -20, 32], [-34, -8, 22], [36, -6, 22]];
      blobs.forEach(([dx, dy, br]) => {
        const x = t.x + dx * s, y = cy + dy * s;
        const bg = b.createRadialGradient(x - br * 0.3 * s, y - br * 0.35 * s, 2, x, y, br * 1.05 * s);
        bg.addColorStop(0, '#66bb6a'); bg.addColorStop(0.55, '#43a047'); bg.addColorStop(1, '#2e7d32');
        b.fillStyle = bg; b.beginPath(); b.arc(x, y, br * s, 0, 7); b.fill();
      });
      // yaprak detayları
      for (let i = 0; i < 60; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 52 * s;
        const x = t.x + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.82;
        const lr = (3 + r() * 5) * s;
        b.fillStyle = r() > 0.5 ? 'rgba(129,199,132,0.5)' : 'rgba(27,94,32,0.4)';
        b.beginPath(); b.arc(x, y, lr, 0, 7); b.fill();
      }
    });
  }

  function benchesStatic(b) {
    G.benches.forEach(bn => {
      b.save(); b.translate(bn.x, bn.y); b.rotate(bn.a || 0);
      b.fillStyle = 'rgba(20,20,20,0.25)'; rrect(b, -42, -4, 90, 30, 12); b.fill();
      for (let i = 0; i < 2; i++) {
        const y = -14 + i * 12;
        const g = b.createLinearGradient(0, y, 0, y + 11);
        g.addColorStop(0, '#8d6e63'); g.addColorStop(0.4, '#795548'); g.addColorStop(1, '#5d4037');
        b.fillStyle = g; rrect(b, -42, y, 84, 11, 5); b.fill();
        b.fillStyle = 'rgba(255,255,255,0.25)'; rrect(b, -38, y + 1.5, 76, 2.4, 1.2); b.fill();
      }
      b.fillStyle = '#546e7a'; rrect(b, -36, 8, 8, 10, 3); b.fill(); rrect(b, 28, 8, 8, 10, 3); b.fill();
      b.restore();
    });
  }

  function flowersStatic(b) {
    G.flowers.forEach((f, i) => {
      const s = (f.s || 1) * 0.9, r = rng(500 + i * 7);
      shadowEllipse(b, f.x + 3, f.y + 4, 13 * s, 6 * s, 0.3);
      for (let k = 0; k < 5; k++) {
        const a = r() * Math.PI * 2, len = (7 + r() * 7) * s;
        b.strokeStyle = r() > 0.5 ? '#2e7d32' : '#1b5e20'; b.lineWidth = 2.2 * s; b.lineCap = 'round';
        b.beginPath(); b.moveTo(f.x, f.y + 2); b.lineTo(f.x + Math.cos(a) * len, f.y + Math.sin(a) * len * 0.8); b.stroke();
      }
      const cnt = 2 + Math.floor(r() * 3);
      for (let k = 0; k < cnt; k++) {
        const ox = (r() - 0.5) * 16 * s, oy = (r() - 0.5) * 13 * s, pr = (3 + r() * 2.2) * s;
        const cols = [f.c, '#ffffff', '#f8bbd0', '#fff9c4'];
        const col = k === 0 ? f.c : cols[Math.floor(r() * cols.length)];
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2 + k;
          b.fillStyle = col;
          b.beginPath(); b.arc(f.x + ox + Math.cos(a) * pr * 1.3, f.y + oy + Math.sin(a) * pr * 1.3, pr, 0, 7); b.fill();
        }
        b.fillStyle = '#fff176'; b.beginPath(); b.arc(f.x + ox, f.y + oy, pr * 0.62, 0, 7); b.fill();
        b.fillStyle = 'rgba(255,255,255,0.45)'; b.beginPath(); b.arc(f.x + ox - pr * 0.2, f.y + oy - pr * 0.25, pr * 0.28, 0, 7); b.fill();
      }
    });
  }

  function lanternBasesStatic(b) {
    G.lanterns.forEach(l => {
      shadowEllipse(b, l.x + 6, l.y + 8, 26, 13, 0.35);
      const g = b.createRadialGradient(l.x - 4, l.y - 5, 1, l.x, l.y, 12);
      g.addColorStop(0, '#90a4ae'); g.addColorStop(0.6, '#546e7a'); g.addColorStop(1, '#37474f');
      b.fillStyle = g; b.beginPath(); b.arc(l.x, l.y, 11, 0, 7); b.fill();
    });
  }

  function buildBackground() {
    bg = document.createElement('canvas');
    bg.width = G.W; bg.height = G.H;
    const b = bg.getContext('2d');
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
    // hafif parlak vinyet
    const vg = b.createRadialGradient(G.W / 2, G.H / 2, 400, G.W / 2, G.H / 2, 1700);
    vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(1, 'rgba(0,60,30,0.18)');
    b.fillStyle = vg; b.fillRect(0, 0, G.W, G.H);
    // güneş ışığı (sol üst)
    const sun = b.createRadialGradient(700, 380, 40, 700, 380, 1400);
    sun.addColorStop(0, 'rgba(255,245,200,0.28)'); sun.addColorStop(1, 'rgba(255,245,200,0)');
    b.fillStyle = sun; b.fillRect(0, 0, G.W, G.H);
  }
  function ensureBg() { if (bg) return true; buildBackground(); return true; }

  /* ============================================================
     DİNAMİK PARÇALAR
     ============================================================ */
  function pondDynamic(ts) {
    const p = G.pond;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) { const a = i / 18 * Math.PI * 2, rr2 = p.r; const x = p.x + Math.cos(a) * rr2, y = p.y + Math.sin(a) * rr2; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.closePath(); ctx.clip();
    for (let i = 0; i < 5; i++) {
      const a = i * 1.1 + ts / 5200, rad = 40 + i * 30 + Math.sin(ts / 900 + i) * 6;
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.18 + 0.1 * Math.sin(ts / 700 + i)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x - 20, p.y - 20, rad, rad * 0.55, 0.5, a, a + 0.9); ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * 2.399) % (Math.PI * 2), d = ((i * 53) % 150) + 12;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.8;
      const al = 0.3 + 0.25 * Math.sin(ts / 420 + i * 2.2);
      ctx.fillStyle = 'rgba(255,255,255,' + Math.max(0, al) + ')';
      ctx.beginPath(); ctx.ellipse(x, y, 4 + (i % 3), 1.4, 0.3, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function fountain(ts) {
    const f = G.fountain, r = 96;
    shadowEllipse(ctx, f.x + 6, f.y + 10, r + 28, r + 20, 0.35);
    let g = ctx.createRadialGradient(f.x - 36, f.y - 46, 8, f.x, f.y, r + 12);
    g.addColorStop(0, '#e0e0e0'); g.addColorStop(0.5, '#bdbdbd'); g.addColorStop(1, '#757575');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r + 12, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * (r + 3), f.y + Math.sin(a) * (r + 3));
      ctx.lineTo(f.x + Math.cos(a) * (r + 10), f.y + Math.sin(a) * (r + 10)); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, r + 2, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.arc(f.x, f.y + 4, r - 6, 0, 7); ctx.fill();
    g = ctx.createRadialGradient(f.x - 24, f.y - 30, 4, f.x, f.y, r - 8);
    g.addColorStop(0, '#4fc3f7'); g.addColorStop(0.45, '#0288d1'); g.addColorStop(1, '#01579b');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r - 8, 0, 7); ctx.fill();
    // dalgalar
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const rad = 30 + i * 14 + Math.sin(ts / 520 + i) * 3;
      const a0 = (ts / 900) * (i % 2 ? 1 : -1) + i;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, rad, a0, a0 + 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(f.x, f.y, rad, a0 + Math.PI, a0 + Math.PI + 1.2); ctx.stroke();
    }
    // orta kaide
    shadowEllipse(ctx, f.x + 4, f.y + 6, 30, 16, 0.35);
    g = ctx.createRadialGradient(f.x - 8, f.y - 10, 2, f.x, f.y, 24);
    g.addColorStop(0, '#e0e0e0'); g.addColorStop(0.55, '#bdbdbd'); g.addColorStop(1, '#757575');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, 22, 0, 7); ctx.fill();
    ctx.fillStyle = '#0288d1'; ctx.beginPath(); ctx.arc(f.x, f.y, 14, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(f.x - 3, f.y - 3, 7, 0, 7); ctx.fill();
    g = ctx.createRadialGradient(f.x - 4, f.y - 5, 1, f.x, f.y, 9);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#bdbdbd');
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
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(f.x, f.y, 4, 0, 7); ctx.fill();
  }

  function lampGlow(ts) {
    // hafif parlak noktalar (lantern yerleri)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    G.lanterns.forEach((l, i) => {
      const pulse = 0.7 + 0.3 * Math.sin(ts / 620 + i * 1.9);
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 90);
      g.addColorStop(0, 'rgba(255,236,179,' + (0.35 * pulse) + ')');
      g.addColorStop(1, 'rgba(255,236,179,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(l.x, l.y, 90, 0, 7); ctx.fill();
    });
    ctx.restore();
  }

  function drawWorld(ts) {
    if (!ensureBg()) { ctx.fillStyle = '#6fcf6a'; ctx.fillRect(0, 0, G.W, G.H); return; }
    ctx.drawImage(bg, 0, 0);
    pondDynamic(ts);
    fountain(ts);
    lampGlow(ts);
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
    ctx.fillStyle = isMe ? 'rgba(255,236,190,0.97)' : 'rgba(252,249,252,0.97)';
    ctx.beginPath();
    ctx.moveTo(cx - 7, y + bh - 1); ctx.lineTo(cx + 7, y + bh - 1); ctx.lineTo(cx, y + bh + 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    rrect(ctx, x + 2, y + 3, bw, bh, 13); ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + bh);
    if (isMe) { g.addColorStop(0, '#fff3d6'); g.addColorStop(1, '#ffe2ad'); }
    else { g.addColorStop(0, '#fdfbfd'); g.addColorStop(1, '#ece6ef'); }
    ctx.fillStyle = g; rrect(ctx, x, y, bw, bh, 13); ctx.fill();
    ctx.strokeStyle = isMe ? 'rgba(190,140,50,0.65)' : 'rgba(40,24,44,0.35)'; ctx.lineWidth = 1.5;
    rrect(ctx, x, y, bw, bh, 13); ctx.stroke();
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
      if (isMe) {
        ctx.strokeStyle = 'rgba(255,214,90,0.5)'; ctx.lineWidth = 2.5;
        ctx.setLineDash([9, 7]);
        ctx.beginPath(); ctx.ellipse(cur.x, cur.y + 4, 27, 10, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      F.drawChar(ctx, {
        x: cur.x, y: cur.y,
        body: F.colorHex(eq.color),
        head: skinColor(eq.skin),
        hat: eq.hat || 'hat_none',
        shoes: eq.shoes || 'shoe_none',
        walk: walk[p.id] || 0, moving: !!moving[p.id], gait: gait[p.id] || 0, t: ts
      });
      const label = Array.from(String(p.name || '?')).slice(0, 22).join('') + (isMe ? ' (' + t('you') + ')' : '');
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(label).width + 16;
      if (p.id === room.hostId) drawIco('crown', cur.x - w / 2 - 9, cur.y - 112, 16);
      ctx.fillStyle = isMe ? 'rgba(255,214,90,0.95)' : 'rgba(255,255,255,0.92)';
      rrect(ctx, cur.x - w / 2, cur.y - 122, w, 21, 10); ctx.fill();
      ctx.fillStyle = isMe ? '#2a1a00' : '#263238';
      ctx.fillText(label, cur.x, cur.y - 111);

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
    ctx.fillStyle = '#81c784';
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
    drawPlayers(ts);
    ctx.restore();

    // hafif üst ışık
    const moon = ctx.createLinearGradient(0, 0, W * 0.8, H * 0.9);
    moon.addColorStop(0, 'rgba(255,255,240,0.12)'); moon.addColorStop(0.5, 'rgba(255,255,240,0)');
    ctx.fillStyle = moon; ctx.fillRect(0, 0, W, H);
  }

  /* ---------- döngü ---------- */
  function frame(ts) {
    if (!running) return;
    if (document.hidden) { raf = requestAnimationFrame(frame); return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (room && !room.playing) {
      const rk = Math.min(1, dt * 20);
      (room.players || []).forEach(p => {
        const cur = pos[p.id];
        if (!cur || p.id === meId) return;
        const d = Math.hypot(cur.tx - cur.x, cur.ty - cur.y);
        moving[p.id] = d > 1.5;
        cur.x += (cur.tx - cur.x) * rk;
        cur.y += (cur.ty - cur.y) * rk;
        if (moving[p.id]) walk[p.id] = (walk[p.id] || 0) + dt * 8;
      });
      const my = pos[meId];
      if (my) {
        const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        const hasInput = !!(dx || dy);
        if (hasInput) {
          const l = Math.hypot(dx, dy) || 1;
          const nx = my.x + (dx / l) * 150 * dt, ny = my.y + (dy / l) * 150 * dt;
          if (!hitsWall(nx, my.y, 13)) my.x = nx;
          if (!hitsWall(my.x, ny, 13)) my.y = ny;
        }
        // Sunucu ile aradaki farkı yavaşça kapat; asla geri sıçrama yapma.
        const err = Math.hypot(my.tx - my.x, my.ty - my.y);
        if (err > 140) { my.x = my.tx; my.y = my.ty; walk[meId] = 0; }
        else if (hasInput) {
          if (err > 60) {
            const cs = Math.min(err, 70 * dt);
            my.x += (my.tx - my.x) / err * cs;
            my.y += (my.ty - my.y) / err * cs;
          }
        } else if (err > 1.5) {
          const cs = Math.min(err, Math.max(err * Math.min(1, dt * 8), 40 * dt));
          my.x += (my.tx - my.x) / err * cs;
          my.y += (my.ty - my.y) / err * cs;
        }
        moving[meId] = hasInput;
        if (moving[meId]) walk[meId] = (walk[meId] || 0) + dt * 8;
      }
      const gk = Math.min(1, dt * 9);
      (room.players || []).forEach(p => {
        const gt = moving[p.id] ? 1 : 0;
        const gc = gait[p.id] || 0;
        let ng = gc + (gt - gc) * gk;
        if (ng < 0.01 && !gt) ng = 0;
        gait[p.id] = ng;
      });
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
        walk[p.id] = 0; moving[p.id] = false; gait[p.id] = 0;
      } else if (isMe) {
        if (!cur) pos[p.id] = { x: p.x, y: p.y, tx: p.x, ty: p.y };
        else {
          const err = Math.hypot(p.x - cur.x, p.y - cur.y);
          if (err > 140) { cur.x = p.x; cur.y = p.y; cur.tx = p.x; cur.ty = p.y; walk[p.id] = 0; }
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
    const DEAD = 0.18;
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
    pos = {}; walk = {}; moving = {}; gait = {}; bubbles = {}; lastChatTs = 0;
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