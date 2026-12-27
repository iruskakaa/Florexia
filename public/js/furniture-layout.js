/* Florexia mobilya yerleşimi: istemci (3D çizim) ve sunucu (çarpışma) aynı veriyi kullanır */
(function (global) {
  function layoutRoom(r) {
    const x = r.x, y = r.y, w = r.w, h = r.h, cx = x + w / 2, cy = y + h / 2;
    const out = [];
    const add = (name, px, pz, rot) => out.push({ name, x: px, z: pz, rot: rot || 0 });
    switch (r.key) {
      case 'living': {
        add('rug_rectangle_A', cx, cy, 0);
        add('couch_pillows', cx, y + 95, 0);
        add('armchair', x + 95, y + h - 80, 0);
        add('armchair', x + w - 95, y + h - 80, Math.PI);
        add('table_low', cx, cy + 10, 0);
        add('cabinet_medium_decorated', cx, y + 60, 0);
        add('pictureframe_large_A', cx, y + 46, 0);
        add('lamp_standing', x + 40, y + 40, 0);
        add('lamp_standing', x + w - 40, y + 40, 0);
        add('cactus_small_A', x + 50, y + h - 50, 0);
        add('cactus_small_A', x + w - 50, y + h - 50, 0);
        add('shelf_B_large', x + 46, y + 130, 0);
        add('table_small', x + w - 60, y + 130, 0);
        add('lamp_table', x + w - 60, y + 118, 0);
        break;
      }
      case 'kitchen': {
        for (let i = 0; i < 5; i++) add('cabinet_small', x + 50 + i * 80, y + 55, 0);
        add('cabinet_medium_decorated', x + 38, y + 120, 0);
        add('cabinet_small', x + w - 50, y + 110, 0);
        for (let i = 0; i < 4; i++) add('cabinet_small', x + 110 + i * 90, y + h - 110, 0);
        add('cabinet_small', cx, y + h - 110, 0);
        add('table_medium_long', cx, cy, 0);
        add('table_small', cx - 90, cy, 0);
        add('table_small', cx + 90, cy, Math.PI);
        for (let i = 0; i < 4; i++) add('chair_stool', cx - 70 + i * 45, cy + 34, 0);
        add('cactus_small_A', x + 30, y + h - 40, 0);
        break;
      }
      case 'bath': {
        add('cabinet_medium', x + 120, y + 110, 0);
        add('cabinet_small', x + w - 90, y + 110, 0);
        add('cabinet_small', x + 70, y + h - 100, 0);
        add('pictureframe_small_A', x + 70, y + h - 160, 0);
        add('chair_stool', x + w - 120, y + h - 100, 0);
        add('shelf_B_small', x + 40, y + 50, 0);
        add('cabinet_small', x + 40, y + 90, 0);
        add('cabinet_small', x + 40, y + 130, 0);
        add('cactus_small_A', x + w - 40, y + h - 40, 0);
        break;
      }
      case 'wc': {
        add('chair_stool', cx, cy, 0);
        add('cabinet_small', x + 40, y + 60, 0);
        add('pictureframe_small_A', x + 40, y + 40, 0);
        add('cactus_small_A', x + w - 60, y + h - 50, 0);
        break;
      }
      case 'bed1': case 'bed2': case 'bed3': case 'bed4': case 'bed5': {
        add('bed_single_A', cx, y + 100, 0);
        add('table_small', x + 60, y + h - 90, 0);
        add('lamp_table', x + 60, y + h - 105, 0);
        add('shelf_B_small', x + w - 90, y + 80, 0);
        add('shelf_B_small', x + w - 90, y + 120, 0);
        add('rug_rectangle_A', cx, y + h - 70, 0);
        add('cactus_small_A', x + 40, y + h - 40, 0);
        break;
      }
      case 'master': {
        add('bed_double_A', cx, y + 110, 0);
        add('table_small', x + 60, y + 260, 0);
        add('table_small', x + w - 130, y + 260, 0);
        add('lamp_table', x + 60, y + 245, 0);
        add('lamp_table', x + w - 130, y + 245, 0);
        add('shelf_B_small', x + w - 90, y + 90, 0);
        add('shelf_B_small', x + w - 90, y + 130, 0);
        add('shelf_B_small', x + w - 90, y + 170, 0);
        add('rug_rectangle_A', cx, y + h - 70, 0);
        add('armchair', x + 60, y + h - 90, 0);
        add('cactus_small_A', x + 40, y + h - 40, 0);
        add('cactus_small_A', x + w - 40, y + h - 40, 0);
        break;
      }
      case 'library': {
        for (let i = 0; i < 5; i++) { add('shelf_B_large', x + 24, y + 60 + i * 52, 0); add('shelf_B_large', x + w - 50, y + 60 + i * 52, 0); }
        add('table_medium', cx, cy, 0);
        add('chair_A', cx - 80, cy, 0);
        add('chair_A', cx + 80, cy, Math.PI);
        add('table_medium', cx, cy - 60, 0);
        add('book_single', cx, cy - 55, 0);
        add('lamp_table', cx, cy - 75, 0);
        add('rug_rectangle_A', cx, cy + 40, 0);
        add('cactus_small_A', x + 40, y + h - 40, 0);
        add('cactus_small_A', x + w - 40, y + h - 40, 0);
        break;
      }
      case 'study': {
        for (let i = 0; i < 4; i++) add('shelf_B_large', x + 24, y + 60 + i * 52, 0);
        add('table_medium', cx, cy, 0);
        add('chair_A', cx, cy + 40, 0);
        add('pictureframe_small_A', cx, cy - 20, 0);
        add('book_single', cx - 60, cy - 10, 0);
        add('lamp_table', cx + 70, cy - 30, 0);
        add('shelf_B_small', x + w - 60, y + 80, 0);
        add('shelf_B_small', x + w - 60, y + 120, 0);
        add('shelf_B_small', x + w - 60, y + 160, 0);
        add('rug_rectangle_A', cx, cy + 50, 0);
        add('cactus_small_A', x + 40, y + h - 40, 0);
        add('cactus_small_A', x + w - 40, y + h - 40, 0);
        break;
      }
      case 'guest': {
        add('bed_single_A', cx, y + 90, 0);
        add('table_small', x + 60, y + h - 90, 0);
        add('lamp_table', x + 60, y + h - 105, 0);
        add('shelf_B_small', x + w - 90, y + 70, 0);
        add('shelf_B_small', x + w - 90, y + 110, 0);
        add('rug_rectangle_A', cx, y + h - 70, 0);
        add('cactus_small_A', x + 40, y + h - 40, 0);
        add('cactus_small_A', x + w - 40, y + h - 40, 0);
        break;
      }
      case 'cinema': {
        add('pictureframe_large_A', cx, y + 60, 0);
        for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) add('armchair', x + 75 + col * 85, y + 115 + row * 60, 0);
        add('table_low', cx, y + 150, 0);
        add('shelf_B_small', x + 40, y + h - 70, 0);
        add('pictureframe_small_A', x + 40, y + h - 85, 0);
        break;
      }
      case 'terrace': {
        add('rug_oval_A', cx, cy, 0);
        add('table_medium', cx, cy, 0);
        add('chair_A', cx - 100, cy - 20, 0);
        add('chair_A', cx + 100, cy - 20, Math.PI);
        add('chair_A', cx - 100, cy + 40, 0);
        add('chair_A', cx + 100, cy + 40, Math.PI);
        add('armchair', cx, cy - 90, 0);
        add('cactus_small_A', x + 60, y + 50, 0);
        add('cactus_small_A', x + w - 60, y + 50, 0);
        add('cactus_small_A', x + 60, y + h - 50, 0);
        add('cactus_small_A', x + w - 60, y + h - 50, 0);
        break;
      }
      case 'bodrum': case 'bodrum2': {
        for (let i = 0; i < 3; i++) add('shelf_B_large', x + 60, y + 80 + i * 52, 0);
        for (let i = 0; i < 4; i++) add('cabinet_small', x + 180 + (i % 2) * 90, y + 90 + Math.floor(i / 2) * 80, 0);
        for (let i = 0; i < 3; i++) add('cabinet_small', x + 200 + i * 60, y + h - 120, 0);
        add('lamp_standing', x + w - 80, y + 60, 0);
        add('cactus_small_A', x + 180, y + 40, 0);
        break;
      }
      case 'lounge': {
        add('couch', cx, y + 80, 0);
        add('couch_pillows', cx, y + 140, 0);
        add('table_low', cx, cy, 0);
        add('pictureframe_large_A', cx, y + 50, 0);
        add('shelf_B_small', cx, y + 65, 0);
        for (let i = 0; i < 4; i++) add('chair_stool', x + 100 + i * 90, y + h - 60, 0);
        add('rug_rectangle_A', cx, cy + 40, 0);
        add('cactus_small_A', x + 40, y + h - 40, 0);
        add('cactus_small_A', x + w - 40, y + h - 40, 0);
        break;
      }
      default: { /* noop */ }
    }
    return out;
  }

  const RADIUS = {
    armchair: 22, armchair_pillows: 22, bed_double_A: 30, bed_single_A: 22,
    book_single: 0, cabinet_medium: 24, cabinet_medium_decorated: 24, cabinet_small: 18,
    cactus_small_A: 10, chair_A: 16, chair_stool: 12, couch: 28, couch_pillows: 28,
    lamp_standing: 12, lamp_table: 10, pictureframe_large_A: 0, pictureframe_small_A: 0,
    rug_oval_A: 0, rug_rectangle_A: 0, shelf_B_large: 20, shelf_B_small: 16,
    table_low: 24, table_medium: 26, table_medium_long: 32, table_small: 18
  };

  global.FLOREX_FURNITURE = { layoutRoom, RADIUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = { layoutRoom, RADIUS };
})(typeof window !== 'undefined' ? window : globalThis);
