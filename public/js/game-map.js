/* Florexia haritaları: sunucu (çarpışma) ve istemci (çizim) aynı dosyayı kullanır */
(function (global) {
  const MAP_W = 1400, MAP_H = 900, WALL = 16, DOOR = 110;

  function wallsForRoom(r) {
    const out = [];
    const doors = r.doors || {};
    function side(sideName, horizontal, x, y, len) {
      let ps = doors[sideName];
      if (ps == null) ps = [];
      if (!Array.isArray(ps)) ps = [ps];
      const gaps = ps.map(p => [p * len - DOOR / 2, p * len + DOOR / 2]).sort((a, b) => a[0] - b[0]);
      let cur = 0;
      for (const [g0, g1] of gaps) {
        const a = Math.max(0, g0), b = Math.min(len, g1);
        if (a > cur) out.push(horizontal ? [x + cur, y, a - cur, WALL] : [x, y + cur, WALL, a - cur]);
        cur = Math.max(cur, b);
      }
      if (cur < len) out.push(horizontal ? [x + cur, y, len - cur, WALL] : [x, y + cur, WALL, len - cur]);
    }
    side('n', true, r.x, r.y, r.w);
    side('s', true, r.x, r.y + r.h - WALL, r.w);
    side('w', false, r.x, r.y + WALL, r.h - 2 * WALL);
    side('e', false, r.x + r.w - WALL, r.y + WALL, r.h - 2 * WALL);
    return out;
  }

  function buildFloor(def) {
    const walls = [
      [0, 0, MAP_W, WALL], [0, MAP_H - WALL, MAP_W, WALL],
      [0, 0, WALL, MAP_H], [MAP_W - WALL, 0, WALL, MAP_H]
    ];
    for (const r of def.rooms) walls.push(...wallsForRoom(r));
    return { ...def, walls };
  }

  const floors = [
    { // 0 - Zemin kat
      name: { tr: 'Zemin Kat', en: 'Ground Floor' },
      rooms: [
        { key: 'living', name: { tr: 'Oturma Odası', en: 'Living Room' }, x: 50, y: 70, w: 490, h: 360, color: '#f2d7b0', icon: '🛋️', doors: { e: 0.5 } },
        { key: 'kitchen', name: { tr: 'Mutfak', en: 'Kitchen' }, x: 860, y: 70, w: 490, h: 360, color: '#d8ecd0', icon: '🍳', doors: { w: 0.5 } },
        { key: 'bath', name: { tr: 'Banyo', en: 'Bathroom' }, x: 50, y: 500, w: 490, h: 330, color: '#cfe6f5', icon: '🛁', doors: { e: 0.5 } },
        { key: 'wc', name: { tr: 'Lavabo', en: 'Toilet' }, x: 860, y: 500, w: 490, h: 330, color: '#d9e9ee', icon: '🚽', doors: { w: 0.5 } },
        { key: 'hall', name: { tr: 'Koridor', en: 'Hallway' }, x: 610, y: 50, w: 180, h: 800, color: '#e8dcc8', icon: '🕯️', doors: { w: [0.29, 0.78], e: [0.29, 0.78] } }
      ],
      stairs: [{ x: 670, y: 730, w: 80, h: 70, to: 1, tx: 700, ty: 175, dir: 'up' }],
      spawns: [
        { x: 662, y: 130 }, { x: 738, y: 130 },
        { x: 662, y: 250 }, { x: 738, y: 250 },
        { x: 662, y: 370 }, { x: 738, y: 370 },
        { x: 662, y: 490 }, { x: 738, y: 490 },
        { x: 662, y: 600 }, { x: 738, y: 600 }
      ]
    },
    { // 1 - Üst kat
      name: { tr: 'Üst Kat', en: 'Upper Floor' },
      rooms: [
        { key: 'bed1', name: { tr: 'Yatak Odası 1', en: 'Bedroom 1' }, x: 50, y: 70, w: 490, h: 300, color: '#f0d6de', icon: '🛏️', doors: { e: 0.52 } },
        { key: 'bed2', name: { tr: 'Yatak Odası 2', en: 'Bedroom 2' }, x: 860, y: 70, w: 490, h: 300, color: '#d9d6f0', icon: '🛏️', doors: { w: 0.52 } },
        { key: 'bath', name: { tr: 'Banyo', en: 'Bathroom' }, x: 50, y: 350, w: 490, h: 300, color: '#cfe6f5', icon: '🛁', doors: { e: 0.5 } },
        { key: 'bed3', name: { tr: 'Yatak Odası 3', en: 'Bedroom 3' }, x: 860, y: 350, w: 490, h: 300, color: '#d6e8f0', icon: '🛏️', doors: { w: 0.5 } },
        { key: 'wc', name: { tr: 'Lavabo', en: 'Toilet' }, x: 50, y: 690, w: 490, h: 160, color: '#d9e9ee', icon: '🚽', doors: { e: 0.35 } },
        { key: 'bed4', name: { tr: 'Yatak Odası 4', en: 'Bedroom 4' }, x: 860, y: 690, w: 490, h: 160, color: '#e8e0d0', icon: '🛏️', doors: { w: 0.35 } },
        { key: 'hall', name: { tr: 'Koridor', en: 'Hallway' }, x: 610, y: 50, w: 180, h: 800, color: '#e8dcc8', icon: '🕯️', doors: { w: [0.22, 0.56, 0.86], e: [0.22, 0.56, 0.86] } }
      ],
      stairs: [
        { x: 660, y: 80, w: 80, h: 70, to: 0, tx: 640, ty: 765, dir: 'down' },
        { x: 660, y: 750, w: 80, h: 70, to: 2, tx: 730, ty: 780, dir: 'up' }
      ],
      spawns: []
    },
    { // 2 - Çatı katı
      name: { tr: 'Çatı Katı', en: 'Top Floor' },
      rooms: [
        { key: 'master', name: { tr: 'Ebeveyn Yatak Odası', en: 'Master Bedroom' }, x: 50, y: 70, w: 490, h: 380, color: '#e9d2c0', icon: '👑', doors: { e: 0.54 } },
        { key: 'bed5', name: { tr: 'Yatak Odası 5', en: 'Bedroom 5' }, x: 860, y: 70, w: 490, h: 380, color: '#d6e6d8', icon: '🛏️', doors: { w: 0.54 } },
        { key: 'bath', name: { tr: 'Banyo', en: 'Bathroom' }, x: 50, y: 470, w: 490, h: 290, color: '#cfe6f5', icon: '🛁', doors: { e: 0.48 } },
        { key: 'lounge', name: { tr: 'Çatı Salonu', en: 'Lounge' }, x: 860, y: 470, w: 490, h: 290, color: '#efe0c8', icon: '🎩', doors: { w: 0.48 } },
        { key: 'hall', name: { tr: 'Koridor', en: 'Hallway' }, x: 610, y: 50, w: 180, h: 800, color: '#e8dcc8', icon: '🕯️', doors: { w: [0.28, 0.7], e: [0.28, 0.7] } }
      ],
      stairs: [{ x: 630, y: 740, w: 80, h: 70, to: 1, tx: 730, ty: 700, dir: 'down' }],
      spawns: []
    }
  ];

  const MAPS = {
    W: MAP_W, H: MAP_H, WALL, DOOR,
    floors: floors.map(buildFloor)
  };

  global.FLOREX_MAPS = MAPS;
  if (typeof module !== 'undefined' && module.exports) module.exports = MAPS;
})(typeof window !== 'undefined' ? window : globalThis);
