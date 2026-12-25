/* Florexia - oda bahçesi: joystick ile gezinme (sunucu kontrollü) */
(function () {
  const F = window.F, MAPS = window.FLOREX_MAPS, G = MAPS.garden;
  const SHOE = { shoes_basic: '#3b3b44', shoes_sneakers: '#f4f4f4', shoes_boots: '#6b3e1d', shoes_heels: '#d81b60', shoes_neon: '#00e5ff' };
  let canvas, ctx, dpr = 1, raf = 0, running = false, lastTs = 0;
  let room = null, meId = null;
  let gJoy = null, gKnob = null, gJoyId = null;
  let keys = { up: false, down: false, left: false, right: false };
  let pos = {}, walk = {}, moving = {};
  const ICO = {};
  function icoImg(name) { if (!ICO[name]) { const im = new Image(); im.src = '/img/icons/' + name + '.svg?v=1'; ICO[name] = im; } return ICO[name]; }
  function drawIco(name, x, y, size) { const im = icoImg(name); if (im.complete && im.naturalWidth) ctx.drawImage(im, x - size / 2, y - size / 2, size, size); }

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
  function rrect(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad); ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad); ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function grass() {
    ctx.fillStyle = '#28573f';
    ctx.fillRect(0, 0, G.W, G.H);
    for (let y = 0; y < G.H; y += 120) {
      ctx.fillStyle = (y / 120) % 2 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(0, y, G.W, 120);
    }
    [[420, 480, 300], [900, 1250, 340], [1750, 500, 320], [2250, 1250, 300], [1600, 1650, 260]].forEach(([x, y, r]) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(120,190,120,0.16)'); g.addColorStop(1, 'rgba(120,190,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    });
  }

  function fence() {
    const e = G.edge - 6;
    ctx.strokeStyle = '#3f2918'; ctx.lineWidth = 18;
    ctx.strokeRect(e, e, G.W - e * 2, G.H - e * 2);
    ctx.strokeStyle = '#7d5533'; ctx.lineWidth = 8;
    ctx.strokeRect(e, e, G.W - e * 2, G.H - e * 2);
    ctx.fillStyle = '#5b3b24';
    for (let x = e; x <= G.W - e; x += 110) {
      ctx.beginPath(); ctx.arc(x, e, 9, 0, 7); ctx.arc(x, G.H - e, 9, 0, 7); ctx.fill();
    }
    for (let y = e; y <= G.H - e; y += 110) {
      ctx.beginPath(); ctx.arc(e, y, 9, 0, 7); ctx.arc(G.W - e, y, 9, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#6b4426'; rrect(G.W / 2 - 90, G.H - e - 16, 180, 32, 8); ctx.fill();
    ctx.fillStyle = '#d9b25e'; ctx.beginPath(); ctx.arc(G.W / 2 - 70, G.H - e, 5, 0, 7); ctx.arc(G.W / 2 + 70, G.H - e, 5, 0, 7); ctx.fill();
  }

  function path(x1, y1, x2, y2, w) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(40,26,16,0.35)'; ctx.lineWidth = w + 16;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = '#c7ae90'; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,224,0.28)'; ctx.lineWidth = Math.max(6, w - 34);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  function paths() {
    path(G.fountain.x, G.fountain.y, 760, 1200, 86);
    path(G.fountain.x, G.fountain.y, 2040, 540, 86);
    path(G.fountain.x, G.fountain.y, G.fountain.x, 70, 86);
    path(G.fountain.x, G.fountain.y, G.fountain.x, G.H - 40, 96);
  }

  function plaza() {
    const f = G.fountain, r = 310;
    ctx.fillStyle = 'rgba(30,20,10,0.28)'; ctx.beginPath(); ctx.arc(f.x, f.y, r + 8, 0, 7); ctx.fill();
    const g = ctx.createRadialGradient(f.x - 80, f.y - 90, 30, f.x, f.y, r);
    g.addColorStop(0, '#e6d4b8'); g.addColorStop(0.7, '#cdb596'); g.addColorStop(1, '#a98f72');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(90,65,45,0.5)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,245,225,0.35)'; ctx.lineWidth = 4;
    [r - 44, r - 120, r - 200].forEach(rad => { ctx.beginPath(); ctx.arc(f.x, f.y, rad, 0, 7); ctx.stroke(); });
    ctx.strokeStyle = 'rgba(110,80,55,0.28)'; ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * 112, f.y + Math.sin(a) * 112);
      ctx.lineTo(f.x + Math.cos(a) * (r - 6), f.y + Math.sin(a) * (r - 6)); ctx.stroke();
    }
  }

  function pond(ts) {
    const p = G.pond;
    ctx.fillStyle = 'rgba(20,14,8,0.25)'; ctx.beginPath(); ctx.arc(p.x + 4, p.y + 10, p.r + 22, 0, 7); ctx.fill();
    ctx.fillStyle = '#b3a086'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 18, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9b69c'; ctx.beginPath(); ctx.arc(p.x - 3, p.y - 4, p.r + 10, 0, 7); ctx.fill();
    const g = ctx.createRadialGradient(p.x - 50, p.y - 60, 10, p.x, p.y, p.r);
    g.addColorStop(0, '#7fd4e6'); g.addColorStop(0.55, '#3d9cb8'); g.addColorStop(1, '#1b5c76');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    [[-70, -40, 22], [50, -80, 16], [80, 40, 24], [-30, 70, 18], [-100, 30, 14]].forEach(([dx, dy, r], i) => {
      ctx.fillStyle = i % 2 ? '#3f9a57' : '#4fae66';
      ctx.beginPath(); ctx.arc(p.x + dx, p.y + dy, r, 0.25, Math.PI * 2 - 0.1); ctx.lineTo(p.x + dx, p.y + dy); ctx.fill();
    });
    ctx.fillStyle = '#ffb3cf';
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      ctx.beginPath(); ctx.ellipse(p.x - 62 + Math.cos(a) * 6, p.y - 34 + Math.sin(a) * 6, 4.5, 2.6, a, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#ffe28a'; ctx.beginPath(); ctx.arc(p.x - 62, p.y - 34, 2.6, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rad = 60 + i * 44 + Math.sin(ts / 600 + i) * 5;
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0.4 + i, 1.7 + i); ctx.stroke();
    }
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    [[p.x + 150, p.y + 100], [p.x + 165, p.y + 110], [p.x + 140, p.y - 130], [p.x - 160, p.y - 90]].forEach(([sx, sy]) => {
      ctx.strokeStyle = '#2e6b3c';
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 4, sy - 22); ctx.stroke();
      ctx.fillStyle = '#6b4a2a'; ctx.beginPath(); ctx.ellipse(sx + 4, sy - 26, 3, 7, 0, 0, 7); ctx.fill();
    });
    [[-150, 150, 16], [170, -60, 13], [-120, -160, 12], [60, 175, 15]].forEach(([dx, dy, r]) => {
      ctx.fillStyle = '#9d9384'; ctx.beginPath(); ctx.arc(p.x + dx, p.y + dy, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#b9b0a0'; ctx.beginPath(); ctx.arc(p.x + dx - r * 0.25, p.y + dy - r * 0.3, r * 0.6, 0, 7); ctx.fill();
    });
  }

  function fountain(ts) {
    const f = G.fountain, r = 96;
    ctx.fillStyle = 'rgba(20,12,8,0.35)'; ctx.beginPath(); ctx.arc(f.x + 4, f.y + 10, r + 10, 0, 7); ctx.fill();
    const stone = ctx.createRadialGradient(f.x - 30, f.y - 40, 10, f.x, f.y, r + 10);
    stone.addColorStop(0, '#efe4d2'); stone.addColorStop(1, '#b7a48c');
    ctx.fillStyle = stone; ctx.beginPath(); ctx.arc(f.x, f.y, r + 10, 0, 7); ctx.fill();
    const w = ctx.createRadialGradient(f.x - 20, f.y - 25, 6, f.x, f.y, r);
    w.addColorStop(0, '#8fdcf0'); w.addColorStop(0.6, '#3f9cba'); w.addColorStop(1, '#1f637d');
    ctx.fillStyle = w; ctx.beginPath(); ctx.arc(f.x, f.y, r - 12, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rad = 34 + i * 20 + Math.sin(ts / 500 + i) * 4;
      ctx.beginPath(); ctx.arc(f.x, f.y, rad, 0.2 + i, 2.2 + i); ctx.stroke();
    }
    ctx.fillStyle = '#d9cbb6'; ctx.beginPath(); ctx.arc(f.x, f.y, 22, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2e7d4'; ctx.beginPath(); ctx.arc(f.x - 4, f.y - 5, 12, 0, 7); ctx.fill();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + ts / 700;
      const rr2 = 20 + Math.abs(Math.sin(ts / 420 + i)) * 30;
      ctx.fillStyle = 'rgba(220,248,255,0.75)';
      ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * rr2, f.y + Math.sin(a) * rr2, 2.6, 0, 7); ctx.fill();
    }
  }

  function gazebo(ts) {
    const z = G.gazebo, cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    ctx.fillStyle = 'rgba(20,12,8,0.32)';
    rrect(z.x - 8, z.y - 4, z.w + 16, z.h + 20, 26); ctx.fill();
    const deck = ctx.createLinearGradient(z.x, z.y, z.x, z.y + z.h);
    deck.addColorStop(0, '#b9814c'); deck.addColorStop(1, '#8a5a33');
    ctx.fillStyle = deck; rrect(z.x, z.y, z.w, z.h, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(60,35,18,0.45)'; ctx.lineWidth = 3;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(z.x + 12, z.y + (z.h / 6) * i); ctx.lineTo(z.x + z.w - 12, z.y + (z.h / 6) * i); ctx.stroke(); }
    const roof = ctx.createRadialGradient(cx - 40, cy - 50, 20, cx, cy, 210);
    roof.addColorStop(0, '#b5324c'); roof.addColorStop(0.6, '#8a1f36'); roof.addColorStop(1, '#5c1022');
    ctx.fillStyle = roof; ctx.beginPath(); ctx.arc(cx, cy, 190, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,220,0.22)'; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 186, cy + Math.sin(a) * 186); ctx.stroke();
    }
    ctx.strokeStyle = '#e6b450'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, 188, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 7); ctx.fill();
    const pulse = 0.65 + 0.35 * Math.sin(ts / 450);
    const gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, 60);
    gl.addColorStop(0, 'rgba(255,214,120,' + (0.5 * pulse) + ')'); gl.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(cx, cy, 60, 0, 7); ctx.fill();
  }

  function hedges() {
    G.hedges.forEach(h => {
      ctx.fillStyle = 'rgba(10,20,10,0.3)';
      rrect(h.x + 5, h.y + 9, h.w, h.h, h.r); ctx.fill();
      const g = ctx.createLinearGradient(h.x, h.y, h.x, h.y + h.h);
      g.addColorStop(0, '#4a9760'); g.addColorStop(0.5, '#357a4b'); g.addColorStop(1, '#235a36');
      ctx.fillStyle = g; rrect(h.x, h.y, h.w, h.h, h.r); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      rrect(h.x + 7, h.y + 6, h.w - 14, Math.min(18, h.h / 2.4), 9); ctx.fill();
      ctx.fillStyle = 'rgba(20,55,30,0.35)';
      const n = Math.max(3, Math.round(Math.max(h.w, h.h) / 34));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        if (h.w > h.h) {
          ctx.beginPath(); ctx.arc(h.x + 14 + t * (h.w - 28), h.y + 16, 4, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.arc(h.x + 14 + t * (h.w - 28), h.y + h.h - 16, 4, 0, 7); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(h.x + 16, h.y + 14 + t * (h.h - 28), 4, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.arc(h.x + h.w - 16, h.y + 14 + t * (h.h - 28), 4, 0, 7); ctx.fill();
        }
      }
    });
  }

  function trees() {
    G.trees.forEach(t => {
      const s = t.s || 1;
      ctx.fillStyle = 'rgba(10,16,8,0.32)';
      ctx.beginPath(); ctx.ellipse(t.x + 10 * s, t.y + 14 * s, 46 * s, 20 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5d3c24'; ctx.beginPath(); ctx.arc(t.x, t.y, 20 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a5232'; ctx.beginPath(); ctx.arc(t.x - 5 * s, t.y - 6 * s, 11 * s, 0, 7); ctx.fill();
      [[-18, -10, 34, '#2f6f45'], [18, -8, 32, '#367a4c'], [0, -30, 36, '#3c8754'], [-6, -24, 22, '#4fa267']].forEach(([dx, dy, r, col]) => {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(t.x + dx * s, t.y + dy * s, r * s, 0, 7); ctx.fill();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath(); ctx.arc(t.x - 12 * s, t.y - 36 * s, 13 * s, 0, 7); ctx.fill();
    });
  }

  function lanterns(ts) {
    G.lanterns.forEach((l, i) => {
      const pulse = 0.7 + 0.3 * Math.sin(ts / 380 + i * 1.7);
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 52);
      g.addColorStop(0, 'rgba(255,200,110,' + (0.42 * pulse) + ')');
      g.addColorStop(1, 'rgba(255,200,110,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(l.x, l.y, 52, 0, 7); ctx.fill();
      ctx.fillStyle = '#3b2a1c'; ctx.beginPath(); ctx.arc(l.x, l.y, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe3a0'; ctx.beginPath(); ctx.arc(l.x, l.y, 5.5, 0, 7); ctx.fill();
    });
  }

  function benches() {
    G.benches.forEach(b => {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a || 0);
      ctx.fillStyle = 'rgba(10,8,4,0.3)'; rrect(-38, -8, 80, 28, 10); ctx.fill();
      ctx.fillStyle = '#7a4a2a'; rrect(-40, -14, 80, 12, 5); ctx.fill();
      ctx.fillStyle = '#8f5a35'; rrect(-40, -2, 80, 12, 5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; rrect(-36, -12, 72, 4, 2); ctx.fill();
      ctx.restore();
    });
  }

  function flowers(ts) {
    G.flowers.forEach((f, i) => {
      const s = f.s || 1;
      ctx.fillStyle = 'rgba(20,60,35,0.55)';
      ctx.beginPath(); ctx.arc(f.x + 4, f.y + 3, 9 * s, 0, 7); ctx.fill();
      const sway = Math.sin(ts / 900 + i) * 1.2;
      ctx.fillStyle = f.c;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + i;
        ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 5.2 * s + sway, f.y + Math.sin(a) * 5.2 * s, 3.6 * s, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(f.x + sway, f.y, 2.5 * s, 0, 7); ctx.fill();
    });
  }

  function fireflies(ts) {
    for (let i = 0; i < 16; i++) {
      const x = 160 + ((i * 397) % (G.W - 320)) + Math.sin(ts / 1400 + i * 2.1) * 70;
      const y = 160 + ((i * 251) % (G.H - 320)) + Math.cos(ts / 1700 + i * 1.3) * 60;
      const a = 0.35 + 0.35 * Math.sin(ts / 520 + i * 1.9);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 12);
      g.addColorStop(0, 'rgba(255,240,160,' + a + ')');
      g.addColorStop(1, 'rgba(255,240,160,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
    }
  }

  function drawWorld(ts) {
    grass();
    fence();
    paths();
    plaza();
    pond(ts);
    gazebo(ts);
    hedges();
    benches();
    flowers(ts);
    lanterns(ts);
    trees();
    fountain(ts);
    fireflies(ts);
  }

  function drawPlayers(ts) {
    if (!room) return;
    const list = (room.players || []).filter(p => pos[p.id]);
    list.sort((a, b) => pos[a.id].y - pos[b.id].y);
    list.forEach(p => {
      const cur = pos[p.id];
      if (!cur) return;
      const isMe = p.id === meId;
      const eq = p.equipped || {};
      const girl = p.gender !== 'e';
      if (isMe) {
        ctx.strokeStyle = 'rgba(255,214,90,0.75)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(cur.x, cur.y + 4, 24, 9, 0, 0, Math.PI * 2); ctx.stroke();
      }
      F.drawChar(ctx, {
        x: cur.x, y: cur.y,
        body: girl ? '#ff7fb0' : '#58a6ff',
        head: skinColor(eq.skin),
        hair: eq.hair || 'hair_short',
        shoes: SHOE[eq.shoes] || '#3b3b44',
        walk: walk[p.id] || 0, moving: !!moving[p.id], t: ts
      });
      const label = ((p.name || '?') + (isMe ? ' (' + t('you') + ')' : '')).slice(0, 22);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(label).width + 16;
      if (p.id === room.hostId) drawIco('crown', cur.x - w / 2 - 9, cur.y - 94, 16);
      ctx.fillStyle = isMe ? 'rgba(255,214,90,0.95)' : 'rgba(18,12,30,0.82)';
      rrect(cur.x - w / 2, cur.y - 104, w, 21, 10); ctx.fill();
      ctx.fillStyle = isMe ? '#2a1a00' : '#ffffff';
      ctx.fillText(label, cur.x, cur.y - 93);
    });
  }

  function draw(ts) {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#12261c';
    ctx.fillRect(0, 0, W, H);
    const scale = Math.max(0.62, Math.min(1.45, Math.min(W / 640, H / 620)));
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
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(6,3,10,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  /* ---------- döngü ---------- */
  function frame(ts) {
    if (!running) return;
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (room && !room.playing) {
      const k = Math.min(1, dt * 16);
      (room.players || []).forEach(p => {
        const cur = pos[p.id];
        if (!cur || p.id === meId) return;
        const d = Math.hypot(cur.tx - cur.x, cur.ty - cur.y);
        moving[p.id] = d > 1.2;
        cur.x += (cur.tx - cur.x) * k;
        cur.y += (cur.ty - cur.y) * k;
        if (moving[p.id]) walk[p.id] = (walk[p.id] || 0) + dt * 13;
      });
      const my = pos[meId];
      if (my) {
        const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        if (dx || dy) {
          const l = Math.hypot(dx, dy) || 1;
          const nx = my.x + (dx / l) * 210 * dt, ny = my.y + (dy / l) * 210 * dt;
          if (!hitsWall(nx, my.y, 13)) my.x = nx;
          if (!hitsWall(my.x, ny, 13)) my.y = ny;
        }
        my.x += (my.tx - my.x) * Math.min(1, dt * 5);
        my.y += (my.ty - my.y) * Math.min(1, dt * 5);
        moving[meId] = !!(dx || dy) || Math.hypot(my.tx - my.x, my.ty - my.y) > 2.5;
        if (moving[meId]) walk[meId] = (walk[meId] || 0) + dt * 13;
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
      if (!cur || Math.hypot(p.x - cur.tx, p.y - cur.ty) > 420) pos[p.id] = { x: p.x, y: p.y, tx: p.x, ty: p.y };
      else { cur.tx = p.x; cur.ty = p.y; }
    });
    Object.keys(pos).forEach(id => { if (!seen.has(id)) delete pos[id]; });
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
    }
    const joy = document.getElementById('gardenJoy');
    gKnob = document.getElementById('gardenKnob');
    gJoy = joy;
    if (!joy || joy._gBound) return;
    joy._gBound = true;
    const DEAD = 0.26;
    const moveJoy = (e) => {
      const r = joy.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy);
      const max = r.width * 0.32;
      const k = dist ? Math.min(1, dist / max) : 0;
      const nx = dist ? dx / dist : 0, ny = dist ? dy / dist : 0;
      if (gKnob) gKnob.style.transform = 'translate(' + (nx * k * max).toFixed(1) + 'px,' + (ny * k * max).toFixed(1) + 'px)';
      const vx = nx * k, vy = ny * k;
      const up = vy < -DEAD, down = vy > DEAD, left = vx < -DEAD, right = vx > DEAD;
      if (up !== keys.up || down !== keys.down || left !== keys.left || right !== keys.right) {
        keys.up = up; keys.down = down; keys.left = left; keys.right = right;
        sendInput();
      }
    };
    joy.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      gJoyId = e.pointerId;
      try { joy.setPointerCapture(gJoyId); } catch (err) { /* yok */ }
      moveJoy(e);
    });
    joy.addEventListener('pointermove', (e) => { if (gJoyId !== e.pointerId) return; e.preventDefault(); moveJoy(e); });
    const end = (e) => { if (gJoyId !== null && e.pointerId === gJoyId) resetKeys(); };
    joy.addEventListener('pointerup', end);
    joy.addEventListener('pointercancel', end);
    joy.addEventListener('lostpointercapture', end);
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
    if (!running) { running = true; lastTs = 0; raf = requestAnimationFrame(frame); }
  };

  F.hideGarden = () => {
    stopLoop();
    room = null;
    pos = {}; walk = {}; moving = {};
    canvas = null; ctx = null;
  };

  F.updateGardenRoom = (r) => {
    if (!r) return;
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
