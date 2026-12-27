/* Florexia mobilya yerleşimi: istemci (3D çizim) ve sunucu (çarpışma) aynı veriyi kullanır */
(function (global) {
  function layoutRoom(r) {
    const x = r.x, y = r.y, w = r.w, h = r.h, cx = x + w / 2, cy = y + h / 2;
    const out = [];
    const add = (name, px, pz, rot) => out.push({ name, x: px, z: pz, rot: rot || 0 });
    switch (r.key) {
      case 'kitchen': {
        for (let i = 0; i < 4; i++) add('cabinet_small', x + 45 + i * 70, y + 48, 0);
        add('cabinet_medium_decorated', x + w - 42, y + 48, 0);
        add('cabinet_medium', x + 45, y + 140, 0);
        add('table_medium_long', cx, y + h - 78, 0);
        add('chair_stool', cx - 45, y + h - 120, 0);
        add('chair_stool', cx + 15, y + h - 120, 0);
        add('cactus_small_A', x + w - 35, y + h - 40, 0);
        break;
      }
      case 'electrical': {
        add('shelf_B_large', x + 30, y + 70, 0);
        add('shelf_B_large', x + 30, y + 130, 0);
        add('shelf_B_large', x + 30, y + 190, 0);
        add('cabinet_small', x + w - 45, y + 45, 0);
        add('cabinet_small', x + w - 45, y + h - 45, 0);
        add('table_small', cx, cy + 30, 0);
        add('lamp_table', x + 40, y + h - 45, 0);
        break;
      }
      case 'storage': {
        add('shelf_B_large', x + 30, y + 70, 0);
        add('shelf_B_large', x + 30, y + 130, 0);
        for (let i = 0; i < 3; i++) add('cabinet_small', x + 90 + i * 50, y + 45, 0);
        add('cabinet_small', x + w - 45, y + h - 60, 0);
        add('cabinet_small', x + w - 105, y + h - 60, 0);
        add('lamp_standing', x + w - 35, y + 40, 0);
        add('cactus_small_A', x + 30, y + h - 40, 0);
        break;
      }
      case 'cafeteria': {
        add('cabinet_medium_decorated', x + 70, y + 48, 0);
        add('cabinet_small', x + 135, y + 40, 0);
        add('cabinet_small', x + 395, y + 40, 0);
        add('cabinet_medium', x + 445, y + 48, 0);
        add('cabinet_medium_decorated', x + 490, y + 48, 0);
        add('table_small', x + 70, y + h - 130, 0);
        add('table_small', x + w - 70, y + h - 130, 0);
        add('cactus_small_A', x + 40, y + h - 45, 0);
        add('cactus_small_A', x + w - 40, y + h - 45, 0);
        break;
      }
      case 'rec': {
        add('couch', cx, y + 50, 0);
        add('table_low', cx, y + 135, 0);
        add('rug_rectangle_A', cx, cy + 20, 0);
        add('armchair', x + 60, y + h - 70, 0);
        add('armchair', x + w - 60, y + h - 70, Math.PI);
        add('lamp_standing', x + w - 35, y + 35, 0);
        add('cactus_small_A', x + 35, y + 35, 0);
        add('shelf_B_small', x + w - 38, y + 120, 0);
        add('shelf_B_small', x + w - 38, y + 160, 0);
        break;
      }
      case 'admin': {
        add('table_medium', cx, y + 90, 0);
        add('chair_A', cx, y + 135, 0);
        add('shelf_B_small', x + w - 38, y + 110, 0);
        add('shelf_B_small', x + w - 38, y + 150, 0);
        add('lamp_standing', x + w - 35, y + 35, 0);
        add('cactus_small_A', x + 35, y + 35, 0);
        add('cabinet_small', x + w - 45, y + 200, 0);
        add('rug_rectangle_A', cx, y + h - 60, 0);
        break;
      }
      default: { /* mobilya yok */ }
    }
    return out;
  }

  const RADIUS = {
    armchair: 22, cabinet_medium: 24, cabinet_medium_decorated: 24, cabinet_small: 18,
    cactus_small_A: 10, chair_A: 16, chair_stool: 12, couch: 28,
    lamp_standing: 12, lamp_table: 10, rug_rectangle_A: 0, shelf_B_large: 20, shelf_B_small: 16,
    table_low: 24, table_medium: 26, table_medium_long: 32, table_small: 18
  };

  global.FLOREX_FURNITURE = { layoutRoom, RADIUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = { layoutRoom, RADIUS };
})(typeof window !== 'undefined' ? window : globalThis);
