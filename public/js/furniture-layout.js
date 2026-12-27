/* Florexia mobilya yerleşimi: istemci (3D çizim) ve sunucu (çarpışma) aynı veriyi kullanır.
   Her parça: { name, x, z, rot, ...parametreler, r | cols | noCol } */
(function (global) {
  function layoutRoom(r) {
    const out = [];
    const add = (name, px, pz, rot, extra) => out.push(Object.assign({ name, x: px, z: pz, rot: rot || 0 }, extra || {}));
    switch (r.key) {
      case 'kitchen': { // 860..1230, 40..300
        add('fridge', 888, 68, 0, { r: 17 });
        add('counter', 965, 64, 0, { variant: 'sink', r: 30 });
        add('counter', 1043, 64, 0, { variant: 'stove', r: 30 });
        add('counter', 1118, 64, 0, { variant: 'coffee', r: 24 });
        add('trash', 1212, 66, 0, { r: 9 });
        add('plant', 888, 272, 0, { r: 11 });
        add('dining_table', 1045, 200, 0, { r: 30 });
        add('fruit_bowl', 1045, 200, 0, { noCol: true });
        add('chair', 1045, 162, 0, { r: 9, color: '#c98552' });
        add('chair', 1045, 238, Math.PI, { r: 9, color: '#c98552' });
        add('chair', 979, 200, Math.PI / 2, { r: 9, color: '#c98552' });
        add('chair', 1111, 200, -Math.PI / 2, { r: 9, color: '#c98552' });
        break;
      }
      case 'bedroom': { // 40..410, 40..300
        add('bed', 140, 140, 0, { cols: [[0, -26, 24], [0, 22, 28]], color: '#7b4fc0' });
        add('nightstand', 80, 86, 0, { r: 10 });
        add('nightstand', 200, 86, 0, { r: 10 });
        add('shelf', 300, 64, 0, { r: 20 });
        add('desk', 350, 120, 0, { r: 20, pc: true });
        add('chair', 350, 158, Math.PI, { r: 9, color: '#4a4e60' });
        add('wardrobe', 388, 225, -Math.PI / 2, { r: 15 });
        add('plant', 76, 270, 0, { r: 11 });
        add('rug', 205, 220, 0, { noCol: true, w: 120, d: 80, color: '#8e5b9e' });
        break;
      }
      case 'living': { // 440..830, 40..300
        add('tv_stand', 635, 66, 0, { r: 28 });
        add('plant', 465, 76, 0, { r: 11 });
        add('floor_lamp', 535, 78, 0, { r: 8 });
        add('couch', 635, 128, 0, { r: 28, color: '#e23a45', color2: '#f05a62' });
        add('rug', 635, 192, 0, { noCol: true, w: 170, d: 90, color: '#f0c9a0' });
        add('coffee_table', 635, 190, 0, { r: 20, plant: true });
        add('armchair', 762, 195, -Math.PI / 2, { r: 15, color: '#e23a45', color2: '#f05a62' });
        add('shelf', 480, 64, 0, { r: 20 });
        add('plant', 795, 275, 0, { r: 11 });
        break;
      }
      case 'bath': { // 1260..1660, 40..300
        add('shower', 1305, 104, 0, { r: 26 });
        add('sink', 1372, 66, 0, { r: 16 });
        add('toilet', 1425, 68, 0, { r: 11 });
        add('towel', 1505, 56, 0, { noCol: true });
        add('bathtub', 1618, 118, 0, { cols: [[0, -18, 13], [0, 18, 13]] });
        add('washer', 1622, 228, -Math.PI / 2, { r: 14 });
        add('plant', 1286, 272, 0, { r: 11 });
        add('rug', 1460, 205, 0, { noCol: true, w: 100, d: 55, color: '#4f9be0' });
        break;
      }
      case 'patio': { // 40..480, 380..720
        add('patio_table', 250, 545, 0, { r: 24 });
        add('umbrella', 250, 545, 0, { noCol: true });
        add('chair', 302, 545, -Math.PI / 2, { r: 9, color: '#ffffff', patio: true });
        add('chair', 198, 545, Math.PI / 2, { r: 9, color: '#ffffff', patio: true });
        add('chair', 250, 597, Math.PI, { r: 9, color: '#ffffff', patio: true });
        add('chair', 250, 493, 0, { r: 9, color: '#ffffff', patio: true });
        add('plant', 78, 420, 0, { r: 12 });
        add('plant', 78, 682, 0, { r: 12 });
        add('plant', 442, 422, 0, { r: 12 });
        add('plant', 442, 682, 0, { r: 12 });
        add('lounge', 392, 642, 0, { r: 20 });
        add('grill', 402, 472, 0, { r: 13 });
        add('string_lights', 260, 398, 0, { noCol: true, span: 380 });
        break;
      }
      case 'cafeteria': { // 560..1140, 380..720 (masa fl.table ile ayrıca çizilir)
        add('serving_counter', 655, 404, 0, { r: 34 });
        add('serving_counter', 1045, 404, 0, { r: 34, variant: 2 });
        add('vending', 1112, 462, -Math.PI / 2, { r: 16 });
        add('plant', 590, 692, 0, { r: 11 });
        add('plant', 1110, 692, 0, { r: 11 });
        break;
      }
      case 'rec': { // 1220..1660, 380..720
        add('vending', 1252, 452, Math.PI / 2, { r: 16 });
        add('arcade', 1310, 404, 0, { r: 17 });
        add('arcade', 1360, 404, 0, { r: 17, variant: 2 });
        add('tv_stand', 1590, 412, 0, { r: 28 });
        add('plant', 1632, 432, 0, { r: 11 });
        add('rug', 1430, 600, 0, { noCol: true, w: 150, d: 95, color: '#b58ad8' });
        add('pool_table', 1430, 590, 0, { cols: [[-22, 0, 17], [22, 0, 17]] });
        add('foosball', 1592, 600, Math.PI / 2, { r: 15 });
        add('couch', 1560, 692, 0, { r: 28, color: '#f2c21f', color2: '#ffd84a' });
        add('plant', 1250, 692, 0, { r: 11 });
        break;
      }
      case 'admin': { // 40..440, 800..1060
        add('desk', 260, 848, 0, { r: 22, pc: true });
        add('chair', 260, 890, Math.PI, { r: 9, color: '#33384a' });
        add('shelf', 392, 822, 0, { r: 20 });
        add('clock', 260, 814, 0, { noCol: true });
        add('sofa_blue', 72, 960, Math.PI / 2, { r: 26, color: '#3b82d6', color2: '#5a9bea' });
        add('water_cooler', 74, 838, 0, { r: 10 });
        add('doormat', 140, 832, 0, { noCol: true });
        add('rug', 260, 975, 0, { noCol: true, w: 120, d: 78, color: '#8e5b9e' });
        add('plant', 404, 1030, 0, { r: 11 });
        break;
      }
      case 'electrical': { // 460..820, 800..1060
        add('panel', 486, 870, Math.PI / 2, { r: 16 });
        add('panel', 486, 920, Math.PI / 2, { r: 16, variant: 2 });
        add('panel', 486, 970, Math.PI / 2, { r: 16, variant: 3 });
        add('shelf', 790, 824, 0, { r: 20 });
        add('generator', 640, 1010, 0, { r: 26 });
        add('crate', 770, 890, 0, { r: 13 });
        add('crate', 770, 930, 0, { r: 13 });
        add('barrel', 778, 1010, 0, { r: 11 });
        add('plant', 500, 1032, 0, { r: 10 });
        break;
      }
      case 'storage': { // 840..1220, 800..1060
        add('shelf', 880, 822, 0, { r: 20 });
        add('shelf', 1180, 822, 0, { r: 20 });
        add('crate', 900, 870, 0, { r: 13 });
        add('crate', 936, 870, 0, { r: 13 });
        add('crate', 900, 908, 0, { r: 13 });
        add('barrel', 880, 962, 0, { r: 11 });
        add('crate', 1178, 870, 0, { r: 13 });
        add('crate', 1178, 910, 0, { r: 13 });
        add('barrel', 1182, 960, 0, { r: 11 });
        add('crate', 900, 1022, 0, { r: 13 });
        add('crate', 1178, 1022, 0, { r: 13 });
        add('crate', 1030, 1028, 0, { r: 13 });
        add('plant', 1140, 1040, 0, { r: 10 });
        break;
      }
      case 'cinema': { // 1240..1660, 800..1060
        add('cinema_screen', 1520, 816, 0, { noCol: true });
        add('rug', 1500, 965, 0, { noCol: true, w: 180, d: 100, color: '#6e2540' });
        add('cinema_seat', 1500, 930, 0, { r: 30 });
        add('cinema_seat', 1500, 1000, 0, { r: 30 });
        add('popcorn', 1290, 985, 0, { r: 11 });
        add('plant', 1280, 1030, 0, { r: 11 });
        break;
      }
      default: { /* mobilya yok */ }
    }
    return out;
  }

  const RADIUS = {
    armchair: 15, barrel: 11, bathtub: 20, bed: 28, chair: 9, coffee_table: 20, couch: 28,
    counter: 30, crate: 13, desk: 22, dining_table: 30, floor_lamp: 8, foosball: 15,
    fridge: 17, generator: 26, lounge: 20, nightstand: 10, panel: 16, plant: 11,
    pool_table: 34, shower: 26, sink: 16, sofa_blue: 26, toilet: 11, trash: 9,
    tv_stand: 28, vending: 16, wardrobe: 15, washer: 14, serving_counter: 34, popcorn: 11,
    cinema_seat: 30, arcade: 17, patio_table: 24, grill: 13, water_cooler: 10
  };

  global.FLOREX_FURNITURE = { layoutRoom, RADIUS };
  if (typeof module !== 'undefined' && module.exports) module.exports = { layoutRoom, RADIUS };
})(typeof window !== 'undefined' ? window : globalThis);
