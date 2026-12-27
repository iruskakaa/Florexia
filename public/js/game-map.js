/* Florexia haritaları: sunucu (çarpışma) ve istemci (çizim) aynı dosyayı kullanır */
(function (global) {
  const __FURN = (typeof require === 'function') ? require('./furniture-layout.js') : (global.FLOREX_FURNITURE || { layoutRoom: function () { return []; }, RADIUS: {} });
  const MAP_W = 1560, MAP_H = 920, WALL = 16, DOOR = 110;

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
    const obs = (def.obstacles || []).slice();
    for (const r of def.rooms) {
      const items = __FURN.layoutRoom(r);
      for (let i = 0; i < items.length; i++) {
        const f = items[i];
        const rad = __FURN.RADIUS[f.name];
        if (rad) obs.push({ x: f.x, y: f.z, r: rad });
      }
    }
    return { ...def, walls, obstacles: obs };
  }

  /* Oyun haritası: tek kat, Among Us tarzı odalar. Ortada kafeterya masası ve kırmızı buton. */
  const floors = [
    { // 0 - Köşk (tek kat)
      name: { tr: 'Köşk', en: 'Mansion' },
      rooms: [
        { key: 'kitchen', name: { tr: 'Mutfak', en: 'Kitchen' }, x: 50, y: 60, w: 360, h: 250, color: '#f2cf9c', doors: { e: 0.5 } },
        { key: 'electrical', name: { tr: 'Elektrik', en: 'Electrical' }, x: 50, y: 350, w: 360, h: 230, color: '#9aa3b5', doors: { e: 0.5 } },
        { key: 'storage', name: { tr: 'Depo', en: 'Storage' }, x: 50, y: 620, w: 360, h: 250, color: '#b9926a', doors: { e: 0.5 } },
        { key: 'hallW', name: { tr: 'Koridor', en: 'Hallway' }, x: 440, y: 50, w: 90, h: 820, color: '#c9ccd6', doors: { w: [0.165, 0.506, 0.847], e: [0.512] } },
        { key: 'cafeteria', name: { tr: 'Kafeterya', en: 'Cafeteria' }, x: 560, y: 280, w: 530, h: 380, color: '#ee9f5c', checker: true, doors: { w: 0.5, e: 0.5 } },
        { key: 'hallE', name: { tr: 'Koridor', en: 'Hallway' }, x: 1120, y: 50, w: 90, h: 820, color: '#c9ccd6', doors: { w: [0.512], e: [0.238, 0.756] } },
        { key: 'rec', name: { tr: 'Dinlenme Odası', en: 'Recreation Room' }, x: 1240, y: 60, w: 270, h: 370, color: '#f0b27f', checker: true, doors: { w: 0.5 } },
        { key: 'admin', name: { tr: 'Yönetim', en: 'Admin' }, x: 1240, y: 470, w: 270, h: 400, color: '#a9bfd0', doors: { w: 0.5 } }
      ],
      obstacles: [{ x: 825, y: 470, r: 106 }],
      table: { x: 825, y: 470, r: 96 },
      stairs: [],
      spawns: (function () {
        const out = [];
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + i * Math.PI * 2 / 10;
          out.push({ x: Math.round(825 + Math.cos(a) * 155), y: Math.round(470 + Math.sin(a) * 155) });
        }
        return out;
      })()
    }
  ];
  // Eski çok katlı harita (kullanılmıyor)
  const oldFloors = [
    { // 0 - Zemin kat
      name: { tr: 'Zemin Kat', en: 'Ground Floor' },
      rooms: [
        { key: 'living', name: { tr: 'Oturma Odası', en: 'Living Room' }, x: 50, y: 70, w: 490, h: 360, color: '#f2d7b0', doors: { e: 0.5 } },
        { key: 'kitchen', name: { tr: 'Mutfak', en: 'Kitchen' }, x: 860, y: 70, w: 490, h: 360, color: '#d8ecd0', doors: { w: 0.5 } },
        { key: 'cinema', name: { tr: 'Sinema Odası', en: 'Cinema Room' }, x: 50, y: 500, w: 490, h: 330, color: '#d9d6f0', doors: { e: 0.5 } },
        { key: 'bath', name: { tr: 'Banyo', en: 'Bathroom' }, x: 860, y: 500, w: 490, h: 330, color: '#cfe6f5', doors: { w: 0.5 } },
        { key: 'hall', name: { tr: 'Koridor', en: 'Hallway' }, x: 610, y: 50, w: 180, h: 800, color: '#e8dcc8', doors: { w: [0.29, 0.78], e: [0.29, 0.78] } }
      ],
      obstacles: [
        { x: 295, y: 165, r: 34 }, { x: 145, y: 290, r: 30 }, { x: 445, y: 290, r: 30 }, { x: 295, y: 260, r: 26 }, { x: 295, y: 130, r: 30 }, { x: 96, y: 200, r: 24 }, { x: 494, y: 200, r: 24 },
        { x: 1105, y: 250, r: 34 }, { x: 1015, y: 120, r: 24 }, { x: 1195, y: 120, r: 24 },
        { x: 295, y: 650, r: 34 }, { x: 135, y: 615, r: 24 }, { x: 220, y: 615, r: 24 }, { x: 305, y: 615, r: 24 }, { x: 390, y: 615, r: 24 }, { x: 475, y: 615, r: 24 },
        { x: 1105, y: 665, r: 30 }, { x: 985, y: 610, r: 24 }, { x: 1225, y: 610, r: 24 }
      ],
      stairs: [
        { x: 670, y: 730, w: 80, h: 70, to: 1, tx: 700, ty: 175, dir: 'up' },
        { x: 670, y: 120, w: 80, h: 70, to: 3, tx: 700, ty: 760, dir: 'down' }
      ],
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
        { key: 'library', name: { tr: 'Kütüphane', en: 'Library' }, x: 50, y: 70, w: 490, h: 300, color: '#e8dcc8', doors: { e: 0.5 } },
        { key: 'study', name: { tr: 'Çalışma Odası', en: 'Study Room' }, x: 860, y: 70, w: 490, h: 300, color: '#e3e0f5', doors: { w: 0.5 } },
        { key: 'bath', name: { tr: 'Banyo', en: 'Bathroom' }, x: 50, y: 350, w: 490, h: 300, color: '#cfe6f5', doors: { e: 0.5 } },
        { key: 'guest', name: { tr: 'Misafir Odası', en: 'Guest Room' }, x: 860, y: 350, w: 490, h: 300, color: '#f0e6d8', doors: { w: 0.5 } },

        { key: 'hall', name: { tr: 'Koridor', en: 'Hallway' }, x: 610, y: 50, w: 180, h: 800, color: '#e8dcc8', doors: { w: [0.22, 0.56, 0.86], e: [0.22, 0.56, 0.86] } }
      ],
      obstacles: [
        { x: 295, y: 220, r: 30 }, { x: 96, y: 180, r: 24 }, { x: 494, y: 180, r: 24 }, { x: 295, y: 250, r: 26 }, { x: 215, y: 250, r: 24 }, { x: 375, y: 250, r: 24 },
        { x: 1105, y: 220, r: 30 }, { x: 900, y: 180, r: 24 }, { x: 1105, y: 250, r: 26 },
        { x: 295, y: 500, r: 26 },
        { x: 1105, y: 500, r: 26 },
        { x: 1080, y: 770, r: 30 }
      ],
      stairs: [
        { x: 660, y: 80, w: 80, h: 70, to: 0, tx: 640, ty: 765, dir: 'down' },
        { x: 660, y: 750, w: 80, h: 70, to: 2, tx: 730, ty: 700, dir: 'up' }
      ],
      spawns: []
    },
    { // 2 - Çatı katı
      name: { tr: 'Çatı Katı', en: 'Top Floor' },
      rooms: [
        { key: 'master', name: { tr: 'Ebeveyn Yatak Odası', en: 'Master Bedroom' }, x: 50, y: 70, w: 490, h: 380, color: '#e9d2c0', doors: { e: 0.54 } },
        { key: 'bed5', name: { tr: 'Yatak Odası 5', en: 'Bedroom 5' }, x: 860, y: 70, w: 490, h: 380, color: '#d6e6d8', doors: { w: 0.54 } },
        { key: 'bath', name: { tr: 'Banyo', en: 'Bathroom' }, x: 50, y: 470, w: 490, h: 290, color: '#cfe6f5', doors: { e: 0.48 } },
        { key: 'lounge', name: { tr: 'Çatı Salonu', en: 'Lounge' }, x: 860, y: 470, w: 490, h: 290, color: '#efe0c8', doors: { w: 0.48 } },
        { key: 'hall', name: { tr: 'Koridor', en: 'Hallway' }, x: 610, y: 50, w: 180, h: 800, color: '#e8dcc8', doors: { w: [0.28, 0.7], e: [0.28, 0.7] } }
      ],
      obstacles: [
        { x: 295, y: 260, r: 34 }, { x: 235, y: 430, r: 24 }, { x: 355, y: 430, r: 24 },
        { x: 1105, y: 260, r: 34 },
        { x: 295, y: 615, r: 26 },
        { x: 1105, y: 615, r: 26 }
      ],
      stairs: [{ x: 630, y: 740, w: 80, h: 70, to: 1, tx: 730, ty: 700, dir: 'down' }],
      spawns: []
    },
    { // 3 - Bodrum
      name: { tr: 'Bodrum', en: 'Basement' },
      rooms: [
        { key: 'bodrum', name: { tr: 'Bodrum', en: 'Basement' }, x: 50, y: 70, w: 540, h: 760, color: '#c8bfb5', doors: { e: 0.5 } },
        { key: 'hall', name: { tr: 'Koridor', en: 'Hallway' }, x: 610, y: 50, w: 180, h: 800, color: '#e8dcc8', doors: { w: [0.5], e: [0.5] } },
        { key: 'bodrum2', name: { tr: 'Depo', en: 'Storage' }, x: 810, y: 70, w: 540, h: 760, color: '#d8d0c8', doors: { w: 0.5 } }
      ],
      obstacles: [
        { x: 320, y: 450, r: 30 }, { x: 240, y: 180, r: 26 }, { x: 240, y: 230, r: 26 }, { x: 240, y: 280, r: 26 },
        { x: 1080, y: 450, r: 30 }
      ],
      stairs: [{ x: 660, y: 80, w: 80, h: 70, to: 0, tx: 640, ty: 765, dir: 'up' }],
      spawns: []
    }
  ];

  /* ---------- oda bahçesi (lobi): büyük, gezilebilir ---------- */
  const GARDEN = (function () {
    const W = 2600, H = 1800, EDGE = 46;
    const pond = { x: 560, y: 1320, r: 200 };
    const fountain = { x: 1300, y: 900, r: 96 };
    const gazebo = { x: 2030, y: 250, w: 340, h: 260 };
    const hedges = [
      { x: 160, y: 170, w: 420, h: 64, r: 30 },
      { x: 160, y: 170, w: 64, h: 300, r: 30 },
      { x: 2020, y: 1480, w: 420, h: 64, r: 30 },
      { x: 2376, y: 1220, w: 64, h: 330, r: 30 },
      { x: 1050, y: 1560, w: 500, h: 56, r: 26 },
      { x: 1180, y: 150, w: 64, h: 330, r: 30 }
    ];
    const trees = [
      { x: 330, y: 420, s: 1 }, { x: 300, y: 760, s: 1.15 }, { x: 980, y: 250, s: 1 }, { x: 1560, y: 330, s: 1.2 },
      { x: 420, y: 1660, s: 1.05 }, { x: 820, y: 560, s: 1 }, { x: 1080, y: 1320, s: 1.1 },
      { x: 1700, y: 1380, s: 1.2 }, { x: 2280, y: 900, s: 1.1 }, { x: 1900, y: 760, s: 1 },
      { x: 1400, y: 1700, s: 0.95 }, { x: 2360, y: 1700, s: 1.05 }, { x: 760, y: 250, s: 0.95 }, { x: 2100, y: 1200, s: 1 }
    ];
    const lanterns = [
      { x: 1000, y: 900 }, { x: 1600, y: 900 }, { x: 1300, y: 600 }, { x: 1300, y: 1200 },
      { x: 840, y: 1140 }, { x: 1760, y: 650 }, { x: 1300, y: 1500 }, { x: 400, y: 1180 },
      { x: 2240, y: 620 }, { x: 760, y: 1480 }
    ];
    const benches = [
      { x: 940, y: 1010, a: 0.6 }, { x: 1660, y: 800, a: -0.6 }, { x: 1260, y: 1320, a: 0 },
      { x: 760, y: 1200, a: 0.9 }, { x: 1900, y: 560, a: 0.4 }, { x: 520, y: 1000, a: -0.3 }
    ];
    const flowers = [];
    (function () {
      let seed = 20261225;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const cols = ['#ff8fb8', '#ffd166', '#ffffff', '#ff9d6c', '#c79bff', '#ff6f91'];
      let tries = 0;
      while (flowers.length < 120 && tries++ < 1400) {
        const x = 90 + rnd() * (W - 180), y = 90 + rnd() * (H - 180);
        if (Math.hypot(x - fountain.x, y - fountain.y) < 390) continue;
        if (Math.hypot(x - pond.x, y - pond.y) < pond.r + 70) continue;
        let bad = false;
        for (const t of trees) if (Math.hypot(x - t.x, y - t.y) < 70 * t.s) { bad = true; break; }
        if (!bad) for (const h of hedges) if (x > h.x - 24 && x < h.x + h.w + 24 && y > h.y - 24 && y < h.y + h.h + 24) { bad = true; break; }
        if (!bad && x > gazebo.x - 60 && x < gazebo.x + gazebo.w + 60 && y > gazebo.y - 60 && y < gazebo.y + gazebo.h + 60) bad = true;
        if (bad) continue;
        flowers.push({ x: Math.round(x), y: Math.round(y), c: cols[Math.floor(rnd() * cols.length)], s: 0.7 + rnd() * 0.8 });
      }
    })();
    const walls = [[gazebo.x, gazebo.y, gazebo.w, gazebo.h]].concat(hedges.map(h => [h.x, h.y, h.w, h.h]));
    const circles = [{ x: pond.x, y: pond.y, r: pond.r + 12 }, { x: fountain.x, y: fountain.y, r: fountain.r + 6 }]
      .concat(trees.map(t => ({ x: t.x, y: t.y, r: 34 * t.s })));
    const spawns = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI * 2 / 10;
      spawns.push({ x: Math.round(fountain.x + Math.cos(a) * 185), y: Math.round(fountain.y + Math.sin(a) * 185) });
    }
    return { W, H, edge: EDGE, walls, circles, spawns, pond, fountain, gazebo, hedges, trees, lanterns, benches, flowers };
  })();

  /* Görev noktaları: görevler ekranı ve sunucu doğrulaması aynı listeyi kullanır */
  const TASKS = [
    { id: 't_dishes', name: { tr: 'Bulaşıkları yıka', en: 'Wash the dishes' }, x: 330, y: 235 },
    { id: 't_fruit', name: { tr: 'Meyveleri hazırla', en: 'Prepare the fruit' }, x: 690, y: 610 },
    { id: 't_wires', name: { tr: 'Kabloları bağla', en: 'Fix the wiring' }, x: 230, y: 400 },
    { id: 't_trash', name: { tr: 'Çöpü boşalt', en: 'Empty the trash' }, x: 240, y: 780 },
    { id: 't_computer', name: { tr: 'Bilgisayarı başlat', en: 'Start the computer' }, x: 1375, y: 270 },
    { id: 't_bulb', name: { tr: 'Ampulü yak', en: 'Light up the bulb' }, x: 1365, y: 800 }
  ];

  const MAPS = {
    W: MAP_W, H: MAP_H, WALL, DOOR,
    floors: floors.map(buildFloor),
    tasks: TASKS,
    garden: GARDEN
  };
  void oldFloors;

  global.FLOREX_MAPS = MAPS;
  if (typeof module !== 'undefined' && module.exports) module.exports = MAPS;
})(typeof window !== 'undefined' ? window : globalThis);
