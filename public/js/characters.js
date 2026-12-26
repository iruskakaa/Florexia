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

  /* Şapka: kafanın üstüne oturur (baseY = baş üstü, yukarısı negatif) */
  function drawHat(c, hat, baseY, body, skin, sc) {
    if (!hat || hat === 'hat_none') return;
    c.save();
    c.translate(0, baseY);
    if (sc && sc !== 1) c.scale(sc, sc);
    const col = body || '#9c1730';
    const hi = 'rgba(255,255,255,0.35)';
    if (hat === 'hat_cap') {
      c.fillStyle = darken(col, 0.32);
      c.beginPath(); c.ellipse(11, -2.5, 20, 5, 0.1, 0, Math.PI * 2); c.fill();
      const dome = () => { c.beginPath(); c.ellipse(0, -3, 19, 16, 0, Math.PI, Math.PI * 2); c.closePath(); };
      glossFill(c, dome, col, -5, -12, 26);
      c.fillStyle = hi; c.beginPath(); c.arc(0, -18.5, 2.2, 0, Math.PI * 2); c.fill();
    } else if (hat === 'hat_beanie') {
      const dome = () => { c.beginPath(); c.ellipse(0, -5, 19, 17, 0, Math.PI, Math.PI * 2); c.closePath(); };
      glossFill(c, dome, col, -5, -14, 26);
      c.fillStyle = darken(col, 0.15); rr(c, -20, -9, 40, 10, 4.5); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.2)'; rr(c, -17.5, -7.5, 35, 2, 1); c.fill();
      const pg = c.createRadialGradient(-2, -26, 1, 0, -23, 7);
      pg.addColorStop(0, lighten(skin || '#ffe0bd', 0.55)); pg.addColorStop(1, darken(skin || '#ffe0bd', 0.15));
      c.fillStyle = pg; c.beginPath(); c.arc(0, -23, 6, 0, Math.PI * 2); c.fill();
    } else if (hat === 'hat_top') {
      c.fillStyle = '#17151b';
      c.beginPath(); c.ellipse(0, -2, 25, 5.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.ellipse(0, -3.2, 21, 3.4, 0, 0, Math.PI * 2); c.fill();
      rr(c, -15, -36, 30, 35, 2.5);
      const g = c.createLinearGradient(-15, 0, 15, 0);
      g.addColorStop(0, '#3d3744'); g.addColorStop(0.45, '#211d27'); g.addColorStop(1, '#0d0b10');
      c.fillStyle = g; c.fill();
      c.fillStyle = col; rr(c, -15, -9, 30, 6, 1); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.25)'; rr(c, -13, -34, 4, 24, 2); c.fill();
    } else if (hat === 'hat_witch') {
      c.fillStyle = '#15131a';
      c.beginPath(); c.ellipse(0, -2, 28, 6, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(-15, -3); c.quadraticCurveTo(-10, -24, 5, -42); c.quadraticCurveTo(9, -22, 15, -3); c.closePath();
      const g = c.createLinearGradient(-15, 0, 15, 0);
      g.addColorStop(0, '#38323f'); g.addColorStop(0.5, '#1c1822'); g.addColorStop(1, '#0c0a0f');
      c.fillStyle = g; c.fill();
      c.fillStyle = col; rr(c, -15, -9, 30, 6, 2); c.fill();
      c.fillStyle = '#e8c15a'; rr(c, -4.5, -9, 9, 7, 1.5); c.fill();
      c.fillStyle = '#15131a'; rr(c, -2, -7, 4, 3, 0.8); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.16)'; c.beginPath(); c.ellipse(0, -3.4, 24, 3.2, 0, 0, Math.PI * 2); c.fill();
    } else if (hat === 'hat_crown') {
      const g = c.createLinearGradient(-18, -26, 18, -2);
      g.addColorStop(0, '#fff3b0'); g.addColorStop(0.45, '#e8b93a'); g.addColorStop(1, '#9a6a10');
      c.beginPath(); c.moveTo(-18, -2); c.lineTo(-19, -21); c.lineTo(-9, -12); c.lineTo(0, -26); c.lineTo(9, -12); c.lineTo(19, -21); c.lineTo(18, -2); c.closePath();
      c.fillStyle = g; c.fill();
      c.fillStyle = '#b8860b'; rr(c, -18, -8, 36, 6, 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.4)'; rr(c, -16, -21, 3, 8, 1.5); c.fill();
      c.fillStyle = '#e0355c'; c.beginPath(); c.arc(0, -4.8, 2.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#4fc3ff'; c.beginPath(); c.arc(-11, -4.8, 1.7, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(11, -4.8, 1.7, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -26, 2.4, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(-19, -21, 2, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(19, -21, 2, 0, Math.PI * 2); c.fill();
    } else if (hat === 'hat_cowboy') {
      const g = c.createLinearGradient(0, -20, 0, 0);
      g.addColorStop(0, '#8a5a33'); g.addColorStop(1, '#5a3820');
      c.fillStyle = darken('#6b4226', 0.15);
      c.beginPath(); c.ellipse(0, -2, 29, 6.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.ellipse(0, -3.3, 25, 3.4, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.moveTo(-15, -3); c.quadraticCurveTo(-16, -19, -8, -19); c.quadraticCurveTo(0, -12, 8, -19); c.quadraticCurveTo(16, -19, 15, -3); c.closePath();
      c.fillStyle = g; c.fill();
      c.fillStyle = col; rr(c, -15, -8, 30, 5, 1.5); c.fill();
    } else if (hat === 'hat_furbucket') {
      c.fillStyle = '#111116';
      c.beginPath(); c.ellipse(0, -2, 24, 5.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#0a0a0d';
      c.beginPath(); c.ellipse(0, -14, 17, 13, 0, Math.PI, Math.PI * 2); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.beginPath(); c.ellipse(-4, -16, 6, 4, -0.3, 0, Math.PI * 2); c.fill();
    } else if (hat === 'hat_earmuffs') {
      c.strokeStyle = '#1a1a1f'; c.lineWidth = 3;
      c.beginPath(); c.arc(0, -18, 18, Math.PI, 0); c.stroke();
      c.fillStyle = '#0f0f13';
      c.beginPath(); c.ellipse(-18, -4, 7, 9, 0.3, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(18, -4, 7, 9, -0.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.12)';
      c.beginPath(); c.ellipse(-18, -6, 3, 4, 0.3, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(18, -6, 3, 4, -0.3, 0, Math.PI * 2); c.fill();
    } else if (hat === 'hat_fedora') {
      c.fillStyle = '#17151b';
      c.beginPath(); c.ellipse(0, -2, 26, 5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1a1a1f';
      c.beginPath(); c.ellipse(0, -12, 16, 11, 0, Math.PI, Math.PI * 2); c.closePath(); c.fill();
      c.fillStyle = '#f5f5f5'; rr(c, -16, -9, 32, 4, 1); c.fill();
    } else if (hat === 'hat_cowboyskull') {
      c.fillStyle = '#1a1a1f';
      c.beginPath(); c.ellipse(0, -2, 29, 6.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#2a2a30';
      c.beginPath(); c.moveTo(-15, -3); c.quadraticCurveTo(-16, -19, -8, -19); c.quadraticCurveTo(0, -12, 8, -19); c.quadraticCurveTo(16, -19, 15, -3); c.closePath(); c.fill();
      c.fillStyle = '#6b4226'; rr(c, -15, -8, 30, 5, 1.5); c.fill();
      c.fillStyle = '#e8e8e8'; c.beginPath(); c.arc(0, -6, 3, 0, Math.PI * 2); c.fill();
    } else if (hat === 'hat_cowboywhite') {
      c.fillStyle = '#d9d2c2';
      c.beginPath(); c.ellipse(0, -2, 29, 6.5, 0, 0, Math.PI * 2); c.fill();
      const g2 = c.createLinearGradient(0, -20, 0, 0);
      g2.addColorStop(0, '#f0eadc'); g2.addColorStop(1, '#c9c0ae');
      c.fillStyle = g2;
      c.beginPath(); c.moveTo(-15, -3); c.quadraticCurveTo(-16, -19, -8, -19); c.quadraticCurveTo(0, -12, 8, -19); c.quadraticCurveTo(16, -19, 15, -3); c.closePath(); c.fill();
      c.fillStyle = '#6b4226'; rr(c, -15, -8, 30, 4, 1.5); c.fill();
      c.fillStyle = '#c0c0c0';
      for (let i = -12; i <= 12; i += 6) { c.beginPath(); c.arc(i, -6, 1.2, 0, Math.PI * 2); c.fill(); }
    } else if (hat === 'hat_crownrich' || hat === 'hat_crownrichman' || hat === 'hat_grandcrown') {
      const g3 = c.createLinearGradient(-18, -26, 18, -2);
      g3.addColorStop(0, '#f5f5f5'); g3.addColorStop(0.5, '#c0c0c8'); g3.addColorStop(1, '#8a8a94');
      c.beginPath(); c.moveTo(-18, -2); c.lineTo(-19, -21); c.lineTo(-9, -12); c.lineTo(0, -26); c.lineTo(9, -12); c.lineTo(19, -21); c.lineTo(18, -2); c.closePath();
      c.fillStyle = g3; c.fill();
      c.fillStyle = '#9a9aa4'; rr(c, -18, -8, 36, 6, 2); c.fill();
      c.fillStyle = '#e0355c'; c.beginPath(); c.arc(0, -4.8, 2.3, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  /* Ayakkabı stilleri: karakterin ayağına çizilir ve mağaza görselleriyle aynı renkte */
  const SHOE_STYLES = {
    shoe_none: { kind: 'basic', base: '#3b3b44', accent: '#2a2a33' },
    shoe_bunny: { kind: 'slipper', base: '#ffffff', accent: '#f2a7c3', motif: 'bunny' },
    shoe_cat_black: { kind: 'slipper', base: '#1b1b20', accent: '#ffffff', motif: 'cat' },
    shoe_skull_black: { kind: 'slipper', base: '#16161a', accent: '#e8e8e8', motif: 'skull' },
    shoe_grey_boot: { kind: 'boot', base: '#8a8d95', accent: '#5a5d64' },
    shoe_cowboy: { kind: 'cowboy', base: '#7a4a2a', accent: '#d9b56b' },
    shoe_black_heel: { kind: 'heel', base: '#111116', accent: '#2a2a33' },
    shoe_black_heelboot: { kind: 'heelboot', base: '#111116', accent: '#2a2a33' },
    shoe_white_heel: { kind: 'heel', base: '#ffffff', accent: '#e3d7dc' },
    shoe_pink_slipper: { kind: 'slipper', base: '#ffb3d1', accent: '#ffd9e8', motif: '' },
    shoe_cat_tri: { kind: 'slipper', base: '#8a5a3a', accent: '#f2e6d8', motif: 'cat3' },
    shoe_deer: { kind: 'slipper', base: '#b98a5a', accent: '#ffffff', motif: 'deer' },
    shoe_pink_bow: { kind: 'slipper', base: '#ff9cc4', accent: '#ffffff', motif: 'bow' },
    shoe_pink_heart: { kind: 'slipper', base: '#ffb6d0', accent: '#ff4d88', motif: 'heart' },
    shoe_black_boot: { kind: 'boot', base: '#141418', accent: '#2a2a33' },
    shoe_black_sneaker: { kind: 'sneaker', base: '#16161a', accent: '#ffffff' }
  };
  function shoeStyle(id) {
    if (typeof id === 'string' && id.charAt(0) === '#') return { kind: 'basic', base: id, accent: '#2a2a33' };
    return SHOE_STYLES[id] || SHOE_STYLES.shoe_none;
  }
  function drawOneShoe(c, shoeId, side, dead, scale) {
    const st = shoeStyle(shoeId);
    const base = dead ? '#aeb4cf' : st.base;
    const acc = dead ? '#cfd4ea' : st.accent;
    const s = side;
    c.save();
    if (scale && scale !== 1) c.scale(scale, scale);
    if (st.kind === 'heel' || st.kind === 'heelboot') {
      if (st.kind === 'heelboot') { c.fillStyle = base; rr(c, s * 1 - 6.5, -17, 13, 16, 4); c.fill(); }
      c.fillStyle = base;
      c.beginPath(); c.moveTo(s * 1 - 8, -5); c.quadraticCurveTo(s * 1 - 10, 2, s * 1 - 4, 4); c.lineTo(s * 1 + 6, 4); c.quadraticCurveTo(s * 1 + 11, 1, s * 1 + 5, -6); c.closePath(); c.fill();
      c.fillStyle = acc;
      c.beginPath(); c.moveTo(s * 1 - 5, 3); c.lineTo(s * 1 - 6, 11); c.lineTo(s * 1 - 3.5, 11); c.lineTo(s * 1 - 2.5, 3); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.ellipse(s * 1, -3, 4, 1.7, -0.2 * s, 0, Math.PI * 2); c.fill();
    } else if (st.kind === 'boot' || st.kind === 'cowboy') {
      c.fillStyle = base; rr(c, s * 1 - 7, -19, 14, 20, 4); c.fill();
      c.beginPath(); c.moveTo(s * 1 - 8, -3); c.lineTo(s * 1 + 8, -3); c.quadraticCurveTo(s * 1 + 13, 0, s * 1 + 11, 5); c.lineTo(s * 1 - 9, 5); c.quadraticCurveTo(s * 1 - 10, 1, s * 1 - 8, -3); c.closePath(); c.fill();
      c.fillStyle = acc; rr(c, s * 1 - 9, 4, 20, 3.4, 1.6); c.fill();
      if (st.kind === 'cowboy') {
        rr(c, s * 1 - 9, -1.5, 8, 2.2, 1); c.fill();
        rr(c, s * 1 - 6.5, -16, 13, 3, 1.2); c.fill();
      }
      c.fillStyle = 'rgba(255,255,255,0.22)'; rr(c, s * 1 - 4.5, -16, 3, 9, 1.5); c.fill();
    } else if (st.kind === 'sneaker') {
      c.fillStyle = base;
      c.beginPath(); c.moveTo(s * 1 - 10, -5); c.quadraticCurveTo(s * 1 - 10, -13, s * 1 - 3, -13); c.lineTo(s * 1 + 2, -8); c.quadraticCurveTo(s * 1 + 10, -6, s * 1 + 11, 2); c.lineTo(s * 1 - 10, 2); c.closePath(); c.fill();
      c.fillStyle = acc; rr(c, s * 1 - 10, 0.5, 22, 4.5, 2.2); c.fill();
      c.strokeStyle = acc; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(s * 1 - 1, -9); c.lineTo(s * 1 + 4, -1); c.moveTo(s * 1 + 2, -10); c.lineTo(s * 1 + 7, -2); c.stroke();
    } else if (st.kind === 'slipper') {
      c.fillStyle = base;
      c.beginPath(); c.ellipse(s * 1 + 1, 2, 12, 8.5, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(s * 1 - 1, -5, 8.5, 8, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(s * 1 - 3, -3, 4, 2, -0.4, 0, Math.PI * 2); c.fill();
      const mx = s * 1 + 4, my = 2;
      if (st.motif === 'bunny') {
        c.fillStyle = acc; c.beginPath(); c.ellipse(mx - 2.5, my - 6, 1.9, 4.2, -0.25, 0, Math.PI * 2); c.ellipse(mx + 2, my - 6, 1.9, 4.2, 0.25, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(mx, my, 3.6, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#2b2b33'; c.beginPath(); c.arc(mx - 1.3, my - 0.5, 0.65, 0, Math.PI * 2); c.arc(mx + 1.3, my - 0.5, 0.65, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ff8fb8'; c.beginPath(); c.arc(mx, my + 1.1, 0.8, 0, Math.PI * 2); c.fill();
      } else if (st.motif === 'cat' || st.motif === 'cat3') {
        c.fillStyle = st.motif === 'cat3' ? '#8a5a3a' : '#2b2b33';
        c.beginPath(); c.moveTo(mx - 4, my - 2); c.lineTo(mx - 3.4, my - 6.5); c.lineTo(mx - 1, my - 3.8); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(mx + 4, my - 2); c.lineTo(mx + 3.4, my - 6.5); c.lineTo(mx + 1, my - 3.8); c.closePath(); c.fill();
        c.fillStyle = st.motif === 'cat3' ? '#f2e6d8' : '#3a3a42'; c.beginPath(); c.arc(mx, my, 3.7, 0, Math.PI * 2); c.fill();
        if (st.motif === 'cat3') { c.fillStyle = '#222'; c.beginPath(); c.arc(mx - 1.4, my - 0.4, 0.6, 0, Math.PI * 2); c.arc(mx + 1.4, my - 0.4, 0.6, 0, Math.PI * 2); c.fill(); }
        else { c.fillStyle = '#f6e36b'; c.beginPath(); c.arc(mx - 1.4, my - 0.4, 0.7, 0, Math.PI * 2); c.arc(mx + 1.4, my - 0.4, 0.7, 0, Math.PI * 2); c.fill(); }
      } else if (st.motif === 'skull') {
        c.fillStyle = acc; c.beginPath(); c.arc(mx, my - 1, 4, 0, Math.PI * 2); c.fill();
        rr(c, mx - 2.2, my + 1, 4.4, 3, 1); c.fill();
        c.fillStyle = '#15151a'; c.beginPath(); c.arc(mx - 1.5, my - 1.2, 0.9, 0, Math.PI * 2); c.arc(mx + 1.5, my - 1.2, 0.9, 0, Math.PI * 2); c.fill();
      } else if (st.motif === 'deer') {
        c.strokeStyle = '#6b4226'; c.lineWidth = 1.3;
        c.beginPath(); c.moveTo(mx - 2.2, my - 3); c.lineTo(mx - 4, my - 7); c.moveTo(mx - 3.3, my - 5); c.lineTo(mx - 5.2, my - 5.6); c.moveTo(mx + 2.2, my - 3); c.lineTo(mx + 4, my - 7); c.moveTo(mx + 3.3, my - 5); c.lineTo(mx + 5.2, my - 5.6); c.stroke();
        c.fillStyle = acc; c.beginPath(); c.arc(mx, my, 3.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#2b2b33'; c.beginPath(); c.arc(mx - 1.3, my - 0.3, 0.65, 0, Math.PI * 2); c.arc(mx + 1.3, my - 0.3, 0.65, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#d9405a'; c.beginPath(); c.arc(mx, my + 1.4, 0.9, 0, Math.PI * 2); c.fill();
      } else if (st.motif === 'bow') {
        c.fillStyle = acc;
        c.beginPath(); c.moveTo(mx, my - 1); c.lineTo(mx - 5, my - 4); c.lineTo(mx - 5, my + 2); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(mx, my - 1); c.lineTo(mx + 5, my - 4); c.lineTo(mx + 5, my + 2); c.closePath(); c.fill();
        c.beginPath(); c.arc(mx, my - 1, 1.8, 0, Math.PI * 2); c.fill();
      } else if (st.motif === 'heart') {
        c.fillStyle = acc;
        c.beginPath(); c.moveTo(mx, my + 3); c.bezierCurveTo(mx - 6, my - 1, mx - 3.5, my - 5.5, mx, my - 2); c.bezierCurveTo(mx + 3.5, my - 5.5, mx + 6, my - 1, mx, my + 3); c.fill();
      }
    } else {
      c.fillStyle = base;
      c.beginPath(); c.ellipse(s * 1, 0, 10.5, 7, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.ellipse(s * 1 - 2, -2.5, 4.5, 2.2, -0.3, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(s * 1, 3.5, 9.5, 3.2, 0, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function drawVector(c, o) {
    const dead = !!o.dead;
    const body = dead ? '#cfd4ea' : (o.body || '#ff7fb0');
    const head = dead ? '#e4e8f6' : (o.head || '#ffe0bd');
    const shoes = o.shoes || 'shoe_none';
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
    c.save(); c.translate(-1, 20); drawOneShoe(c, shoes, -1, dead, 1); c.restore();
    c.restore();

    c.save(); c.translate(11 - swing * 0.45, -20); c.rotate(moving ? -swing * 0.02 : 0);
    capsule(c, 0, 0, 0, 16, 14);
    lg = c.createLinearGradient(-7, 0, 7, 0);
    lg.addColorStop(0, lighten(legCol, 0.3)); lg.addColorStop(0.55, legCol); lg.addColorStop(1, darken(legCol, 0.35));
    c.fillStyle = lg; c.fill();
    c.save(); c.translate(1, 20); drawOneShoe(c, shoes, 1, dead, 1); c.restore();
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

    // --- şapka (kafanın üstüne oturur) ---
    if (!dead) drawHat(c, o.hat, -80, body, head, 1);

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
      // ayakkabılar (karakterin ayaklarına oturur)
      [-1, 1].forEach(side => {
        c.save(); c.translate(side * w * 0.17, -H * 0.052); drawOneShoe(c, o.shoes || 'shoe_none', side, dead, (H / 98) * 0.95); c.restore();
      });
      if (!dead) drawHat(c, o.hat, -H * 0.82, o.body, o.head, H / 98);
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
