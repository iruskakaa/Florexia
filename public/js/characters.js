/* Florexia - ortak karakter çizimi (parlak 3B görünümlü görseller, şapkasız) */
(function () {
  const F = window.F;
  // 3B görünümlü karakter görselleri (yeşil fondan kesilmiş PNG)
  const SPRITES = {};
  const SPRITE_H = 98;
  function loadSprite(name) {
    if (!SPRITES[name]) {
      const im = new Image();
      im.src = '/img/chars/' + name + '.png?v=1';
      SPRITES[name] = im;
    }
    return SPRITES[name];
  }
  const BASE_NAME = 'c_base';
  loadSprite(BASE_NAME);
  const DEFAULT_COLOR = '#9c1730';
  const tinted = {};
  // Beyaz parlak modeli istenen renge boyar (gölge ve ışık korunur)
  function tintedChar(color) {
    color = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : DEFAULT_COLOR;
    if (tinted[color]) return tinted[color];
    const base = loadSprite(BASE_NAME);
    if (!base.complete || !base.naturalWidth) return null;
    const cv = document.createElement('canvas'); cv.width = base.naturalWidth; cv.height = base.naturalHeight;
    const x = cv.getContext('2d');
    x.drawImage(base, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, cv.width, cv.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(base, 0, 0);
    x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.45; x.drawImage(base, 0, 0);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    tinted[color] = cv;
    return cv;
  }

  function hex(c) {
    c = String(c || '#000000').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    return [parseInt(c.slice(0, 2), 16) || 0, parseInt(c.slice(2, 4), 16) || 0, parseInt(c.slice(4, 6), 16) || 0];
  }
  function mix(c, target, t) {
    const a = hex(c);
    return 'rgb(' + Math.round(a[0] + (target[0] - a[0]) * t) + ',' + Math.round(a[1] + (target[1] - a[1]) * t) + ',' + Math.round(a[2] + (target[2] - a[2]) * t) + ')';
  }
  function rgba(c, a) {
    const h = hex(c);
    return 'rgba(' + h[0] + ',' + h[1] + ',' + h[2] + ',' + a + ')';
  }
  const lighten = (c, t) => mix(c, [255, 255, 255], t);
  const darken = (c, t) => mix(c, [0, 0, 0], t);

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

  function capsule(c, x1, y1, x2, y2, w) {
    const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1;
    const a = Math.atan2(dy, dx) + Math.PI / 2;
    const ox = Math.cos(a) * w / 2, oy = Math.sin(a) * w / 2;
    c.beginPath();
    c.moveTo(x1 + ox, y1 + oy);
    c.lineTo(x2 + ox, y2 + oy);
    c.arc(x2, y2, w / 2, a, a + Math.PI, true);
    c.lineTo(x1 - ox, y1 - oy);
    c.arc(x1, y1, w / 2, a + Math.PI, a + Math.PI * 2, true);
    c.closePath();
  }

  /* parlak 3B gövde: yukarıdan ışık, kenarda hafif yansıma */
  function glossFill(c, path, base, cx, cy, r, opts) {
    c.save();
    path();
    c.clip();
    const g = c.createRadialGradient(cx, cy, 1, cx + r * 0.18, cy + r * 0.24, r);
    g.addColorStop(0, lighten(base, 0.62));
    g.addColorStop(0.32, lighten(base, 0.16));
    g.addColorStop(0.66, base);
    g.addColorStop(1, darken(base, 0.42));
    c.fillStyle = g;
    c.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
    // alt kenar sıcak yansıma (bounce light)
    const b = c.createRadialGradient(cx + r * 0.35, cy + r * 0.95, 1, cx + r * 0.2, cy + r * 0.6, r * 0.9);
    b.addColorStop(0, 'rgba(255,235,210,0.28)');
    b.addColorStop(1, 'rgba(255,235,210,0)');
    c.fillStyle = b;
    c.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
    if (!opts || opts.spec !== false) {
      // ana parlama
      c.fillStyle = 'rgba(255,255,255,0.62)';
      c.beginPath(); c.ellipse(cx - r * 0.22, cy - r * 0.36, r * 0.2, r * 0.12, -0.55, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.5)';
      c.beginPath(); c.arc(cx - r * 0.34, cy - r * 0.46, r * 0.055, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function drawHair(c, hair, beanTop) {
    const top = beanTop; // gövdenin üst yüksekliği
    if (!hair || hair === 'hair_none') return;
    const col = '#3a2418', hi = 'rgba(255,200,150,0.35)';
    c.save();
    if (hair === 'hair_long') {
      // arkada kalan uzun saç
      c.fillStyle = col;
      rr(c, -27, top + 4, 9, 46, 4.5); c.fill();
      rr(c, 18, top + 4, 9, 46, 4.5); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.22)';
      rr(c, -27, top + 34, 9, 16, 4.5); c.fill();
      rr(c, 18, top + 34, 9, 16, 4.5); c.fill();
    }
    // üstteki saç kapağı (şapka yok)
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(0, top + 2, 26, 16, 0, Math.PI, Math.PI * 2);
    c.quadraticCurveTo(21, top + 11, 10, top + 4);
    c.quadraticCurveTo(0, top + 9, -11, top + 3);
    c.quadraticCurveTo(-21, top + 10, -26, top + 2);
    c.closePath(); c.fill();
    c.fillStyle = hi;
    c.beginPath(); c.ellipse(-10, top - 7, 12, 4.5, -0.35, 0, Math.PI * 2); c.fill();
    if (hair === 'hair_bun') {
      c.fillStyle = col; c.beginPath(); c.arc(0, top - 15, 9, 0, Math.PI * 2); c.fill();
      c.fillStyle = hi; c.beginPath(); c.ellipse(-3, top - 18, 4.5, 2.4, -0.4, 0, Math.PI * 2); c.fill();
    } else if (hair === 'hair_spiky') {
      c.fillStyle = col;
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.moveTo(i * 8 - 5.5, top - 4); c.lineTo(i * 8, top - 16); c.lineTo(i * 8 + 5.5, top - 4);
        c.closePath(); c.fill();
      }
    } else if (hair === 'hair_mohawk') {
      c.fillStyle = col; rr(c, -5.5, top - 22, 11, 26, 5.5); c.fill();
      c.fillStyle = hi; rr(c, -3, top - 19, 3, 13, 1.5); c.fill();
    } else if (hair === 'hair_twin') {
      c.fillStyle = col;
      c.beginPath(); c.arc(-24, top + 6, 9, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(24, top + 6, 9, 0, Math.PI * 2); c.fill();
      c.fillStyle = hi;
      c.beginPath(); c.arc(-26, top + 5, 3, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(20, top + 5, 3, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function drawVector(c, o) {
    const dead = !!o.dead;
    const body = dead ? '#cfd4ea' : (o.body || '#ff7fb0');
    const head = dead ? '#e4e8f6' : (o.head || '#ffe0bd');
    const shoes = dead ? '#aeb4cf' : (o.shoes || '#3b3b44');
    const hair = dead ? null : o.hair;
    const t = o.t || 0;
    const moving = !!o.moving;
    const walk = o.walk || 0;
    const bob = moving ? -Math.abs(Math.sin(walk * 2)) * 2.4 : Math.sin(t / 800) * 0.8;
    const swing = moving ? Math.sin(walk * 2) * 4 : 0;
    const TOP = -86; // gövde üstü

    c.save();
    c.translate(o.x, o.y);
    if (o.scale) c.scale(o.scale, o.scale);
    if (dead) c.globalAlpha *= 0.62;

    // yumuşak gölge
    let sg = c.createRadialGradient(2, 4, 2, 2, 4, 30);
    sg.addColorStop(0, 'rgba(0,0,0,0.42)');
    sg.addColorStop(0.6, 'rgba(0,0,0,0.2)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = sg;
    c.save(); c.translate(0, 3); c.scale(1, 0.32); c.beginPath(); c.arc(2, 0, 30, 0, Math.PI * 2); c.fill(); c.restore();

    c.translate(0, bob);

    // --- bacaklar (kısa, tombul) ---
    const legCol = darken(body, 0.18);
    c.save(); c.translate(-11 + swing * 0.45, -20); c.rotate(moving ? swing * 0.02 : 0);
    capsule(c, 0, 0, 0, 16, 14);
    let lg = c.createLinearGradient(-7, 0, 7, 0);
    lg.addColorStop(0, lighten(legCol, 0.3)); lg.addColorStop(0.55, legCol); lg.addColorStop(1, darken(legCol, 0.35));
    c.fillStyle = lg; c.fill();
    // ayakkabı
    c.fillStyle = shoes;
    c.beginPath(); c.ellipse(-1, 20, 10.5, 7, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.ellipse(-4, 17.5, 4.5, 2.2, -0.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.beginPath(); c.ellipse(-1, 23.5, 9.5, 3.2, 0, 0, Math.PI * 2); c.fill();
    c.restore();

    c.save(); c.translate(11 - swing * 0.45, -20); c.rotate(moving ? -swing * 0.02 : 0);
    capsule(c, 0, 0, 0, 16, 14);
    lg = c.createLinearGradient(-7, 0, 7, 0);
    lg.addColorStop(0, lighten(legCol, 0.3)); lg.addColorStop(0.55, legCol); lg.addColorStop(1, darken(legCol, 0.35));
    c.fillStyle = lg; c.fill();
    c.fillStyle = shoes;
    c.beginPath(); c.ellipse(1, 20, 10.5, 7, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.ellipse(-2, 17.5, 4.5, 2.2, -0.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.beginPath(); c.ellipse(1, 23.5, 9.5, 3.2, 0, 0, Math.PI * 2); c.fill();
    c.restore();

    // --- kollar (gövdenin arkasında başlar, yanda biter) ---
    const armCol = body;
    [-1, 1].forEach(side => {
      const ax = side * 24, ay = -64;
      const ex = side * 33, ey = -40 + (moving ? side * swing * 0.9 : 0);
      c.save();
      capsule(c, ax, ay, ex, ey, 13);
      const ag = c.createLinearGradient(ex - 7, ey - 7, ex + 7, ey + 7);
      ag.addColorStop(0, lighten(armCol, 0.5)); ag.addColorStop(0.5, armCol); ag.addColorStop(1, darken(armCol, 0.3));
      c.fillStyle = ag; c.fill();
      // el
      const hg = c.createRadialGradient(ex - 2, ey - 2, 1, ex, ey + 1, 9);
      hg.addColorStop(0, lighten(head, 0.5)); hg.addColorStop(0.6, head); hg.addColorStop(1, darken(head, 0.35));
      c.fillStyle = hg; c.beginPath(); c.arc(ex + side * 1.5, ey + 5, 7.2, 0, Math.PI * 2); c.fill();
      c.restore();
    });

    // --- gövde: tek parça parlak fasulye ---
    const bean = () => rr(c, -25, TOP, 50, 72, 25);
    glossFill(c, bean, body, -10, -70, 76);
    // gövde alt kısmında yumuşak gölge
    c.save(); bean(); c.clip();
    const gs = c.createLinearGradient(0, -30, 0, -10);
    gs.addColorStop(0, 'rgba(0,0,0,0)'); gs.addColorStop(1, 'rgba(0,0,0,0.34)');
    c.fillStyle = gs; c.fillRect(-30, -32, 60, 24);
    // sağ kenar ince ışık çizgisi (rim)
    c.strokeStyle = 'rgba(255,255,255,0.30)'; c.lineWidth = 3.5;
    c.beginPath(); c.ellipse(2, -50, 22.5, 34, 0.05, -0.55, 0.75); c.stroke();
    c.restore();
    // gövde sınırı (ince koyu kenar, 3B derinlik)
    c.strokeStyle = rgba(body, 0.55); c.lineWidth = 1.4; bean(); c.stroke();

    // --- yüz ---
    if (dead) {
      c.strokeStyle = '#7f84a8'; c.lineWidth = 2.4; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-10, -64); c.lineTo(-3, -56); c.moveTo(-3, -64); c.lineTo(-10, -56);
      c.moveTo(3, -64); c.lineTo(10, -56); c.moveTo(10, -64); c.lineTo(3, -56);
      c.stroke();
    } else {
      // yüz plakası (ten rengi) - gövdeye gömülü gibi
      const face = () => { c.beginPath(); c.ellipse(0, -60.5, 20.5, 18.5, 0, 0, Math.PI * 2); };
      c.save();
      face(); c.clip();
      // plaka gölgesi (gövdeden gelen)
      const fg = c.createRadialGradient(-5, -68, 2, 0, -60.5, 24);
      fg.addColorStop(0, lighten(head, 0.5)); fg.addColorStop(0.55, head); fg.addColorStop(1, darken(head, 0.28));
      c.fillStyle = fg; c.fillRect(-22, -82, 44, 44);
      // üst iç gölge (plaka çukuru)
      const fs = c.createLinearGradient(0, -79, 0, -67);
      fs.addColorStop(0, 'rgba(0,0,0,0.30)'); fs.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = fs; c.fillRect(-22, -82, 44, 20);
      c.restore();

      // gözler: büyük, parlak, koyu
      [-1, 1].forEach(side => {
        const ex = side * 8, ey = -61.5;
        const look = moving ? Math.sin(walk * 0.5) * 0.6 : 0;
        const eg = c.createRadialGradient(ex - 1.6 + look, ey - 2.4, 0.5, ex + look, ey, 7);
        eg.addColorStop(0, '#4a3a55'); eg.addColorStop(0.5, '#231a2e'); eg.addColorStop(1, '#120c18');
        c.fillStyle = eg;
        c.beginPath(); c.ellipse(ex + look, ey, 5.1, 6.5, 0, 0, Math.PI * 2); c.fill();
        // ana ışık
        c.fillStyle = 'rgba(255,255,255,0.95)';
        c.beginPath(); c.ellipse(ex - 1.8 + look, ey - 2.7, 1.9, 2.3, -0.4, 0, Math.PI * 2); c.fill();
        // alt küçük yansıma
        c.fillStyle = 'rgba(200,225,255,0.55)';
        c.beginPath(); c.arc(ex + 1.7 + look, ey + 2.9, 1, 0, Math.PI * 2); c.fill();
      });
      // ağız (küçük, sakin gülümseme)
      c.strokeStyle = 'rgba(70,30,40,0.75)'; c.lineWidth = 1.9; c.lineCap = 'round';
      c.beginPath(); c.arc(0, -52, 4, 0.16 * Math.PI, 0.84 * Math.PI); c.stroke();
      // yanaklar
      c.fillStyle = 'rgba(255,120,140,0.22)';
      c.beginPath(); c.ellipse(-14, -54, 3.8, 2.5, 0, 0, Math.PI * 2); c.ellipse(14, -54, 3.8, 2.5, 0, 0, Math.PI * 2); c.fill();
    }

    // --- saç (şapka yok) ---
    drawHair(c, hair, TOP + 8);

    // --- silah ---
    if (o.weapon && !dead) {
      c.fillStyle = o.weapon.color || '#2b2b33';
      if (o.weapon.type === 'knife') {
        c.beginPath(); c.moveTo(30, -46); c.lineTo(52, -56); c.lineTo(53, -51); c.lineTo(32, -41); c.closePath(); c.fill();
        c.fillStyle = 'rgba(20,10,25,0.75)'; rr(c, 26, -45, 9, 6, 2.5); c.fill();
      } else {
        rr(c, 28, -52, 20, 8, 3.5); c.fill();
        rr(c, 30, -46, 6.5, 11, 2.5); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.25)'; rr(c, 30, -51, 16, 2.2, 1.1); c.fill();
      }
    }
    c.restore();
  }

  /* Ana çizim: önce 3B görünümlü görsel, yüklenmediyse vektör çizim */
  F.drawChar = function (c, o) {
    const dead = !!o.dead;
    const im = tintedChar(o.body);
    if (im) {
      const H = o.height || SPRITE_H, sc = H / im.height, w = im.width * sc;
      const t = o.t || 0, moving = !!o.moving, walk = o.walk || 0;
      const bob = moving ? -Math.abs(Math.sin(walk * 2)) * 3 : Math.sin(t / 800) * 0.9;
      const lean = moving ? Math.sin(walk * 2) * 0.05 : 0;
      c.save();
      c.translate(o.x, o.y);
      if (o.scale) c.scale(o.scale, o.scale);
      // ayak altı yumuşak gölge
      c.save(); c.translate(2, 3); c.scale(1, 0.3);
      const sg = c.createRadialGradient(0, 0, 1, 0, 0, w * 0.52);
      sg.addColorStop(0, 'rgba(0,0,0,0.46)'); sg.addColorStop(0.6, 'rgba(0,0,0,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = sg; c.beginPath(); c.arc(0, 0, w * 0.52, 0, Math.PI * 2); c.fill();
      c.restore();
      c.translate(0, bob);
      c.rotate(lean);
      if (dead) {
        c.globalAlpha *= 0.55;
        if ('filter' in c) c.filter = 'grayscale(1) brightness(1.6)';
      }
      c.drawImage(im, -w / 2, -H + 1, w, H);
      if ('filter' in c) c.filter = 'none';
      // elde silah
      if (o.weapon && !dead) {
        const hx = w * 0.33, hy = -H * 0.4;
        c.fillStyle = o.weapon.color || '#2b2b33';
        if (o.weapon.type === 'knife') {
          c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 22, hy - 9); c.lineTo(hx + 23, hy - 4); c.lineTo(hx + 2, hy + 5); c.closePath(); c.fill();
          c.fillStyle = 'rgba(20,10,25,0.75)'; rr(c, hx - 4, hy - 1, 9, 6, 2.5); c.fill();
        } else {
          rr(c, hx - 2, hy - 7, 20, 8, 3.5); c.fill();
          rr(c, hx, hy - 1, 6.5, 11, 2.5); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.25)'; rr(c, hx, hy - 6, 16, 2.2, 1.1); c.fill();
        }
      }
      c.restore();
      return;
    }
    drawVector(c, o);
  };
})();
