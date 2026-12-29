/* Florexia - oyun ekranı: canvas çizim, hareket, eylem, sonuç */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
(function () {
  const F = window.F;
  const MAPS = window.FLOREX_MAPS;
  const WALL = MAPS.WALL;
  const DOOR = MAPS.DOOR;
  const E = F.esc;
  const ICO = {};
  function icoImg(name) { if (!ICO[name]) { const im = new Image(); im.src = '/img/icons/' + name + '.svg?v=1'; ICO[name] = im; } return ICO[name]; }
  function drawIco(name, x, y, size) { const im = icoImg(name); if (im.complete && im.naturalWidth) ctx.drawImage(im, x - size / 2, y - size / 2, size, size); }
  let canvas, renderer, scene, camera, dpr = 1;
  let running = false, rafId = 0, lastTs = 0;
  let meId = null;
  let keys = { up: false, down: false, left: false, right: false };
  let localCd = 0;
  let taskUI = null;
  let feed = [];
  let endedAt = 0;
  let resultShown = false;
  const view = { players: [], pos: {}, guns: [], bodies: [], alive: [], meeting: null, state: null, timeLeft: 0, result: null, reason: '', results: null, walk: {}, moving: {}, gait: {} };
  let meetingChat = [];
  let meetingVote = null;
  const fmtSec = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const SHOE = { shoes_basic: '#3b3b44', shoes_sneakers: '#f4f4f4', shoes_boots: '#6b3e1d', shoes_heels: '#d81b60', shoes_neon: '#00e5ff' };
  const WEAPON = { weapon_black: '#2b2b33', weapon_gold: '#f5c542', weapon_ruby: '#e0355c', weapon_neon: '#00e5ff', weapon_ice: '#a8e6ff' };
  const KNIFE = { knife_black: '#2b2b33', knife_gold: '#f5c542', knife_ruby: '#e0355c', knife_neon: '#00e5ff', knife_ice: '#a8e6ff' };

  function hitsWall(fl, x, y, r) {
    if (!fl) return false;
    const mw = fl.W || MAPS.W, mh = fl.H || MAPS.H;
    const edge = (fl.edge || 16) + r;
    if (x < edge || x > mw - edge || y < edge || y > mh - edge) return true;
    const walls = fl.walls || [];
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const cx = Math.max(w[0], Math.min(x, w[0] + w[2]));
      const cy = Math.max(w[1], Math.min(y, w[1] + w[3]));
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy < r * r) return true;
    }
    const obs = (fl.circles || []).concat(fl.obstacles || []);
    for (let i = 0; i < obs.length; i++) {
      const c = obs[i];
      const dx = x - c.x, dy = y - c.y, rr2 = c.r + r;
      if (dx * dx + dy * dy < rr2 * rr2) return true;
    }
    return false;
  }

  const gameEl = () => document.getElementById('gameScreen');
  F.gameVisible = () => { const el = gameEl(); return !!el && !el.classList.contains('hidden'); };

  const MODEL_TARGET = { armchair:45, armchair_pillows:45, bed_double_A:45, bed_single_A:40, book_single:15, cabinet_medium:68, cabinet_medium_decorated:68, cabinet_small:55, cactus_small_A:35, chair_A:40, chair_stool:40, couch:45, couch_pillows:45, lamp_standing:90, lamp_table:45, pictureframe_large_A:50, pictureframe_small_A:30, rug_oval_A:8, rug_rectangle_A:8, shelf_B_large:90, shelf_B_small:70, table_low:28, table_medium:45, table_medium_long:45, table_small:40 };
  const MODEL_BBOX_H = { armchair:1.224, bed_double_A:1.0, bed_single_A:1.0, book_single:0.5, cabinet_medium:1.0, cabinet_medium_decorated:1.827, cabinet_small:1.0, cactus_small_A:0.552, chair_A:1.258, chair_stool:0.5, couch:1.224, couch_pillows:1.224, lamp_standing:2.52, lamp_table:1.022, pictureframe_large_A:1.2, pictureframe_small_A:0.6, rug_oval_A:0.1, rug_rectangle_A:0.1, shelf_B_large:0.4, shelf_B_small:0.4, table_low:0.5, table_medium:1.0, table_medium_long:1.0, table_small:1.0 };
  const MODEL_MINY = { armchair:0, bed_double_A:0, bed_single_A:0, book_single:-0.25, cabinet_medium:0, cabinet_medium_decorated:0, cabinet_small:0, cactus_small_A:0, chair_A:0, chair_stool:0, couch:0, couch_pillows:0, lamp_standing:0, lamp_table:-0.002, pictureframe_large_A:-0.6, pictureframe_small_A:-0.3, rug_oval_A:0, rug_rectangle_A:0, shelf_B_large:-0.1, shelf_B_small:-0.1, table_low:0, table_medium:0, table_medium_long:0, table_small:0 };
  const modelCache = {};
  const modelQueue = {};
  function loadModel(name, cb) {
    if (modelCache[name]) { cb(modelCache[name]); return; }
    if (!modelQueue[name]) modelQueue[name] = [];
    modelQueue[name].push(cb);
    if (modelQueue[name].length > 1) return;
    const loader = new GLTFLoader();
    loader.load('/models/furniture/' + name + '.gltf?v=20261228cz', (gltf) => {
      modelCache[name] = gltf.scene;
      const q = modelQueue[name]; delete modelQueue[name];
      if (q) q.forEach(c => c(gltf.scene));
    }, undefined, () => {
      const q = modelQueue[name] || []; delete modelQueue[name];
      q.forEach(c => c(null));
    });
  }
  let rendererInited = false;
  function initThree() {
    if (rendererInited) return;
    rendererInited = true;
    canvas = document.getElementById('gameCanvas');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    if (renderer.outputColorSpace !== undefined) renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101524);
    scene.add(new THREE.AmbientLight(0xffffff, 0.82));
    const dir = new THREE.DirectionalLight(0xffffff, 0.85);
    dir.position.set(300, 720, 420);
    scene.add(dir);
    const dir2 = new THREE.DirectionalLight(0xbfd4ff, 0.28);
    dir2.position.set(-300, 400, -300);
    scene.add(dir2);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x55607a, 0.42));
    camera = new THREE.PerspectiveCamera(46, 1, 1, 8000);
    resize();
  }
  function resize() {
    if (!canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    if (renderer) {
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      renderer.setSize(w, h, false);
      renderer.setPixelRatio(dpr);
      if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
    }
  }

  function enterLandscape() {
    const el = gameEl();
    if (!el) return;
    try {
      const req = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
      if (req && req.then) {
        req.then(() => {
          try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* yok */ }
        }).catch(() => {});
      }
    } catch (e) { /* yok */ }
  }
  F.exitLandscape = () => {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* yok */ }
    try { if (document.fullscreenElement && document.exitFullscreen) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* yok */ }
  };

  F.showGameScreen = () => {
    const el = gameEl();
    if (!el) return;
    const hint = document.getElementById('rotateHint');
    if (hint) hint.textContent = t('rotateHint');
    meId = F.me.id;
    keys = { up: false, down: false, left: false, right: false };
    if (F.resetJoy) F.resetJoy();
    localCd = 0; feed = []; endedAt = 0; resultShown = false;
    closeMeetingUI();
    closeTaskUI();
    view.players = []; view.pos = {}; view.guns = []; view.bodies = []; view.alive = []; view.meeting = null; view.state = 'playing'; view.timeLeft = 0;
    view.tasks = []; view.progress = { done: 0, total: 0 }; view.emergencyReady = false;
    view.result = null; view.reason = ''; view.results = null; view.walk = {}; view.moving = {}; view.gait = {};
    el.classList.remove('hidden');
    document.body.classList.add('in-game');
    enterLandscape();
    initThree();
    canvas = document.getElementById('gameCanvas');
    resize();
    const res = document.getElementById('hudResult');
    if (res) { res.classList.add('hidden'); res.innerHTML = ''; }
    if (!running) { running = true; lastTs = 0; rafId = requestAnimationFrame(frame); }
  };

  F.hideGameScreen = () => {
    const el = gameEl();
    if (!el) return;
    el.classList.add('hidden');
    document.body.classList.remove('in-game');
    F.exitLandscape();
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    keys = { up: false, down: false, left: false, right: false };
    if (F.resetJoy) F.resetJoy();
    closeMeetingUI();
    closeTaskUI();
    view.players = []; view.pos = {}; view.guns = []; view.bodies = []; view.alive = []; view.meeting = null; view.results = null; view.result = null; view.walk = {}; view.moving = {}; view.gait = {};
    view.tasks = []; view.progress = { done: 0, total: 0 }; view.emergencyReady = false;
    resultShown = false;
  };

  function sendInput(action) {
    if (!F.socket) return;
    const payload = { up: keys.up, down: keys.down, left: keys.left, right: keys.right };
    if (action) payload.action = true;
    F.socket.emit('game:input', payload);
  }
  function doAction() {
    if (!F.gameVisible() || taskUI) return;
    if (view.meeting || localCd > 0) return;
    const meP = view.players.find(p => p.id === meId);
    if (!meP || !meP.a || view.state !== 'playing') return;
    const r = F.role || 'innocent';
    // Kafeteryadaki kırmızı buton: masum/şerif acil toplantı çağırır.
    if (r !== 'killer' && view.emergencyReady && nearButton()) {
      if (F.socket) F.socket.emit('game:emergency');
      localCd = 1.5;
      return;
    }
    // Görev noktası: masum/şerif görevi tamamlar (katil sahte görev yapamaz).
    const st = r !== 'killer' ? nearStation() : null;
    if (st) {
      openTaskUI(st);
      return;
    }
    if (!r || r === 'innocent') return;
    sendInput(true);
    localCd = r === 'killer' ? 5 : 3;
  }
  function nearStation() {
    const mpos = view.pos[meId];
    const meP = view.players.find(p => p.id === meId);
    if (!mpos || !meP || !meP.a || view.meeting || view.state !== 'playing') return null;
    let best = null, bd = 88;
    (view.tasks || []).forEach(tk => {
      if (tk.done) return;
      const st = (MAPS.tasks || []).find(x => x.id === tk.id);
      if (!st) return;
      const d = Math.hypot(st.x - mpos.x, st.y - mpos.y);
      if (d < bd) { bd = d; best = st; }
    });
    return best;
  }
  function nearButton() {
    const mpos = view.pos[meId];
    const meP = view.players.find(p => p.id === meId);
    if (!mpos || !meP || !meP.a || view.meeting || view.state !== 'playing') return false;
    const fl = MAPS.floors[mpos.f];
    const tb = fl && fl.table;
    if (!tb) return false;
    return Math.hypot(tb.x - mpos.x, tb.y - mpos.y) <= tb.r + 50;
  }

  function pInfo(id) {
    const room = F.currentRoom;
    if (!room) return null;
    return room.players.find(p => p.id === id) || null;
  }
  function skinColor(id) {
    const s = ((F.catalog && F.catalog.skins) || []).find(x => x.id === id);
    return s ? s.color : '#ffe0bd';
  }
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

  /* ---------- 3B sahne: odalar, duvarlar, mobilya (prosedürel düşük poligon) ---------- */
  const WALL_H = 46;
  let floorGroup = null;
  let currentFloorIdx = -1;
  let taskMarkers = [];
  let buttonDome = null;
  const _mats = {};
  function M(color, opts) {
    const k = color + '|' + (opts ? JSON.stringify(opts) : '');
    let m = _mats[k];
    if (!m) { m = new THREE.MeshLambertMaterial(Object.assign({ color: color }, opts || {})); _mats[k] = m; }
    return m;
  }
  function B(g, w, h, d, x, y, z, color, ry, opts) { // y = taban
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(color, opts));
    m.position.set(x, y + h / 2, z);
    if (ry) m.rotation.y = ry;
    g.add(m);
    return m;
  }
  function C(g, rt, rb, h, x, y, z, color, seg, opts) { // y = taban
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), M(color, opts));
    m.position.set(x, y + h / 2, z);
    g.add(m);
    return m;
  }
  function S(g, r, x, y, z, color, sy, opts) { // y = merkez
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), M(color, opts));
    m.position.set(x, y, z);
    if (sy) m.scale.y = sy;
    g.add(m);
    return m;
  }
  function P(g, w, d, x, y, z, color) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M(color));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    g.add(m);
    return m;
  }
  const GLASS = { transparent: true, opacity: 0.32, depthWrite: false };

  const FURN = {
    plant(g) {
      C(g, 9, 7, 12, 0, 0, 0, '#d07a4a', 14);
      C(g, 10, 10, 3, 0, 11, 0, '#6b3f25', 14);
      S(g, 9, 0, 21, 0, '#3da05a', 0.9);
      S(g, 7, -7, 24, 3, '#57b86b', 0.9);
      S(g, 7, 7, 23, -3, '#57b86b', 0.9);
      S(g, 6, 1, 30, 2, '#3da05a', 0.9);
      S(g, 5, 5, 27, 5, '#6cc97d', 0.9);
    },
    bed(g, it) {
      const c = it.color || '#7b4fc0';
      B(g, 76, 8, 110, 0, 0, 0, '#8a6a52');
      B(g, 76, 30, 8, 0, 0, -55, '#6f5340');
      B(g, 70, 8, 92, 0, 8, 4, '#f4f1f7');
      B(g, 72, 9, 64, 0, 14, 26, c);
      B(g, 72, 4, 12, 0, 14, -4, '#d9bdf2');
      B(g, 28, 7, 18, -17, 15, -32, '#ffffff');
      B(g, 28, 7, 18, 17, 15, -32, '#ffffff');
    },
    nightstand(g) {
      B(g, 20, 16, 16, 0, 0, 0, '#9a7556');
      B(g, 22, 3, 18, 0, 16, 0, '#b98d68');
      B(g, 10, 2, 2, 0, 9, 8.2, '#6b4a33');
      C(g, 4, 6, 3, 0, 19, 0, '#6b4a33', 10);
      C(g, 7, 9, 7, 0, 22, 0, '#ffe9a8', 12, { emissive: '#a8873a' });
    },
    wardrobe(g) {
      B(g, 32, 34, 16, 0, 0, 0, '#9c7a5c');
      B(g, 15, 30, 2, -7.8, 2, 8.6, '#b8946f');
      B(g, 15, 30, 2, 7.8, 2, 8.6, '#b8946f');
      B(g, 2, 6, 2, -2.2, 16, 10, '#4a3626');
      B(g, 2, 6, 2, 2.2, 16, 10, '#4a3626');
    },
    shelf(g) {
      B(g, 50, 32, 12, 0, 0, 0, '#9a7556');
      B(g, 46, 28, 1.5, 0, 2, 6.1, '#6b4d38');
      const cols = ['#e23a45', '#3b82f6', '#f2c21f', '#3da05a', '#9b59b6', '#f28b3a', '#20b2aa'];
      for (let r = 0; r < 3; r++) {
        B(g, 44, 1.5, 2, 0, 3 + r * 9, 6.9, '#7a5942');
        for (let i = 0; i < 7; i++) B(g, 4.5, 6.5, 2, -18 + i * 6, 4.7 + r * 9, 7.1, cols[(i + r) % cols.length]);
      }
    },
    desk(g, it) {
      B(g, 50, 3, 22, 0, 15, 0, '#f0e6d2');
      [[-21, -8], [21, -8], [-21, 8], [21, 8]].forEach(p => B(g, 4, 15, 4, p[0], 0, p[1], '#8a6a52'));
      B(g, 44, 8, 2, 0, 8, -10.5, '#b8946f');
      if (it.pc !== false) {
        B(g, 16, 2.5, 9, 0, 18, -4, '#2b2f3a');
        B(g, 3, 7, 3, 0, 20, -5, '#3a3f4e');
        B(g, 30, 19, 3, 0, 24, -6, '#23262f');
        B(g, 25, 14, 1, 0, 26.5, -4.3, '#8fd4ff', 0, { emissive: '#2a6b9e' });
        B(g, 22, 1.5, 9, 0, 18, 6, '#d8dbe3');
        B(g, 5, 2, 7, 17, 18, 4, '#30343e');
      }
    },
    chair(g, it) {
      if (it.patio) {
        B(g, 19, 3, 19, 0, 11, 0, '#f4f4f4');
        B(g, 15, 2, 15, 0, 14, 0, '#4f9be0');
        B(g, 19, 20, 3, 0, 13, -9, '#f4f4f4');
        B(g, 15, 14, 2, 0, 16, -7.3, '#4f9be0');
        [[-7, -7], [7, -7], [-7, 7], [7, 7]].forEach(p => B(g, 2.5, 11, 2.5, p[0], 0, p[1], '#ffffff'));
      } else {
        const c = it.color || '#c98552';
        B(g, 18, 3, 18, 0, 11, 0, c);
        B(g, 18, 20, 3, 0, 13, -8.5, c);
        [[-7, -7], [7, -7], [-7, 7], [7, 7]].forEach(p => B(g, 3, 11, 3, p[0], 0, p[1], '#5a4636'));
      }
    },
    rug(g, it) { P(g, it.w || 100, it.d || 60, 0, 0.8, 0, it.color || '#8e5b9e'); },
    tv_stand(g) {
      B(g, 60, 12, 16, 0, 0, 0, '#7a5638');
      B(g, 64, 2.5, 18, 0, 12, 0, '#9a7556');
      B(g, 26, 3, 12, 0, 14.5, 0, '#2a2d36');
      B(g, 46, 28, 3, 0, 17, -1, '#1c1f27');
      B(g, 40, 22, 1, 0, 20, 0.8, '#4d86b0', 0, { emissive: '#1d3c55' });
      B(g, 8, 24, 8, -34, 0, 0, '#252830');
      B(g, 8, 24, 8, 34, 0, 0, '#252830');
    },
    couch(g, it) {
      const c = it.color || '#e23a45', c2 = it.color2 || c;
      B(g, 68, 12, 28, 0, 0, 0, c);
      B(g, 68, 22, 8, 0, 8, -12, c);
      B(g, 10, 20, 28, -34, 0, 0, c);
      B(g, 10, 20, 28, 34, 0, 0, c);
      B(g, 24, 5, 23, -17, 12, 2, c2);
      B(g, 24, 5, 23, 17, 12, 2, c2);
      B(g, 24, 16, 5, -17, 15, -9, c2);
      B(g, 24, 16, 5, 17, 15, -9, c2);
    },
    armchair(g, it) {
      const c = it.color || '#e23a45', c2 = it.color2 || c;
      B(g, 36, 12, 28, 0, 0, 0, c);
      B(g, 36, 22, 8, 0, 8, -12, c);
      B(g, 8, 20, 28, -18, 0, 0, c);
      B(g, 8, 20, 28, 18, 0, 0, c);
      B(g, 22, 5, 23, 0, 12, 2, c2);
      B(g, 22, 16, 5, 0, 15, -9, c2);
    },
    coffee_table(g, it) {
      B(g, 44, 3, 24, 0, 7, 0, '#f4f0ea');
      [[-18, -9], [18, -9], [-18, 9], [18, 9]].forEach(p => B(g, 3, 7, 3, p[0], 0, p[1], '#b9a58a'));
      if (it.plant) {
        C(g, 4, 3, 4, 0, 10, 0, '#d07a4a', 10);
        S(g, 5, 0, 16, 0, '#3da05a', 0.9);
        S(g, 4, 3, 18, 2, '#57b86b', 0.9);
      }
    },
    floor_lamp(g) {
      C(g, 7, 8, 2, 0, 0, 0, '#5a4636', 12);
      C(g, 1.2, 1.2, 32, 0, 2, 0, '#5a4636', 8);
      C(g, 6, 10, 10, 0, 33, 0, '#ffe6a6', 14, { emissive: '#a8873a' });
    },
    shower(g) {
      B(g, 46, 4, 46, 0, 0, 0, '#e8eef2');
      B(g, 44, 32, 2, 0, 4, 22, '#bfe3f5', 0, GLASS);
      B(g, 2, 32, 44, -22, 4, 0, '#bfe3f5', 0, GLASS);
      B(g, 2, 32, 44, 22, 4, 0, '#bfe3f5', 0, GLASS);
      [[-22, -22], [22, -22], [-22, 22], [22, 22]].forEach(p => B(g, 2.5, 34, 2.5, p[0], 2, p[1], '#c9d2da'));
      B(g, 46, 2, 2, 0, 36, 22, '#c9d2da');
      B(g, 10, 10, 2, 0, 26, -19, '#b8c2cc');
    },
    sink(g) {
      B(g, 34, 16, 16, 0, 0, 0, '#e9eef2');
      B(g, 36, 3, 18, 0, 16, 0, '#ffffff');
      B(g, 24, 2, 11, 0, 19, 0, '#cfeaff');
      B(g, 3, 7, 3, 0, 17, -6, '#b8c2cc');
      B(g, 30, 30, 1.5, 0, 20, -9.2, '#ffffff');
      B(g, 26, 26, 2, 0, 22, -8.6, '#dcf1ff', 0, { emissive: '#5a8fb0' });
    },
    toilet(g) {
      B(g, 14, 12, 18, 0, 0, 2, '#f4f7fa');
      C(g, 9, 9, 3, 0, 12, 4, '#ffffff', 14);
      C(g, 6.5, 6.5, 2, 0, 15, 4, '#e9eef2', 14);
      B(g, 20, 22, 9, 0, 0, -8, '#f4f7fa');
      B(g, 8, 2, 2, 0, 21, -3.2, '#c3ccd6');
    },
    towel(g) {
      B(g, 34, 2, 2, 0, 26, 0, '#c3ccd6');
      B(g, 22, 16, 2, 0, 12, 1.2, '#4f9be0');
      B(g, 22, 2, 2, 0, 26, 1.2, '#7dc4f2');
    },
    bathtub(g) {
      B(g, 30, 14, 62, 0, 0, 0, '#eef3f6');
      B(g, 22, 2, 52, 0, 12.5, 0, '#bfe3f5', 0, { emissive: '#356d8f' });
      B(g, 30, 2, 4, 0, 14, -30, '#d3dae0');
      B(g, 30, 2, 4, 0, 14, 30, '#d3dae0');
      C(g, 2, 2, 8, 0, 14, -27, '#b8c2cc', 8);
    },
    washer(g) {
      B(g, 28, 30, 28, 0, 0, 0, '#e9eef2');
      B(g, 28, 1.5, 28.5, 0, 14, 0, '#c3ccd6');
      const ring = C(g, 9.5, 9.5, 2, 0, 0, 14, '#3a3f4a', 18); ring.rotation.x = Math.PI / 2; ring.position.set(0, 12, 14.4);
      const glass = C(g, 7.5, 7.5, 1, 0, 0, 14, '#8fd4ff', 18, { emissive: '#2a6b9e' }); glass.rotation.x = Math.PI / 2; glass.position.set(0, 12, 15.2);
      B(g, 16, 3, 1, 0, 24, 14.2, '#4f9be0');
    },
    patio_table(g) {
      C(g, 24, 24, 3, 0, 15, 0, '#f2efe8', 20);
      C(g, 3, 3, 15, 0, 0, 0, '#b9b3a8', 10);
      C(g, 11, 13, 2, 0, 0, 0, '#b9b3a8', 14);
      S(g, 5, 0, 21, 0, '#e23a45', 0.8);
    },
    umbrella(g) {
      C(g, 1.6, 1.6, 48, 0, 18, 0, '#e8e4dc', 8);
      const can = new THREE.Mesh(new THREE.ConeGeometry(60, 16, 12), M('#ffffff'));
      can.position.set(0, 60, 0);
      g.add(can);
      C(g, 60, 60, 2, 0, 51, 0, '#4f9be0', 12);
      S(g, 3, 0, 69, 0, '#f2c21f');
    },
    lounge(g) {
      B(g, 28, 5, 60, 0, 7, 4, '#eceae4');
      [[-11, -20], [11, -20], [-11, 20], [11, 20]].forEach(p => B(g, 3, 7, 3, p[0], 0, p[1] + 2, '#b8b2a8'));
      const back = B(g, 28, 5, 22, 0, 15, -27, '#eceae4');
      back.rotation.x = -0.5;
      B(g, 22, 3, 18, 0, 12, 10, '#f7f5f0');
    },
    grill(g) {
      [[-9, -6], [9, -6], [-9, 6], [9, 6]].forEach(p => B(g, 2.5, 8, 2.5, p[0], 0, p[1], '#3a3a40'));
      B(g, 28, 12, 18, 0, 8, 0, '#2b2b33');
      B(g, 30, 4, 20, 0, 20, 0, '#3a3a44');
      B(g, 22, 2, 10, 0, 24, 4, '#e23a45');
      B(g, 14, 2, 2, 0, 18, 9.5, '#c0c4cc');
    },
    string_lights(g, it) {
      const span = it.span || 360, half = span / 2;
      B(g, 3, 44, 3, -half, 0, 0, '#7a5638');
      B(g, 3, 44, 3, half, 0, 0, '#7a5638');
      const cols = ['#ffd23f', '#ff5a5a', '#5ad1ff', '#7dff9b', '#ff9de0'];
      const n = 13;
      let prev = null;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), bx = -half + span * t, by = 44 - 7 * Math.sin(Math.PI * t);
        S(g, 2.0, bx, by, 0, cols[i % cols.length], 1, { emissive: cols[i % cols.length] });
        if (prev) {
          const dx = bx - prev[0], dy = by - prev[1], len = Math.hypot(dx, dy);
          const seg = B(g, len, 0.8, 0.8, (bx + prev[0]) / 2, (by + prev[1]) / 2 - 0.4, 0, '#3a2f28');
          seg.rotation.z = Math.atan2(dy, dx);
        }
        prev = [bx, by];
      }
    },
    serving_counter(g, it) {
      const v = it.variant || 1;
      B(g, 108, 16, 20, 0, 0, 0, '#c98a4e');
      B(g, 114, 4, 24, 0, 16, 0, '#e8b070');
      B(g, 106, 7, 2, 0, 9, 10.2, '#a86c38');
      const foods = v === 2 ? ['#e8c07a', '#e23a45', '#f2f2f2', '#8ccf5a'] : ['#f28b3a', '#d9a05a', '#e23a45', '#f2c21f'];
      for (let i = 0; i < 4; i++) {
        const px = -42 + i * 22;
        C(g, 10, 10, 1.6, px, 20, 2, '#ffffff', 14);
        S(g, 7.5, px, 24, 2, foods[i], 0.55);
      }
      if (v === 1) {
        for (let i = 0; i < 5; i++) {
          C(g, 2.2, 2.2, 9, 34 + i * 4, 20, -6, '#3da05a', 8);
          B(g, 2, 3, 2, 34 + i * 4, 29, -6, '#f2c21f');
        }
      } else {
        for (let i = 0; i < 3; i++) C(g, 4, 4, 8, -48 + i * 8, 20, -5, i === 1 ? '#5ad1ff' : '#f2c21f', 10);
      }
    },
    vending(g) {
      B(g, 26, 36, 16, 0, 0, 0, '#2f8fe0');
      B(g, 24, 3, 17, 0, 36, 0, '#e8eef2');
      B(g, 20, 24, 1, 0, 8, 8.4, '#14284a');
      const cols = ['#ff5a5a', '#ffd23f', '#7dff9b', '#5ad1ff', '#ff9de0', '#f28b3a'];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) B(g, 2.6, 3.4, 1.2, -7 + c * 3.5, 26 - r * 5, 9.1, cols[(r * 2 + c) % cols.length]);
      B(g, 4, 6, 1, 7, 9, 9.1, '#ffd23f');
      B(g, 14, 3, 1, 0, 3, 9.1, '#0c1c34');
    },
    arcade(g, it) {
      const body = it.variant === 2 ? '#3a2f5a' : '#2a2c3a';
      B(g, 28, 34, 20, 0, 0, 0, body);
      B(g, 28, 8, 3, 0, 30, 9.5, it.variant === 2 ? '#e23a45' : '#f2c21f');
      B(g, 22, 16, 1.5, 0, 16, 9.6, '#63c7ff', 0, { emissive: '#2a6b9e' });
      B(g, 24, 3, 8, 0, 11, 13, '#1a1c26');
      C(g, 1.2, 1.2, 6, -6, 14, 13, '#e23a45', 8);
      S(g, 2.2, -6, 21, 13, '#ffd23f');
      C(g, 2, 2, 1.6, 5, 14, 13, '#5ad1ff', 8);
      C(g, 2, 2, 1.6, 9, 14, 13, '#7dff9b', 8);
    },
    pool_table(g) {
      B(g, 80, 10, 44, 0, 6, 0, '#7a4a2a');
      [[-34, -17], [34, -17], [-34, 17], [34, 17]].forEach(p => B(g, 6, 6, 6, p[0], 0, p[1], '#5e3620'));
      B(g, 74, 2, 38, 0, 16, 0, '#2f9e5a', 0, { emissive: '#0f3a20' });
      B(g, 80, 2, 3, 0, 16, -20.5, '#5e3620');
      B(g, 80, 2, 3, 0, 16, 20.5, '#5e3620');
      B(g, 3, 2, 44, -39.5, 16, 0, '#5e3620');
      B(g, 3, 2, 44, 39.5, 16, 0, '#5e3620');
      [[-35, -18], [35, -18], [-35, 18], [35, 18], [-35, 0], [35, 0]].forEach(p => { const po = C(g, 3, 3, 1.2, 0, 17.4, 0, '#1a1a1a', 10); po.position.set(p[0], 17.4, p[1]); });
      const balls = [['#ffffff', -8, 0], ['#ffd23f', -3, 3], ['#e23a45', -4, 4], ['#3b82f6', 3, -4], ['#f28b3a', -5, -3], ['#9b59b6', 9, 0]];
      balls.forEach(b => S(g, 2.6, b[1], 19.6, b[2], b[0]));
      const cue = C(g, 0.9, 0.9, 40, 20, 0, -2, '#e8d9b8', 6);
      cue.rotation.z = Math.PI / 2;
      cue.position.set(20, 19.6, -2);
    },
    foosball(g) {
      [[-22, -10], [22, -10], [-22, 10], [22, 10]].forEach(p => B(g, 4, 12, 4, p[0], 0, p[1], '#5e3620'));
      B(g, 54, 6, 28, 0, 12, 0, '#7a4a2a');
      B(g, 46, 1, 20, 0, 18, 0, '#2f9e5a', 0, { emissive: '#0f3a20' });
      for (let i = 0; i < 6; i++) {
        const rz = -15 + i * 6;
        const rod = C(g, 0.9, 0.9, 64, 0, 19, rz, '#c0c4cc', 6);
        rod.rotation.z = Math.PI / 2;
        rod.position.set(0, 19.5, rz);
        for (let j = 0; j < 3; j++) B(g, 2.6, 5, 2.6, -15 + j * 15, 16, rz, i % 2 ? '#e23a45' : '#3b82f6');
      }
    },
    cinema_screen(g) {
      B(g, 128, 50, 4, 0, 4, -1, '#262b3e');
      B(g, 118, 40, 1, 0, 9, 1.2, '#e6eef8', 0, { emissive: '#7f93b0' });
      B(g, 128, 4, 6, 0, 54, -0.5, '#c9973f');
    },
    cinema_seat(g) {
      B(g, 112, 10, 28, 0, 0, 0, '#3a1622');
      B(g, 112, 22, 8, 0, 10, -12, '#4a1d2c');
      B(g, 8, 18, 28, -58, 0, 0, '#4a1d2c');
      B(g, 8, 18, 28, 58, 0, 0, '#4a1d2c');
      for (let i = -1; i <= 1; i++) {
        B(g, 34, 5, 22, i * 36, 10, 2, '#a3243f');
        B(g, 34, 16, 5, i * 36, 14, -8.5, '#b82b49');
      }
    },
    popcorn(g) {
      B(g, 22, 14, 14, 0, 0, 0, '#e23a45');
      B(g, 22, 3, 14.5, 0, 4, 0, '#ffffff');
      B(g, 22, 3, 14.5, 0, 10, 0, '#ffffff');
      B(g, 2.5, 2, 2.5, -9, 14, 0, '#5e3620');
      B(g, 2.5, 2, 2.5, 9, 14, 0, '#5e3620');
      S(g, 5, -4, 17, 0, '#fff2c4');
      S(g, 5, 4, 17, 0, '#ffe9a8');
      S(g, 4, 0, 19, 2, '#fff2c4');
    },
    clock(g) {
      const rim = C(g, 10, 10, 2, 0, 0, 0, '#3a2f3e', 20);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 26, 0);
      const face = C(g, 8.4, 8.4, 1, 0, 0, 0, '#ffffff', 20);
      face.rotation.x = Math.PI / 2;
      face.position.set(0, 26, 1.2);
      const hh = B(g, 1.6, 6, 0.8, 0, 26, 1.9, '#2a2a33');
      hh.position.set(1.4, 28.4, 1.9);
      hh.rotation.z = -0.5;
      const mh = B(g, 1.4, 8, 0.8, 0, 26, 1.9, '#2a2a33');
      mh.position.set(0, 29, 1.9);
    },
    water_cooler(g) {
      B(g, 15, 20, 15, 0, 0, 0, '#e8eef2');
      B(g, 12, 3, 13, 0, 20, 0, '#3b82d6');
      C(g, 6, 6, 14, 0, 23, 0, '#7fc4ef', 14, { transparent: true, opacity: 0.8 });
      B(g, 3, 3, 2, -3, 12, 8, '#3b82d6');
      B(g, 3, 3, 2, 3, 12, 8, '#e23a45');
    },
    doormat(g) {
      P(g, 46, 28, 0, 0.9, 0, '#8a5a3a');
      P(g, 38, 20, 0, 1.0, 0, '#c98a52');
    },
    panel(g, it) {
      const v = it.variant || 1;
      B(g, 36, 32, 8, 0, 0, 0, '#6f7788');
      B(g, 30, 24, 1, 0, 4, 4.3, v === 2 ? '#3f4658' : '#4a5162');
      const wc = v === 2 ? ['#ffd23f', '#e23a45', '#5ad1ff'] : ['#e23a45', '#5ad1ff', '#7dff9b'];
      B(g, 22, 2, 1, 0, 22, 5, wc[0]);
      B(g, 16, 2, 1, -3, 18, 5, wc[1]);
      B(g, 20, 2, 1, 1, 14, 5, wc[2]);
      S(g, 2, -10, 8, 5.4, '#7dff9b', 1, { emissive: '#2f9e5a' });
      S(g, 2, -4, 8, 5.4, '#ffd23f', 1, { emissive: '#a8873a' });
    },
    generator(g) {
      [[-26, -9], [26, -9], [-26, 9], [26, 9]].forEach(p => B(g, 4, 4, 4, p[0], 0, p[1], '#3a3f4e'));
      B(g, 64, 22, 26, 0, 4, 0, '#5f6878');
      B(g, 64, 4, 27, 0, 8, 0, '#f2c21f');
      B(g, 30, 10, 1, -10, 12, 13.4, '#3f4658');
      C(g, 4, 4, 12, 24, 26, 0, '#8a93a6', 10);
      S(g, 2.2, -22, 21, 13.6, '#7dff9b', 1, { emissive: '#2f9e5a' });
      S(g, 2.2, -15, 21, 13.6, '#e23a45', 1, { emissive: '#7a1a24' });
    },
    crate(g) {
      B(g, 26, 26, 26, 0, 0, 0, '#b98a55');
      B(g, 27, 3, 27, 0, 2, 0, '#d2a670');
      B(g, 27, 3, 27, 0, 21, 0, '#d2a670');
      B(g, 4, 26, 27, -11, 0, 0, '#d2a670');
      B(g, 4, 26, 27, 11, 0, 0, '#d2a670');
      B(g, 12, 12, 1, 0, 7, 13.3, '#8a6a42');
    },
    barrel(g) {
      C(g, 11, 11, 24, 0, 0, 0, '#8a6a4a', 14);
      C(g, 12, 12, 2.5, 0, 4, 0, '#5e4630', 14);
      C(g, 12, 12, 2.5, 0, 17, 0, '#5e4630', 14);
    },
    fridge(g) {
      B(g, 28, 38, 24, 0, 0, 0, '#e9eef2');
      B(g, 28, 1.5, 24.5, 0, 20, 0, '#c3ccd6');
      B(g, 3, 12, 2, -9, 24, 12.4, '#9aa5b3');
      B(g, 3, 8, 2, -9, 6, 12.4, '#9aa5b3');
      B(g, 12, 5, 1, 4, 30, 12.2, '#4f9be0');
    },
    counter(g, it) {
      const v = it.variant || 'plain';
      B(g, 78, 16, 18, 0, 0, 0, '#eef1f5');
      B(g, 80, 2.5, 20, 0, 16, 0, '#d9dee6');
      B(g, 36, 8, 2, -19, 4, 9.4, '#cdd5df');
      B(g, 36, 8, 2, 19, 4, 9.4, '#cdd5df');
      if (v === 'sink') {
        B(g, 34, 1.5, 13, 0, 18.5, 0, '#9fb6c9');
        B(g, 28, 1, 10, 0, 19.2, 0, '#6f8ea8');
        B(g, 3, 8, 3, 0, 18, -7, '#b8c2cc');
        B(g, 2.5, 2.5, 8, 0, 25, -3, '#b8c2cc');
      } else if (v === 'stove') {
        B(g, 40, 2, 15, 0, 18.5, 0, '#2b2d35');
        [[-11, -4], [11, -4], [-11, 4], [11, 4]].forEach(p => {
          const b = C(g, 5, 5, 1, 0, 0, 0, '#3f4350', 12);
          b.position.set(p[0], 21, p[1]);
        });
        C(g, 6, 6, 8, 26, 18.5, -2, '#9aa3b3', 12);
      } else {
        B(g, 14, 12, 10, 18, 18.5, 0, '#2b2f3a');
        B(g, 9, 6, 1, 18, 23, 5.2, '#8fd4ff', 0, { emissive: '#2a6b9e' });
        S(g, 2, 18, 33, 0, '#e23a45');
        C(g, 3, 3, 6, -22, 18.5, 0, '#c98a4e', 10);
      }
    },
    trash(g) {
      C(g, 8, 7, 18, 0, 0, 0, '#8a8f9a', 12);
      C(g, 9, 9, 2, 0, 18, 0, '#6f7480', 12);
      B(g, 4, 1.5, 2, 0, 20, 0, '#4a4f5a');
    },
    dining_table(g) {
      B(g, 66, 4, 36, 0, 14, 0, '#b9773f');
      B(g, 68, 1.5, 38, 0, 18, 0, '#c98a52');
      [[-26, -12], [26, -12], [-26, 12], [26, 12]].forEach(p => B(g, 4, 14, 4, p[0], 0, p[1], '#8a5a30'));
    },
    fruit_bowl(g) {
      C(g, 11, 8, 4, 0, 19.5, 0, '#f4efe6', 14);
      S(g, 4, -4, 26, 0, '#e23a45');
      S(g, 4, 4, 26, 0, '#f2c21f');
      S(g, 4, 0, 26, 4, '#7dff9b');
      S(g, 4, 0, 30, 0, '#f28b3a');
    }
  };
  FURN.sofa_blue = FURN.couch;

  /* zemin dokuları */
  const texCache = {};
  function floorTexFor(r) {
    const key = r.key + '|' + (r.floor || '') + '|' + (r.floorColor || '') + '|' + (r.color || '') + '|' + (r.color2 || '');
    if (texCache[key]) return texCache[key];
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const kind = r.floor || 'concrete';
    const base = r.floorColor || r.color || '#cccccc';
    c.fillStyle = base;
    c.fillRect(0, 0, 128, 128);
    if (kind === 'checker') {
      c.fillStyle = r.color2 || r.color;
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) if ((x + y) % 2 === 0) c.fillRect(x * 64, y * 64, 64, 64);
      c.fillStyle = 'rgba(255,255,255,0.07)';
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) if ((x + y) % 2 === 1) c.fillRect(x * 64, y * 64, 64, 64);
      c.strokeStyle = 'rgba(0,0,0,0.10)';
      c.lineWidth = 2;
      for (let i = 0; i <= 2; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 128); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(128, i * 64); c.stroke(); }
    } else if (kind === 'wood') {
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
        c.fillRect(0, i * 32, 128, 32);
        c.fillStyle = 'rgba(0,0,0,0.18)';
        c.fillRect(0, i * 32, 128, 2);
        c.fillRect((i % 2 ? 40 : 96), i * 32, 2, 32);
      }
      c.fillStyle = 'rgba(255,255,255,0.05)';
      c.fillRect(0, 1, 128, 1);
    } else if (kind === 'tile') {
      c.strokeStyle = 'rgba(0,0,0,0.16)';
      c.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 128); c.stroke(); c.beginPath(); c.moveTo(0, i * 32); c.lineTo(128, i * 32); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fillRect(0, 0, 128, 16);
    } else if (kind === 'patio') {
      c.strokeStyle = 'rgba(0,0,0,0.14)';
      c.lineWidth = 3;
      for (let i = 0; i <= 2; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 128); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(128, i * 64); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fillRect(4, 4, 56, 56); c.fillRect(68, 68, 56, 56);
    } else {
      let seed = 12345;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (let i = 0; i < 260; i++) {
        c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
        c.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 3, 2 + rnd() * 3);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (tex.colorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    texCache[key] = tex;
    return tex;
  }

  function buildItem(parent, it) {
    const fn = FURN[it.name];
    if (!fn) return;
    const g = new THREE.Group();
    g.position.set(it.x, 0, it.z);
    if (it.rot) g.rotation.y = it.rot;
    fn(g, it);
    parent.add(g);
  }
  function buildFurniture3D(fl) {
    const LAYOUT = window.FLOREX_FURNITURE || { layoutRoom: function () { return []; } };
    fl.rooms.forEach(r => LAYOUT.layoutRoom(r).forEach(f => buildItem(floorGroup, f)));
  }

  function buildScene(floorIdx) {
    if (floorGroup) { scene.remove(floorGroup); floorGroup = null; }
    currentFloorIdx = floorIdx;
    floorGroup = new THREE.Group();
    scene.add(floorGroup);
    buttonDome = null;
    const fl = MAPS.floors[floorIdx];

    // dış zemin (duvarların dışı)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAPS.W + 900, MAPS.H + 900), M('#121728'));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(MAPS.W / 2, -1.5, MAPS.H / 2);
    floorGroup.add(ground);

    // oda zeminleri
    fl.rooms.forEach(r => {
      const tile = r.floor === 'checker' ? 70 : r.floor === 'wood' ? 104 : r.floor === 'tile' ? 60 : r.floor === 'patio' ? 92 : 120;
      const iw = r.w, ih = r.h;
      const src = floorTexFor(r);
      const tx = src.clone();
      tx.needsUpdate = true;
      tx.repeat.set(Math.max(1, iw / tile), Math.max(1, ih / tile));
      const mat = new THREE.MeshLambertMaterial({ map: tx });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(iw, ih), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(r.x + r.w / 2, 0.05, r.y + r.h / 2);
      floorGroup.add(m);
    });

    // duvarlar: kesit (dollhouse) görünümü -> gövde + renkli üst şerit + süpürgelik
    const findRoom = (x, y) => fl.rooms.find(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    fl.walls.forEach(w => {
      const cx = w[0] + w[2] / 2, cz = w[1] + w[3] / 2;
      const rm = findRoom(cx, cz);
      const wallC = rm ? (rm.wall || '#e8d4d8') : '#1b2138';
      const trimC = rm ? (rm.trim || '#ffffff') : '#2e3757';
      B(floorGroup, w[2], WALL_H, w[3], cx, 0, cz, wallC);
      B(floorGroup, w[2] + 0.8, 3, w[3] + 0.8, cx, WALL_H, cz, trimC);
      B(floorGroup, w[2] + 0.8, 4, w[3] + 0.8, cx, 0, cz, trimC);
    });

    // Kafeterya: yuvarlak masa + ortasında kırmızı acil toplantı butonu
    const tb = fl.table;
    if (tb) {
      C(floorGroup, 30, 36, 7, tb.x, 0, tb.y, '#7a4a24', 20);
      C(floorGroup, 14, 22, 28, tb.x, 7, tb.y, '#8a5a2e', 20);
      C(floorGroup, tb.r + 4, tb.r + 4, 5, tb.x, 34, tb.y, '#8a5a2e', 12);
      C(floorGroup, tb.r, tb.r, 6, tb.x, 37, tb.y, '#d2955a', 12);
      C(floorGroup, tb.r - 5, tb.r - 5, 1.5, tb.x, 43, tb.y, '#e0a76c', 12);
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 10;
        const sx = tb.x + Math.cos(a) * (tb.r + 17), sz = tb.y + Math.sin(a) * (tb.r + 17);
        C(floorGroup, 11, 11, 4, sx, 13, sz, '#b9773f', 14);
        C(floorGroup, 4, 5, 13, sx, 0, sz, '#7a4a24', 10);
      }
      C(floorGroup, 30, 32, 5, tb.x, 44.5, tb.y, '#2a2228', 28);
      C(floorGroup, 25, 25, 4, tb.x, 49.5, tb.y, '#b8bcc6', 28);
      C(floorGroup, 22, 24, 5, tb.x, 53.5, tb.y, '#c41828', 28, { emissive: '#5a0008' });
      buttonDome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M('#ff2a38', { emissive: '#7a000c' }));
      buttonDome.position.set(tb.x, 58.5, tb.y);
      buttonDome.scale.y = 0.6;
      floorGroup.add(buttonDome);
    }

    // Görev işaretleri (sadece kendi görevlerimiz görünür)
    taskMarkers = [];
    (MAPS.tasks || []).forEach(st => {
      const grp = new THREE.Group();
      grp.position.set(st.x, 0, st.y);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(22, 3.5, 8, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1.4;
      grp.add(ring);
      const boxMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
      boxMat.depthTest = false;
      const box = new THREE.Mesh(new THREE.OctahedronGeometry(11), boxMat);
      box.position.y = 42;
      box.renderOrder = 6;
      grp.add(box);
      grp.userData.taskId = st.id;
      floorGroup.add(grp);
      taskMarkers.push(grp);
    });

    buildFurniture3D(fl);
  }
  /* karakter sprite yönetimi */
  const charCanvas = {};
  const charTexture = {};
  const charSprite = {};
  function ensureCharSprite(pid) {
    if (charSprite[pid]) return charSprite[pid];
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
    charCanvas[pid] = cv;
    const tex = new THREE.CanvasTexture(cv);
    if (tex.colorSpace !== undefined && THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    charTexture[pid] = tex;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    mat.depthTest = false;
    mat.alphaTest = 0.02;
    const sp = new THREE.Sprite(mat);
    sp.scale.set(72, 72, 1);
    sp.renderOrder = 8;
    charSprite[pid] = sp;
    scene.add(sp);
    return sp;
  }
  function drawCharToCanvas(pid, p, pos, ts) {
    const cv = charCanvas[pid]; if (!cv) return;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    const info = pInfo(p.id);
    const isMe = p.id === meId;
    const dead = !p.a;
    const eq = (info && info.equipped) || {};
    F.drawChar(c, {
      x: 64, y: 112,
      body: F.colorHex(eq.color),
      head: skinColor(eq.skin),
      hat: eq.hat || 'hat_none',
      shoes: eq.shoes || 'shoe_none',
      dead,
      walk: view.walk[p.id] || 0,
      moving: !!view.moving[p.id],
      gait: view.gait[p.id] || 0,
      t: ts,
      weapon: null,
      scale: 1
    });
    if (charTexture[pid]) charTexture[pid].needsUpdate = true;
  }

  function draw(ts) {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    if (!renderer) return;
    const mePos = view.pos[meId];
    const floorIdx = mePos ? mePos.f : 0;
    if (floorIdx !== currentFloorIdx) buildScene(floorIdx);
    // guns/bodies as simple markers
    // update character sprites
    const seen = new Set();
    view.players.forEach(p => {
      const pos = view.pos[p.id];
      if (!pos || pos.f !== floorIdx) { if (charSprite[p.id]) charSprite[p.id].visible = false; return; }
      seen.add(p.id);
      const sp = ensureCharSprite(p.id);
      sp.visible = true;
      sp.position.set(pos.x, 36, pos.y);
      drawCharToCanvas(p.id, p, pos, ts);
    });
    Object.keys(charSprite).forEach(pid => { if (!seen.has(pid)) charSprite[pid].visible = false; });
    // camera follow
    if (mePos) {
      const tx = mePos.x, tz = mePos.y;
      const dist = 215, height = 400;
      camera.position.set(tx, height, tz + dist);
      camera.lookAt(tx, 0, tz - 6);
    } else {
      camera.position.set(MAPS.W/2, 400, MAPS.H/2 + 215);
      camera.lookAt(MAPS.W/2, 0, MAPS.H/2 - 6);
    }
    // görev işaretleri: kendi görevlerim, dönerek
    const myTaskMap = {};
    (view.tasks || []).forEach(tk => { myTaskMap[tk.id] = tk; });
    const meSpriteP = view.players.find(p => p.id === meId);
    const meAliveNow = !!(meSpriteP && meSpriteP.a);
    const canTasks = meAliveNow && (F.role || 'innocent') !== 'killer';
    if (buttonDome) { const s = 1 + Math.sin(ts * 0.005) * 0.05; buttonDome.scale.set(s, 0.6 * s, s); }
    taskMarkers.forEach(m => {
      const tk = myTaskMap[m.userData.taskId];
      m.visible = !!(canTasks && tk && !tk.done);
      if (m.visible) {
        const b = m.children[1];
        if (b) { b.rotation.y = ts * 0.002; b.position.y = 42 + Math.sin(ts * 0.004) * 4; }
      }
    });
    resize();
    renderer.render(scene, camera);
  }

  /* ---------- HUD ---------- */
  function feedHTML() {
    const now = Date.now();
    feed = feed.filter(f => now - f.ts < 6500);
    return feed.map((f, i) => '<div class="feed-item" style="opacity:' + Math.max(0.25, 1 - (now - f.ts) / 6500).toFixed(2) + '">' + E(f.text) + '</div>').join('');
  }

  function renderTasksHud() {
    const box = document.getElementById('hudTasks');
    const fill = document.getElementById('hudProgressFill');
    const lab = document.getElementById('hudProgressLabel');
    if (!box) return;
    const pr = view.progress || { done: 0, total: 0 };
    if (lab) lab.textContent = t('totalProgress') + ' ' + pr.done + '/' + pr.total;
    if (fill) fill.style.width = (pr.total ? Math.round((pr.done / pr.total) * 100) : 0) + '%';
    const mine = view.tasks || [];
    if (!mine.length) { box.innerHTML = ''; return; }
    const isKiller = (F.role || 'innocent') === 'killer';
    let h = '<div class="hud-tasks-title">' + E(t('tasksTitle')) + (isKiller ? ' <span class="ht-fake">(' + E(lname({ tr: 'sahte', en: 'fake' })) + ')</span>' : '') + '</div>';
    mine.forEach(tk => {
      const st = (MAPS.tasks || []).find(x => x.id === tk.id);
      if (!st) return;
      h += '<div class="hud-task' + (tk.done ? ' done' : '') + '"><span class="ht-ic">' + F.icon(tk.done ? 'check' : 'quests') + '</span><span class="ht-name">' + E(lname(st.name)) + '</span><span class="ht-prog">(' + (tk.done ? 1 : 0) + '/1)</span></div>';
    });
    box.innerHTML = h;
  }
  function currentRoomName() {
    const mpos = view.pos[meId];
    const fl = MAPS.floors[mpos ? mpos.f : 0] || MAPS.floors[0];
    if (mpos && fl && fl.rooms) {
      const r = fl.rooms.find(rm => mpos.x >= rm.x && mpos.x <= rm.x + rm.w && mpos.y >= rm.y && mpos.y <= rm.y + rm.h);
      if (r) return lname(r.name);
    }
    return fl ? lname(fl.name) : '';
  }

  function updateHud() {
    const timer = document.getElementById('hudTimer');
    if (!timer) return;
    const tl = Math.max(0, view.timeLeft || 0);
    timer.innerHTML = F.icon('clock') + ' ' + Math.floor(tl / 60) + ':' + String(tl % 60).padStart(2, '0');
    const alive = view.players.filter(p => p.a).length;
    document.getElementById('hudAlive').innerHTML = F.icon('heart') + ' ' + t('alive', { n: alive });
    document.getElementById('hudFloor').innerHTML = F.icon('house') + ' ' + E(currentRoomName());
    const roomEl = document.getElementById('hudRoom');
    if (roomEl) roomEl.textContent = currentRoomName();

    const roleEl = document.getElementById('hudRole');
    const r = F.role || 'innocent';
    roleEl.className = 'hud-role r-' + r;
    roleEl.innerHTML = '<span class="role-ic">' + F.icon(F.roleEmoji(r)) + '</span><b>' + E(F.roleLabel(r)) + '</b>';

    const btn = document.getElementById('hudAction');
    const meP = view.players.find(p => p.id === meId);
    const inMeeting = !!view.meeting;
    if (btn) {
      const aliveMe = !!(meP && meP.a && view.state === 'playing' && !inMeeting && !taskUI);
      let show = false, cls = 'action-btn', html = '';
      if (aliveMe) {
        if (r !== 'killer' && view.emergencyReady && nearButton()) {
          show = true; cls = 'action-btn r-emergency';
          html = F.icon('flag') + '<span>' + E(t('emergencyAction')) + (localCd > 0 ? ' ' + localCd.toFixed(1) : '') + '</span>';
        } else {
          const st = r !== 'killer' ? nearStation() : null;
          if (st) {
            show = true; cls = 'action-btn r-task';
            html = F.icon('quests') + '<span>' + E(t('taskAction')) + '</span>';
          } else if (r === 'killer' || r === 'sheriff' || r === 'rescuer') {
            show = true; cls = 'action-btn r-' + r + (localCd > 0 ? ' cd' : '');
            html = localCd > 0 ? F.icon('hourglass') + '<span>' + localCd.toFixed(1) + '</span>' : (r === 'killer' ? F.icon('knife') + '<span>' + t('actionKill') + '</span>' : F.icon('gun') + '<span>' + t('actionShoot') + '</span>');
          }
        }
      }
      if (!show) btn.classList.add('hidden');
      else { btn.classList.remove('hidden'); btn.className = cls; btn.innerHTML = html; }
    }
    // Rapor et: sadece masum/şerif (kurtarıcı dahil) yakındaki bedeni bildirebilir.
    const rpt = document.getElementById('hudReport');
    if (rpt) {
      let nearBody = null;
      const mpos = view.pos[meId];
      if (!inMeeting && meP && meP.a && view.state === 'playing' && r && r !== 'killer' && mpos) {
        let bd = 82;
        (view.bodies || []).forEach(b => {
          if (!b.reportable || b.f !== mpos.f) return;
          const d = Math.hypot(b.x - mpos.x, b.y - mpos.y);
          if (d < bd) { bd = d; nearBody = b; }
        });
      }
      if (nearBody) {
        rpt.classList.remove('hidden');
        rpt.dataset.body = nearBody.id;
        rpt.innerHTML = F.icon('flag') + '<span>' + E(t('reportBody')) + '</span>';
      } else {
        rpt.classList.add('hidden');
        rpt.dataset.body = '';
      }
    }
    if (view.meeting) {
      const mt = document.getElementById('mtTimer');
      if (mt) {
        mt.textContent = fmtSec(view.meeting.timeLeft);
        mt.classList.toggle('low', (view.meeting.timeLeft || 0) <= 15);
      }
    }
    const deadEl = document.getElementById('hudDead');
    if (deadEl) {
      const show = view.state === 'playing' && meP && !meP.a;
      deadEl.classList.toggle('hidden', !show);
      deadEl.innerHTML = F.icon('ghost') + ' ' + E(t('youDied'));
    }
    const hint = document.querySelector('.hud-hint');
    if (hint) hint.textContent = F.isTouch ? t('controlsTouch') : t('controlsKb');
    const fEl = document.getElementById('hudFeed');
    if (fEl) fEl.innerHTML = feedHTML();
    renderTasksHud();
    if (resultShown) {
      const c = document.getElementById('resultCount');
      if (c) c.textContent = t('waitingGarden', { n: Math.max(0, Math.ceil((endedAt - Date.now()) / 1000)) });
    }
  }

  function renderResult() {
    const el = document.getElementById('hudResult');
    if (!el || !view.results || !view.result) return;
    const winner = view.result;
    const meRes = view.results[meId];
    const reasonText = view.reason === 'time' ? t('timeUp') : view.reason === 'tasks' ? t('allTasks') : winner === 'killers' ? t('allGood') : t('allKillers');
    const room = F.currentRoom;
    const rows = Object.entries(view.results).map(([id, r]) => {
      const info = (room && room.players.find(p => p.id === id)) || { name: '?', frame: 'frame_default' };
      return '<div class="result-row ' + (r.won ? 'won' : 'lost') + '">' + F.avatar(info, 34) +
        '<span class="rr-name">' + E(info.name) + '</span>' +
        '<span class="rr-role">' + F.icon(F.roleEmoji(r.role)) + ' ' + E(F.roleLabel(r.role)) + '</span>' +
        '<span class="rr-won">' + F.icon(r.won ? 'leaderboard' : 'skull') + '</span></div>';
    }).join('');
    el.innerHTML = '<div class="result-card ' + winner + '">' +
      '<div class="result-banner">' + (winner === 'killers' ? F.icon('knife') + ' ' + E(t('killerWin')) : F.icon('innocent') + ' ' + E(t('innocentWin'))) + '</div>' +
      '<p class="center muted">' + E(reasonText) + '</p>' +
      (meRes ? '<div class="result-reward ' + (meRes.won ? 'won' : 'lost') + '">' + E(meRes.won ? t('youWon', { xp: meRes.xp != null ? meRes.xp : 80 }) : t('youLost', { xp: meRes.xp != null ? meRes.xp : 30 })) + '</div>' : '') +
      '<div class="result-list">' + rows + '</div>' +
      '<div class="center muted small" id="resultCount"></div></div>';
    el.classList.remove('hidden');
    updateHud();
  }

  /* ---------- döngü ---------- */
  function frame(ts) {
    if (!running) return;
    if (document.hidden) { rafId = requestAnimationFrame(frame); return; }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (localCd > 0) localCd = Math.max(0, localCd - dt);
    const k = Math.min(1, dt * 12);
    const gk = Math.min(1, dt * 9);
    const canWalk = view.state === 'playing' && !view.meeting && !taskUI;
    const inDx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const inDy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    view.players.forEach(p => {
      const cur = view.pos[p.id];
      if (!cur) return;
      if (cur.f !== p.f) { cur.f = p.f; cur.x = p.x; cur.y = p.y; view.moving[p.id] = false; return; }
      if (p.id === meId) {
        // kendi karakter: sunucuyu beklemeden anında yürü, sunucu konumu sonradan düzeltir
        const hasInput = canWalk && !!(inDx || inDy);
        if (hasInput) {
          const l = Math.hypot(inDx, inDy) || 1;
          const sp = (p.a ? 145 : 175) * dt;
          const fl = MAPS.floors[cur.f];
          const nx = cur.x + (inDx / l) * sp, ny = cur.y + (inDy / l) * sp;
          if (!hitsWall(fl, nx, cur.y, 13)) cur.x = nx;
          if (!hitsWall(fl, cur.x, ny, 13)) cur.y = ny;
        }
        // Sunucu ile aradaki farkı yavaşça kapat; asla geri sıçrama yapma.
        const err = Math.hypot(p.x - cur.x, p.y - cur.y);
        if (err > 140) { cur.x = p.x; cur.y = p.y; }
        else if (hasInput) {
          if (err > 60) {
            const cs = Math.min(err, 70 * dt);
            cur.x += (p.x - cur.x) / err * cs;
            cur.y += (p.y - cur.y) / err * cs;
          }
        } else if (err > 1.5) {
          const cs = Math.min(err, Math.max(err * Math.min(1, dt * 8), 40 * dt));
          cur.x += (p.x - cur.x) / err * cs;
          cur.y += (p.y - cur.y) / err * cs;
        }
        view.moving[p.id] = hasInput;
      } else {
        const d = Math.hypot(p.x - cur.x, p.y - cur.y);
        if (d > 90) { cur.x = p.x; cur.y = p.y; view.moving[p.id] = false; }
        else {
          view.moving[p.id] = d > 0.6;
          cur.x += (p.x - cur.x) * k;
          cur.y += (p.y - cur.y) * k;
        }
      }
      if (view.moving[p.id]) view.walk[p.id] = (view.walk[p.id] || 0) + dt;
    });
    // yürüme animasyonu yumuşak başlar ve yumuşak durur (takılma olmasın)
    view.players.forEach(p => {
      const gt = view.moving[p.id] ? 1 : 0;
      const gc = view.gait[p.id] || 0;
      let ng = gc + (gt - gc) * gk;
      if (ng < 0.01 && !gt) ng = 0;
      view.gait[p.id] = ng;
    });
    draw(ts);
    updateHud();
    rafId = requestAnimationFrame(frame);
  }

  /* ---------- olaylar ---------- */
  function addFeed(text) {
    feed.push({ text, ts: Date.now() });
    if (feed.length > 5) feed.shift();
  }

  function onGame(s) {
    if (!F.gameVisible()) {
      if (s.state === 'playing' && F.currentRoom) F.showGameScreen();
      else return;
    }
    if (s.state === 'playing' && resultShown) {
      resultShown = false; endedAt = 0; feed = [];
      view.pos = {}; view.results = null; view.result = null; view.walk = {}; view.moving = {}; view.gait = {};
      const r = document.getElementById('hudResult');
      if (r) { r.classList.add('hidden'); r.innerHTML = ''; }
    }
    const prevMeeting = view.meeting;
    view.state = s.state;
    view.timeLeft = s.timeLeft;
    view.result = s.result || null;
    view.reason = s.reason || view.reason || '';
    view.players = s.players || [];
    view.guns = s.guns || [];
    view.bodies = s.bodies || [];
    view.alive = s.alive || [];
    view.tasks = s.myTasks || [];
    view.progress = s.progress || { done: 0, total: 0 };
    view.emergencyReady = !!s.myEmergencyReady;
    view.meeting = s.meeting || null;
    if (view.meeting && !prevMeeting) openMeetingUI();
    else if (!view.meeting && prevMeeting) closeMeetingUI();
    else if (view.meeting) syncMeetingUI();
    if (taskUI) {
      const tk = (view.tasks || []).find(x => x.id === taskUI.taskId);
      const mp = view.players.find(p => p.id === meId);
      if (view.meeting || view.state !== 'playing' || !mp || !mp.a || (tk && tk.done)) closeTaskUI();
    }
    const seen = new Set();
    view.players.forEach(p => {
      seen.add(p.id);
      const cur = view.pos[p.id];
      const lim = p.id === meId ? 140 : 80;
      if (!cur || cur.f !== p.f || Math.hypot(p.x - cur.x, p.y - cur.y) > lim) view.pos[p.id] = { x: p.x, y: p.y, f: p.f };
    });
    Object.keys(view.pos).forEach(id => { if (!seen.has(id)) { delete view.pos[id]; delete view.walk[id]; delete view.moving[id]; delete view.gait[id]; } });
    if (s.results) {
      view.results = s.results;
      if (!resultShown) { resultShown = true; endedAt = Date.now(); renderResult(); }
    }
  }

  function onEvent(ev) {
    const room = F.currentRoom;
    if (!room) return;
    const nm = (id) => { const p = room.players.find(x => x.id === id); return p ? p.name : '?'; };
    if (ev.type === 'shot') addFeed(t('eventShot', { name: nm(ev.by) }));
    else if (ev.type === 'death') addFeed(t('eventDeath', { name: nm(ev.target) }));
    else if (ev.type === 'pickup') addFeed(t('eventPickup', { name: nm(ev.by) }));
    else if (ev.type === 'report') addFeed(t('eventReport', { name: nm(ev.by) }));
    else if (ev.type === 'emergency') addFeed(t('eventEmergency', { name: nm(ev.by) }));
    else if (ev.type === 'alltasks') addFeed(t('allTasks'));
    else if (ev.type === 'task' && ev.by === meId) {
      const st = (MAPS.tasks || []).find(x => x.id === ev.taskId);
      if (st) addFeed(t('taskDone', { name: lname(st.name) }));
    }
  }

  /* ---------- görev mini oyunları (Among Us tarzı kısa görevler) ---------- */
  /* Emoji yok: her parça elle çizilmiş SVG görsel. */
  const TASK_ART = {
    apple: '<svg viewBox="0 0 64 64"><path d="M32 17c-5-5-17-6-21 4-5 13 3 33 13 37 4 2 5-1 8-1s4 3 8 1c10-4 18-24 13-37-4-10-16-9-21-4z" fill="#d6312b"/><path d="M32 18c-2-4-1-9 3-12" stroke="#6b3e1f" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M36 10c4-5 11-5 13-3-1 4-6 8-13 6z" fill="#2f9e44"/><path d="M18 24c1-5 5-7 8-6" stroke="#ff8a80" stroke-width="4" stroke-linecap="round" fill="none" opacity=".65"/></svg>',
    banana: '<svg viewBox="0 0 64 64"><path d="M11 13c1 22 12 39 34 42 6 1 11-1 12-4-1-3-5-3-9-4C31 43 20 29 18 12c-1-4-7-3-7 1z" fill="#f4c21f"/><path d="M17 15c2 15 13 29 29 35" fill="none" stroke="#ffe98a" stroke-width="4" stroke-linecap="round"/><path d="M9 10l7 4-2 5-6-4z" fill="#6b4423"/><path d="M51 50l6 3-2 4-5-3z" fill="#6b4423"/></svg>',
    strawberry: '<svg viewBox="0 0 64 64"><path d="M32 14c-10 0-19 5-19 13 0 12 11 23 19 29 8-6 19-17 19-29 0-8-9-13-19-13z" fill="#e0382e"/><path d="M32 13c-3-5-10-6-14-4 1 4 5 6 9 6-1 4-5 6-9 5 4 6 10 6 14 1 4 5 10 5 14-1-4 1-8-1-9-5 4 0 8-2 9-6-4-2-11-1-14 4z" fill="#2f9e44"/><g fill="#ffe066"><circle cx="24" cy="28" r="1.4"/><circle cx="34" cy="26" r="1.4"/><circle cx="42" cy="31" r="1.4"/><circle cx="29" cy="36" r="1.4"/><circle cx="38" cy="40" r="1.4"/><circle cx="24" cy="42" r="1.4"/><circle cx="32" cy="48" r="1.4"/></g><path d="M22 24c2-4 6-6 9-6" stroke="#ff9a8f" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/></svg>',
    grapes: '<svg viewBox="0 0 64 64"><path d="M32 12c-2-4-1-7 2-9" stroke="#5a3a1a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M34 8c5-3 10-2 12 0-3 4-8 5-12 3z" fill="#2f9e44"/><g fill="#7b3fb8"><circle cx="22" cy="24" r="7"/><circle cx="34" cy="21" r="7"/><circle cx="45" cy="25" r="7"/><circle cx="17" cy="35" r="7"/><circle cx="29" cy="34" r="7"/><circle cx="41" cy="36" r="7"/><circle cx="24" cy="46" r="7"/><circle cx="36" cy="47" r="7"/><circle cx="30" cy="54" r="5.5"/></g><g fill="#b07bdc" opacity=".7"><circle cx="20" cy="22" r="2"/><circle cx="32" cy="19" r="2"/><circle cx="43" cy="23" r="2"/><circle cx="27" cy="32" r="2"/><circle cx="39" cy="34" r="2"/><circle cx="22" cy="44" r="2"/></g></svg>',
    watermelon: '<svg viewBox="0 0 64 64"><path d="M6 20h52c0 20-12 34-26 34S6 40 6 20z" fill="#2f9e44"/><path d="M10 23h44c-1 17-10 28-22 28S11 40 10 23z" fill="#f4f9d8"/><path d="M14 26h36c-2 13-9 22-18 22s-16-9-18-22z" fill="#ef3b36"/><g fill="#1b1b1b"><ellipse cx="23" cy="33" rx="1.6" ry="2.2"/><ellipse cx="32" cy="31" rx="1.6" ry="2.2"/><ellipse cx="41" cy="33" rx="1.6" ry="2.2"/><ellipse cx="28" cy="40" rx="1.6" ry="2.2"/><ellipse cx="37" cy="41" rx="1.6" ry="2.2"/><ellipse cx="32" cy="47" rx="1.5" ry="2"/></g></svg>',
    orange: '<svg viewBox="0 0 64 64"><circle cx="30" cy="36" r="23" fill="#f08a1c"/><path d="M30 13c-2-5 0-9 3-11" stroke="#5a3a1a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M34 9c6-4 12-3 14 0-3 5-9 6-14 3z" fill="#2f9e44"/><ellipse cx="21" cy="27" rx="8" ry="5" fill="#ffc163" transform="rotate(-35 21 27)" opacity=".85"/><g fill="#d6730d" opacity=".6"><circle cx="42" cy="30" r="1.3"/><circle cx="46" cy="40" r="1.3"/><circle cx="38" cy="50" r="1.3"/><circle cx="22" cy="49" r="1.3"/><circle cx="33" cy="42" r="1.3"/></g></svg>',
    dishes: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="36" rx="27" ry="22" fill="#c9d4e3"/><ellipse cx="32" cy="34" rx="26" ry="21" fill="#f4f7fb"/><ellipse cx="32" cy="34" rx="17" ry="13" fill="#e3eaf5"/><ellipse cx="32" cy="36" rx="11" ry="7" fill="#d5a35a" opacity=".55"/><g fill="#bfe4ff" opacity=".85"><circle cx="20" cy="24" r="6"/><circle cx="44" cy="24" r="5"/><circle cx="15" cy="40" r="4.5"/></g><g fill="#ffffff" opacity=".9"><circle cx="30" cy="18" r="4.5"/><circle cx="49" cy="38" r="4"/><circle cx="38" cy="50" r="4"/></g><circle cx="18" cy="22" r="1.6" fill="#fff"/><circle cx="42" cy="22" r="1.4" fill="#fff"/></svg>',
    can: '<svg viewBox="0 0 64 64"><rect x="18" y="12" width="28" height="42" rx="3" fill="#b9c3cf"/><rect x="18" y="20" width="28" height="26" fill="#d94a3a"/><rect x="18" y="12" width="28" height="6" rx="3" fill="#e6ecf3"/><ellipse cx="32" cy="13" rx="14" ry="4" fill="#cfd8e3"/><ellipse cx="32" cy="13" rx="10" ry="2.5" fill="#9ea9b8"/><rect x="25" y="27" width="18" height="4" rx="2" fill="#ffe066" opacity=".85"/><rect x="25" y="35" width="12" height="3" rx="1.5" fill="#fff" opacity=".7"/><ellipse cx="32" cy="53" rx="14" ry="4" fill="#9ea9b8"/><rect x="21" y="16" width="3" height="36" fill="#fff" opacity=".35"/></svg>',
    carton: '<svg viewBox="0 0 64 64"><path d="M22 20l7-9h20l-5 9z" fill="#ffd59e"/><rect x="22" y="20" width="22" height="35" fill="#f39a3d"/><path d="M44 20l5-9v35l-5 9z" fill="#c9782a"/><rect x="26" y="27" width="14" height="4" rx="2" fill="#fff3c4"/><rect x="26" y="35" width="10" height="3" rx="1.5" fill="#fff" opacity=".7"/><rect x="26" y="41" width="12" height="3" rx="1.5" fill="#fff" opacity=".5"/><path d="M36 11l8-7 2 2-8 7z" fill="#e9eef5"/><path d="M46 4l6-2 1 2-6 2z" fill="#d94a3a"/></svg>',
    peel: '<svg viewBox="0 0 64 64"><path d="M32 30C22 34 14 43 10 53c8 2 16-3 22-13z" fill="#f4c21f"/><path d="M32 30c10 4 18 13 22 23-8 2-16-3-22-13z" fill="#e6b017"/><path d="M32 30c-4 6-8 14-10 24 6 1 10-4 10-14z" fill="#ffd84a"/><rect x="29" y="16" width="6" height="16" rx="2" fill="#7a5a1f"/><rect x="30" y="10" width="4" height="7" rx="2" fill="#5a3f12"/><path d="M20 44c3-5 6-9 10-12" stroke="#ffe98a" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>',
    box: '<svg viewBox="0 0 64 64"><path d="M10 20l22-9 22 9-22 9z" fill="#d9a566"/><path d="M10 20v26l22 9V29z" fill="#b98246"/><path d="M32 29l22-9v26l-22 9z" fill="#c98f52"/><path d="M21 15.5l22 9v6l-22-9z" fill="#e8c79a" opacity=".45"/><rect x="17" y="36" width="8" height="5" fill="#e9e2d4"/><path d="M27 19l8 4 1-4-8-4z" fill="#f2e6c9" opacity=".8"/></svg>',
    shirt: '<svg viewBox="0 0 64 64"><path d="M22 10l-13 8 6 9 5-3v29h24V24l5 3 6-9-13-8c-2 4-6 6-10 6s-8-2-10-6z" fill="#4a90e2"/><path d="M25 12c2 3 4 4 7 4s5-1 7-4" fill="none" stroke="#2f6db0" stroke-width="2.5"/><path d="M20 30v22" stroke="#fff" stroke-width="2" opacity=".35"/></svg>',
    pants: '<svg viewBox="0 0 64 64"><path d="M18 8h28l3 46-13 2-4-26-4 26-13-2z" fill="#34558a"/><path d="M18 8h28v8H18z" fill="#2a4573"/><rect x="30" y="16" width="4" height="10" fill="#213a63"/><path d="M21 18v30" stroke="#5b7fb5" stroke-width="2" opacity=".6"/><path d="M43 18v30" stroke="#5b7fb5" stroke-width="2" opacity=".6"/></svg>',
    sock: '<svg viewBox="0 0 64 64"><path d="M24 8h16v24c0 6 3 8 8 10 8 3 8 14-2 16-10 2-22-2-26-10-3-6-2-12 4-14V8z" fill="#f2f4f8"/><path d="M24 8h16v8H24z" fill="#d94a3a"/><path d="M24 20h16" stroke="#d94a3a" stroke-width="3"/><path d="M24 27h16" stroke="#d94a3a" stroke-width="3"/><path d="M20 46c6 4 14 6 24 4" stroke="#c9d2de" stroke-width="2" fill="none"/></svg>',
    burger: '<svg viewBox="0 0 64 64"><rect x="8" y="44" width="48" height="10" rx="5" fill="#e8a13a"/><path d="M6 39h52l-6 6H12z" fill="#f2c14e"/><rect x="8" y="31" width="48" height="9" rx="4" fill="#6b3418"/><path d="M7 30c4-3 8 1 12-1s8 2 12 0 8 2 12 0 8 2 14-1v4H7z" fill="#5aa84a"/><path d="M8 28C8 17 19 11 32 11s24 6 24 17z" fill="#e8a13a"/><path d="M14 24c4-6 10-9 18-9" stroke="#f6c065" stroke-width="3" fill="none" stroke-linecap="round"/><g fill="#fff3c4"><ellipse cx="24" cy="17" rx="2" ry="1.2"/><ellipse cx="34" cy="15" rx="2" ry="1.2"/><ellipse cx="42" cy="19" rx="2" ry="1.2"/><ellipse cx="30" cy="22" rx="2" ry="1.2"/></g></svg>',
    pizza: '<svg viewBox="0 0 64 64"><path d="M32 8L8 54c14 6 34 6 48 0z" fill="#f2c14e"/><path d="M32 14L13 50c11 4 27 4 38 0z" fill="#f7d97a"/><path d="M10 50c13 6 31 6 44 0l-3-6c-12 5-26 5-38 0z" fill="#c98a3a"/><circle cx="26" cy="40" r="4" fill="#d94a3a"/><circle cx="38" cy="42" r="4" fill="#d94a3a"/><circle cx="32" cy="28" r="3.5" fill="#d94a3a"/><circle cx="36" cy="52" r="3" fill="#d94a3a"/><circle cx="24" cy="51" r="3" fill="#d94a3a"/><g fill="#2f9e44"><ellipse cx="28" cy="34" rx="2.5" ry="1.4" transform="rotate(-30 28 34)"/><ellipse cx="40" cy="34" rx="2.5" ry="1.4" transform="rotate(35 40 34)"/><ellipse cx="30" cy="46" rx="2" ry="1.2" transform="rotate(20 30 46)"/></g></svg>',
    salad: '<svg viewBox="0 0 64 64"><g><circle cx="20" cy="26" r="7" fill="#4aa84a"/><circle cx="32" cy="22" r="8" fill="#6bc45a"/><circle cx="44" cy="27" r="7" fill="#3f9642"/><circle cx="26" cy="30" r="7" fill="#8ad46a"/><circle cx="39" cy="31" r="7" fill="#57b04d"/><circle cx="46" cy="35" r="5" fill="#d94a3a"/><circle cx="22" cy="35" r="5" fill="#d94a3a"/><circle cx="33" cy="33" r="4" fill="#f2c14e"/></g><path d="M8 34h48c0 14-10 22-24 22S8 48 8 34z" fill="#dfe7f2"/><path d="M8 34h48v4H8z" fill="#b9c6d8"/><path d="M14 38c2 9 8 14 16 15" stroke="#fff" stroke-width="2" fill="none" opacity=".5"/></svg>',
    soda: '<svg viewBox="0 0 64 64"><rect x="20" y="13" width="24" height="40" rx="4" fill="#d92f3a"/><path d="M20 30c6 4 12-4 24 0v6c-12-4-18 4-24 0z" fill="#fff"/><rect x="20" y="13" width="24" height="5" rx="2" fill="#cfd8e3"/><ellipse cx="32" cy="14" rx="12" ry="3" fill="#eef2f7"/><ellipse cx="32" cy="14" rx="7" ry="1.6" fill="#9ea9b8"/><rect x="23" y="18" width="2.5" height="32" fill="#fff" opacity=".3"/><ellipse cx="32" cy="53" rx="12" ry="3" fill="#8f1f27"/></svg>',
    chocolate: '<svg viewBox="0 0 64 64"><rect x="14" y="12" width="36" height="42" rx="3" fill="#5a2f17"/><rect x="17" y="15" width="30" height="36" fill="#7a4220"/><g fill="#5a2f17"><rect x="17" y="15" width="30" height="3"/><rect x="17" y="26" width="30" height="3"/><rect x="17" y="37" width="30" height="3"/><rect x="31" y="15" width="3" height="36"/></g><path d="M17 23l8 8v-6l-6-6z" fill="#9a5a33" opacity=".7"/><rect x="14" y="42" width="36" height="12" rx="2" fill="#d94a3a"/><rect x="20" y="46" width="24" height="4" rx="2" fill="#fff" opacity=".85"/></svg>',
    cookies: '<svg viewBox="0 0 64 64"><rect x="14" y="12" width="36" height="44" rx="4" fill="#2a69d6"/><rect x="14" y="12" width="36" height="9" rx="4" fill="#1f55b0"/><circle cx="32" cy="36" r="12" fill="#d9a05a"/><circle cx="28" cy="32" r="2.2" fill="#5a2f17"/><circle cx="37" cy="34" r="2.2" fill="#5a2f17"/><circle cx="31" cy="41" r="2.2" fill="#5a2f17"/><circle cx="38" cy="42" r="1.8" fill="#5a2f17"/><rect x="20" y="14" width="24" height="3" rx="1.5" fill="#fff" opacity=".5"/><path d="M14 50h36v2a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" fill="#1f55b0"/></svg>',
    bin: '<svg viewBox="0 0 64 64"><path d="M16 22h32l-3 27a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3z" fill="#3a8f5a"/><path d="M23 31v20M32 31v20M41 31v20" stroke="#2c7247" stroke-width="3" stroke-linecap="round"/><path d="M19 22h5l1 30h-6z" fill="#fff" opacity=".14"/><rect x="10" y="14" width="44" height="8" rx="4" fill="#4aa86a"/><rect x="26" y="9" width="12" height="6" rx="3" fill="#3a8f5a"/><rect x="14" y="16" width="36" height="2" rx="1" fill="#fff" opacity=".25"/></svg>',
    washer: '<svg viewBox="0 0 64 64"><rect x="10" y="8" width="44" height="50" rx="5" fill="#e6ecf3"/><rect x="10" y="8" width="44" height="10" rx="5" fill="#c9d4e3"/><circle cx="20" cy="13" r="2" fill="#6b7c93"/><circle cx="28" cy="13" r="2" fill="#6b7c93"/><rect x="36" y="11" width="12" height="4" rx="2" fill="#8fa1b8"/><circle cx="32" cy="37" r="15" fill="#aab8ca"/><circle cx="32" cy="37" r="11" fill="#7fb7e6"/><path d="M24 40c4 4 12 4 16-1" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".8"/><path d="M24 34c3-4 8-6 12-4" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".6"/><rect x="14" y="22" width="3" height="30" fill="#fff" opacity=".5"/></svg>',
    van: '<svg viewBox="0 0 64 64"><rect x="4" y="18" width="36" height="26" rx="3" fill="#f2f4f8"/><path d="M40 24h10l8 9v11H40z" fill="#d94a3a"/><rect x="43" y="26" width="9" height="7" rx="1.5" fill="#8fd0f5"/><rect x="4" y="38" width="54" height="6" fill="#c9d2de"/><circle cx="16" cy="47" r="7" fill="#2a2f3a"/><circle cx="16" cy="47" r="3" fill="#9aa5b5"/><circle cx="47" cy="47" r="7" fill="#2a2f3a"/><circle cx="47" cy="47" r="3" fill="#9aa5b5"/><rect x="10" y="24" width="22" height="10" rx="2" fill="#d94a3a" opacity=".9"/><rect x="12" y="26" width="18" height="3" rx="1.5" fill="#fff" opacity=".75"/><rect x="12" y="30" width="12" height="2" rx="1" fill="#fff" opacity=".5"/></svg>',
    vending: '<svg viewBox="0 0 64 64"><rect x="10" y="4" width="44" height="56" rx="4" fill="#2f5fb0"/><rect x="10" y="4" width="44" height="8" rx="4" fill="#244c92"/><rect x="15" y="15" width="26" height="30" rx="2" fill="#0a1224"/><rect x="18" y="18" width="5" height="8" rx="1" fill="#ffd740"/><rect x="25" y="18" width="5" height="8" rx="1" fill="#ff8a5c"/><rect x="32" y="18" width="5" height="8" rx="1" fill="#69f0ae"/><rect x="18" y="28" width="5" height="8" rx="1" fill="#69f0ae"/><rect x="25" y="28" width="5" height="8" rx="1" fill="#ffd740"/><rect x="32" y="28" width="5" height="8" rx="1" fill="#ff8a5c"/><rect x="44" y="16" width="7" height="16" rx="1.5" fill="#1a3a75"/><g fill="#c9d4e3"><rect x="45" y="18" width="5" height="3" rx="1"/><rect x="45" y="22" width="5" height="3" rx="1"/><rect x="45" y="26" width="5" height="3" rx="1"/></g><rect x="15" y="48" width="34" height="7" rx="2" fill="#0a1224"/><rect x="44" y="36" width="7" height="3" rx="1" fill="#ffd740"/></svg>',
    tray: '<svg viewBox="0 0 64 64"><ellipse cx="32" cy="36" rx="28" ry="16" fill="#8a5a2f"/><ellipse cx="32" cy="34" rx="28" ry="16" fill="#b98246"/><ellipse cx="32" cy="33" rx="21" ry="11" fill="#f4f7fb"/><ellipse cx="32" cy="33" rx="14" ry="7" fill="#e3eaf5"/><ellipse cx="32" cy="31" rx="10" ry="3" fill="#fff" opacity=".55"/></svg>',
    tv: '<svg viewBox="0 0 64 64"><rect x="6" y="10" width="52" height="34" rx="4" fill="#2a2f3a"/><rect x="9" y="13" width="46" height="28" rx="2" fill="#3a7cc4"/><path d="M9 13h46v10L9 34z" fill="#5fa4e8" opacity=".55"/><path d="M14 16l10 22h6L20 16z" fill="#fff" opacity=".12"/><circle cx="32" cy="37" r="1.4" fill="#7dff9b"/><rect x="27" y="44" width="10" height="6" fill="#1a1f28"/><rect x="18" y="50" width="28" height="5" rx="2.5" fill="#2a2f3a"/></svg>',
    bulb: '<svg viewBox="0 0 64 64"><path d="M32 6c-11 0-19 8-19 18 0 7 4 11 7 15 2 3 3 5 3 8h18c0-3 1-5 3-8 3-4 7-8 7-15 0-10-8-18-19-18z" fill="#ffe066"/><path d="M32 10c-8 0-14 6-14 14 0 6 4 9 6 12" stroke="#fff6b0" stroke-width="4" fill="none" stroke-linecap="round" opacity=".85"/><path d="M27 37l3 6 2-6 2 6 3-6" stroke="#c98a1a" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="24" y="47" width="16" height="4" rx="2" fill="#9aa5b5"/><rect x="25" y="51" width="14" height="4" rx="2" fill="#7d8796"/><rect x="27" y="55" width="10" height="4" rx="2" fill="#5f6977"/><path d="M32 59v3" stroke="#5f6977" stroke-width="3"/></svg>',
    arcade: '<svg viewBox="0 0 64 64"><path d="M14 58V22c0-4 3-6 6-7l2-8h20l2 8c3 1 6 3 6 7v36z" fill="#3a2f8f"/><rect x="18" y="14" width="28" height="20" rx="2" fill="#0a1224"/><rect x="20" y="16" width="24" height="16" rx="1" fill="#2f9e44"/><g fill="#7dff9b" opacity=".85"><rect x="23" y="24" width="4" height="4"/><rect x="28" y="24" width="4" height="4"/><rect x="33" y="24" width="4" height="4"/><rect x="38" y="24" width="4" height="4"/><rect x="33" y="20" width="4" height="4"/></g><rect x="18" y="36" width="28" height="12" rx="2" fill="#2a206e"/><circle cx="25" cy="43" r="3.5" fill="#d94a3a"/><rect x="42" y="39" width="3" height="7" fill="#c9d4e3"/><circle cx="43.5" cy="38" r="4" fill="#d94a3a"/><rect x="18" y="51" width="28" height="7" fill="#231a5c"/></svg>',
    popcorn: '<svg viewBox="0 0 64 64"><g><circle cx="20" cy="20" r="7" fill="#fff3c4"/><circle cx="32" cy="15" r="8" fill="#ffe98a"/><circle cx="44" cy="20" r="7" fill="#fff3c4"/><circle cx="26" cy="24" r="6" fill="#ffe066"/><circle cx="38" cy="24" r="6" fill="#fff6d1"/></g><path d="M14 26h36l-4 30H18z" fill="#f2f4f8"/><path d="M20 26h7l-2 30h-7zM33 26h7l1 30h-7z" fill="#d94a3a"/><rect x="14" y="26" width="36" height="5" fill="#e6ecf3"/></svg>',
    computer: '<svg viewBox="0 0 64 64"><rect x="6" y="8" width="52" height="34" rx="4" fill="#1a2230"/><rect x="9" y="11" width="46" height="26" rx="2" fill="#12395e"/><g fill="#40c4ff"><rect x="13" y="15" width="20" height="3" rx="1.5"/><rect x="13" y="21" width="30" height="2.5" rx="1.2" opacity=".7"/><rect x="13" y="26" width="26" height="2.5" rx="1.2" opacity=".7"/><rect x="13" y="31" width="16" height="2.5" rx="1.2" opacity=".7"/></g><rect x="28" y="42" width="8" height="8" fill="#2a3547"/><rect x="18" y="50" width="28" height="5" rx="2.5" fill="#1a2230"/><circle cx="52" cy="38" r="1.3" fill="#7dff9b"/></svg>'
  };
  const taskArt = (name) => '<span class="tk-art">' + (TASK_ART[name] || TASK_ART.bulb) + '</span>';
  const TASK_GAMES = {
    t_dishes:  { type: 'hold',   art: 'dishes', speed: 0.5 },
    t_fruit:   { type: 'tap',    items: ['apple', 'banana', 'strawberry', 'grapes', 'watermelon', 'orange'] },
    t_trash:   { type: 'drag',   items: ['can', 'carton', 'peel', 'box'], target: 'bin' },
    t_tv:      { type: 'slider', art: 'tv' },
    t_laundry: { type: 'drag',   items: ['shirt', 'pants', 'sock'], target: 'washer' },
    t_wires:   { type: 'wires',  colors: ['#ff5252', '#ffd740', '#40c4ff', '#69f0ae'] },
    t_bulb:    { type: 'slider', art: 'bulb' },
    t_crate:   { type: 'drag',   items: ['box', 'box', 'box'], target: 'van' },
    t_computer:{ type: 'keypad', art: 'computer' },
    t_pool:    { type: 'tap',    items: [
      { t: '1', bg: '#f5c542' }, { t: '2', bg: '#2a69d6' }, { t: '3', bg: '#e0453a' },
      { t: '4', bg: '#7a3fb0' }, { t: '5', bg: '#e07a1f' }, { t: '6', bg: '#2f9e44' } ] },
    t_arcade:  { type: 'mash',   art: 'arcade', need: 12 },
    t_vending: { type: 'drag',   items: ['soda', 'chocolate', 'cookies'], target: 'vending' },
    t_serve:   { type: 'drag',   items: ['burger', 'pizza', 'salad'], target: 'tray' },
    t_popcorn: { type: 'hold',   art: 'popcorn', speed: 0.45 }
  };
  const TASK_HINTS = { hold: 'taskHintHold', mash: 'taskHintMash', tap: 'taskHintTap', drag: 'taskHintDrag', slider: 'taskHintSlider', wires: 'taskHintWires', keypad: 'taskHintKeypad' };

  function closeTaskUI() {
    const ui = taskUI;
    if (!ui) return;
    taskUI = null;
    if (ui.raf) cancelAnimationFrame(ui.raf);
    (ui.cleanups || []).forEach(fn => { try { fn(); } catch (e) { /* yok */ } });
    if (ui.root && ui.root.parentNode) ui.root.parentNode.removeChild(ui.root);
  }

  function openTaskUI(st) {
    const game = gameEl();
    if (!game || !st) return;
    closeTaskUI();
    const def = TASK_GAMES[st.id] || { type: 'hold', art: 'bulb', speed: 0.5 };
    keys = { up: false, down: false, left: false, right: false };
    if (F.resetJoy) F.resetJoy();
    sendInput(false);
    const root = document.createElement('div');
    root.id = 'taskOverlay';
    root.className = 'task-overlay';
    root.innerHTML = '<div class="task-card">' +
      '<div class="task-head"><b class="task-title">' + (def.art ? '<span class="task-emoji">' + taskArt(def.art) + '</span>' : '') + E(lname(st.name)) + '</b>' +
      '<button class="task-close" type="button">' + F.icon('cross') + ' ' + E(t('taskCancel')) + '</button></div>' +
      '<div class="task-hint">' + E(t(TASK_HINTS[def.type] || 'taskHintHold')) + '</div>' +
      '<div class="task-body"></div></div>';
    const ui = { taskId: st.id, root, raf: 0, finished: false, cleanups: [] };
    const finish = () => {
      if (ui.finished) return;
      ui.finished = true;
      closeTaskUI();
      localCd = 0.8;
      if (F.socket) F.socket.emit('game:task', { taskId: st.id });
    };
    taskUI = ui;
    game.appendChild(root);
    root.querySelector('.task-close').addEventListener('click', () => closeTaskUI());
    const body = root.querySelector('.task-body');
    const builder = { hold: buildTaskHold, mash: buildTaskMash, tap: buildTaskTap, drag: buildTaskDrag, slider: buildTaskSlider, wires: buildTaskWires, keypad: buildTaskKeypad }[def.type] || buildTaskHold;
    builder(def, body, ui, finish);
  }

  function buildTaskHold(def, body, ui, finish) {
    body.innerHTML = '<div class="tk-hold-item" id="tkHoldItem">' + taskArt(def.art) + '</div>' +
      '<div class="tk-bar"><i id="tkHoldFill"></i></div>' +
      '<button type="button" class="tk-big-btn" id="tkHoldBtn">' + E(t('taskHoldBtn')) + '</button>';
    const item = body.querySelector('#tkHoldItem');
    const fill = body.querySelector('#tkHoldFill');
    const btn = body.querySelector('#tkHoldBtn');
    let holding = false, p = 0, last = 0;
    const setHold = (v) => { holding = v; btn.classList.toggle('down', v); };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
      setHold(true);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => btn.addEventListener(ev, () => setHold(false)));
    const tick = (ts) => {
      if (!taskUI || taskUI !== ui) return;
      const nowMs = performance.now();
      const dt = last ? Math.min(0.25, (nowMs - last) / 1000) : 0.016;
      last = nowMs;
      const ts2 = nowMs;
      if (holding) {
        p = Math.min(1, p + dt * (def.speed || 0.5));
        fill.style.width = (p * 100).toFixed(1) + '%';
        item.classList.add('scrub');
        item.style.setProperty('--rot', (Math.sin(ts2 * 0.02) * 9).toFixed(1) + 'deg');
        if (p >= 1) { finish(); return; }
      } else {
        item.classList.remove('scrub');
      }
      ui.raf = requestAnimationFrame(tick);
    };
    ui.raf = requestAnimationFrame(tick);
  }

  function buildTaskMash(def, body, ui, finish) {
    const need = def.need || 10;
    body.innerHTML = '<div class="tk-hold-item" id="tkMashItem">' + taskArt(def.art) + '</div>' +
      '<div class="tk-bar"><i id="tkMashFill"></i></div>' +
      '<button type="button" class="tk-big-btn" id="tkMashBtn">' + E(t('taskMashBtn')) + '</button>';
    const item = body.querySelector('#tkMashItem');
    const fill = body.querySelector('#tkMashFill');
    const btn = body.querySelector('#tkMashBtn');
    let n = 0;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      n++;
      fill.style.width = Math.min(100, (n / need) * 100) + '%';
      item.classList.remove('pop'); void item.offsetWidth; item.classList.add('pop');
      if (n >= need) finish();
    });
  }

  function buildTaskTap(def, body, ui, finish) {
    const items = def.items || [];
    body.innerHTML = '<div class="tk-tap-grid" id="tkTapGrid"></div>';
    const grid = body.querySelector('#tkTapGrid');
    let left = items.length;
    items.forEach((it) => {
      const isObj = it && typeof it === 'object';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tk-tap-item';
      b.innerHTML = isObj ? '<span class="tk-ball" style="background:' + it.bg + '">' + E(it.t) + '</span>' : taskArt(it);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (b.classList.contains('done')) return;
        b.classList.add('done');
        b.innerHTML = '<span class="tk-tick">✓</span>';
        left--;
        if (left <= 0) finish();
      });
      grid.appendChild(b);
    });
  }

  function buildTaskDrag(def, body, ui, finish) {
    const items = def.items || [];
    body.innerHTML = '<div class="tk-drag-tray" id="tkDragTray"></div>' +
      '<div class="tk-drop" id="tkDrop"><span class="tk-drop-ico">' + taskArt(def.target) + '</span><span class="tk-drop-count" id="tkDropCount">0/' + items.length + '</span></div>';
    const tray = body.querySelector('#tkDragTray');
    const drop = body.querySelector('#tkDrop');
    const cnt = body.querySelector('#tkDropCount');
    let placed = 0;
    const inDrop = (x, y) => {
      const r = drop.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    items.forEach((it) => {
      const p = document.createElement('button');
      p.type = 'button';
      p.className = 'tk-piece';
      p.innerHTML = taskArt(it);
      p.addEventListener('pointerdown', (e) => {
        if (p.classList.contains('done')) return;
        e.preventDefault();
        const r = p.getBoundingClientRect();
        const offX = e.clientX - r.left, offY = e.clientY - r.top;
        const w = r.width, h = r.height;
        p.classList.add('dragging');
        p.style.position = 'fixed';
        p.style.width = w + 'px';
        p.style.height = h + 'px';
        p.style.left = r.left + 'px';
        p.style.top = r.top + 'px';
        p.style.margin = '0';
        try { p.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
        const move = (ev) => {
          ev.preventDefault();
          p.style.left = (ev.clientX - offX) + 'px';
          p.style.top = (ev.clientY - offY) + 'px';
          drop.classList.toggle('over', inDrop(ev.clientX, ev.clientY));
        };
        const up = (ev) => {
          p.removeEventListener('pointermove', move);
          p.removeEventListener('pointerup', up);
          p.removeEventListener('pointercancel', up);
          drop.classList.remove('over');
          const over = inDrop(ev.clientX, ev.clientY);
          p.classList.remove('dragging');
          p.style.cssText = '';
          if (over) {
            p.classList.add('done');
            placed++;
            cnt.textContent = placed + '/' + items.length;
            if (placed >= items.length) finish();
          }
        };
        p.addEventListener('pointermove', move);
        p.addEventListener('pointerup', up);
        p.addEventListener('pointercancel', up);
      });
      tray.appendChild(p);
    });
  }

  function buildTaskSlider(def, body, ui, finish) {
    const zs = 0.3 + Math.random() * 0.3;
    const zw = 0.2;
    body.innerHTML = '<div class="tk-slider-item">' + taskArt(def.art) + '</div>' +
      '<div class="tk-track" id="tkTrack"><span class="tk-zone" style="left:' + (zs * 100).toFixed(1) + '%;width:' + (zw * 100) + '%"></span><span class="tk-knob" id="tkKnob"></span></div>';
    const track = body.querySelector('#tkTrack');
    const knob = body.querySelector('#tkKnob');
    const slideItem = body.querySelector('.tk-slider-item');
    let frac = 0, dragging = false;
    const setFrac = (f) => {
      frac = Math.max(0, Math.min(1, f));
      knob.style.left = (frac * 100) + '%';
      slideItem.style.filter = 'brightness(' + (0.6 + frac * 0.5).toFixed(2) + ') drop-shadow(0 6px 6px rgba(0,0,0,.45))';
    };
    const evFrac = (e) => { const r = track.getBoundingClientRect(); return r.width ? (e.clientX - r.left) / r.width : 0; };
    setFrac(0);
    track.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      track.classList.add('drag');
      try { track.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
      setFrac(evFrac(e));
    });
    track.addEventListener('pointermove', (e) => { if (!dragging) return; e.preventDefault(); setFrac(evFrac(e)); });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      track.classList.remove('drag');
      if (frac >= zs && frac <= zs + zw) finish();
      else {
        track.classList.add('bad');
        setTimeout(() => track.classList.remove('bad'), 320);
        setFrac(0);
      }
    };
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    track.addEventListener('lostpointercapture', end);
  }

  function buildTaskWires(def, body, ui, finish) {
    const colors = def.colors || ['#ff5252', '#ffd740', '#40c4ff', '#69f0ae'];
    const leftOrder = colors.map((c, i) => i);
    const rightOrder = colors.map((c, i) => i).sort(() => Math.random() - 0.5);
    if (rightOrder.every((v, i) => v === i)) rightOrder.reverse();
    body.innerHTML = '<div class="tk-wires" id="tkWires"><svg class="tk-wire-svg" id="tkWireSvg"></svg>' +
      '<div class="tk-wire-col" id="tkWL"></div><div class="tk-wire-col" id="tkWR"></div></div>';
    const wrap = body.querySelector('#tkWires');
    const svg = body.querySelector('#tkWireSvg');
    const colL = body.querySelector('#tkWL'), colR = body.querySelector('#tkWR');
    let sel = null, count = 0;
    const addDot = (col, ci, side) => {
      const d = document.createElement('button');
      d.type = 'button';
      d.className = 'tk-wire-dot';
      d.dataset.c = ci; d.dataset.side = side;
      d.style.background = colors[ci];
      d.addEventListener('pointerdown', (e) => { e.preventDefault(); onDot(d); });
      col.appendChild(d);
    };
    const connect = (a, b) => {
      const wr = wrap.getBoundingClientRect();
      const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      ln.setAttribute('x1', ar.left + ar.width / 2 - wr.left);
      ln.setAttribute('y1', ar.top + ar.height / 2 - wr.top);
      ln.setAttribute('x2', br.left + br.width / 2 - wr.left);
      ln.setAttribute('y2', br.top + br.height / 2 - wr.top);
      ln.setAttribute('stroke', colors[Number(a.dataset.c)]);
      ln.setAttribute('stroke-width', '7');
      ln.setAttribute('stroke-linecap', 'round');
      svg.appendChild(ln);
      a.classList.add('done'); b.classList.add('done');
    };
    const onDot = (d) => {
      if (d.classList.contains('done')) return;
      if (!sel) { sel = d; d.classList.add('sel'); return; }
      if (sel === d) { d.classList.remove('sel'); sel = null; return; }
      if (sel.dataset.side === d.dataset.side) { sel.classList.remove('sel'); sel = d; d.classList.add('sel'); return; }
      if (sel.dataset.c === d.dataset.c) {
        const a = sel; a.classList.remove('sel'); sel = null;
        connect(a, d);
        count++;
        if (count >= colors.length) finish();
      } else {
        const s = sel; sel = null;
        s.classList.remove('sel');
        d.classList.add('bad');
        setTimeout(() => d.classList.remove('bad'), 320);
      }
    };
    leftOrder.forEach(i => addDot(colL, i, 'l'));
    rightOrder.forEach(i => addDot(colR, i, 'r'));
  }

  function buildTaskKeypad(def, body, ui, finish) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    body.innerHTML = '<div class="tk-console"><div class="tk-monitor">' + taskArt('computer') + '</div>' +
      '<div class="tk-code-view" id="tkCodeView">' + code + '</div></div>' +
      '<div class="tk-code" id="tkCode">' + code.split('').map(() => '<span></span>').join('') + '</div>' +
      '<div class="tk-pad" id="tkPad"></div>';
    const codeEl = body.querySelector('#tkCode');
    const slots = codeEl.children;
    const pad = body.querySelector('#tkPad');
    let entered = '';
    const reset = () => { entered = ''; Array.prototype.forEach.call(slots, s => { s.textContent = ''; s.classList.remove('ok'); }); };
    const press = (ch) => {
      if (ch === 'C') { reset(); return; }
      if (entered.length >= code.length) return;
      if (code[entered.length] === ch) {
        entered += ch;
        slots[entered.length - 1].textContent = ch;
        slots[entered.length - 1].classList.add('ok');
        if (entered.length === code.length) finish();
      } else {
        reset();
        codeEl.classList.remove('bad'); void codeEl.offsetWidth; codeEl.classList.add('bad');
        setTimeout(() => codeEl.classList.remove('bad'), 320);
      }
    };
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'C'].forEach((k) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tk-key' + (k === '' ? ' blank' : '');
      b.textContent = k;
      if (k !== '') b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(k); });
      pad.appendChild(b);
    });
  }

  /* ---------- toplantı arayüzü ---------- */
  function renderMeetingChat() {
    const list = document.getElementById('mtChatList');
    if (!list) return;
    const blocked = (F.me && Array.isArray(F.me.blocked)) ? F.me.blocked : [];
    list.innerHTML = meetingChat.filter(m => m && !blocked.includes(m.from)).map(m =>
      '<div class="mt-msg ' + (m.from === meId ? 'own' : '') + '"><b>' + E(m.name || '?') + '</b> ' + E(m.text || '') + '</div>'
    ).join('');
    list.scrollTop = list.scrollHeight;
  }
  function markMeetingVote() {
    const el = document.getElementById('meetingOverlay');
    if (!el) return;
    el.querySelectorAll('[data-mvote]').forEach(b => b.classList.toggle('sel', !!meetingVote && b.dataset.mvote === meetingVote));
  }
  function syncMeetingUI() {
    const el = document.getElementById('meetingOverlay');
    if (!el || !view.meeting) return;
    const mv = view.meeting.myVote || null;
    if (mv !== meetingVote) { meetingVote = mv; markMeetingVote(); }
    const mt = document.getElementById('mtTimer');
    if (mt) mt.textContent = fmtSec(view.meeting.timeLeft);
  }
  function closeMeetingUI() {
    const el = document.getElementById('meetingOverlay');
    if (el) el.remove();
    meetingChat = [];
    meetingVote = null;
  }
  function openMeetingUI() {
    const el0 = gameEl();
    if (!el0 || !view.meeting) return;
    let el = document.getElementById('meetingOverlay');
    if (el) el.remove();
    el = document.createElement('div');
    el.id = 'meetingOverlay';
    el0.appendChild(el);
    meetingVote = view.meeting.myVote || null;
    const room = F.currentRoom || { players: [] };
    const plist = room.players || [];
    const nameOfP = (id) => { const p = plist.find(x => x.id === id); return p ? p.name : '?'; };
    const reporterName = nameOfP(view.meeting.reporterId);
    const targetName = nameOfP(view.meeting.targetId);
    const subText = view.meeting.emergency ? t('meetingEmergency', { name: reporterName }) : t('meetingStarted', { name: reporterName, target: targetName });
    const aliveIds = Array.isArray(view.alive) ? view.alive : view.players.filter(p => p.a).map(p => p.id);
    const meP = view.players.find(p => p.id === meId);
    const canVote = !!(meP && meP.a);
    const rows = aliveIds.filter(id => id !== meId).map(id => {
      const info = plist.find(x => x.id === id) || { name: '?' };
      return '<button class="mt-vote" data-mvote="' + E(id) + '">' + F.avatar(info, 30) + '<span>' + E(info.name) + '</span></button>';
    }).join('');
    el.innerHTML = '<div class="mt-card">' +
      '<div class="mt-head"><div class="mt-title"><b>' + E(view.meeting.emergency ? t('emergencyTitle') : t('meetingTitle')) + '</b><span class="mt-sub">' + E(subText) + '</span></div><span class="mt-timer" id="mtTimer">' + fmtSec(view.meeting.timeLeft) + '</span></div>' +
      (canVote
        ? '<div class="mt-votes"><div class="mt-votes-title">' + E(t('meetingVoteTitle')) + '</div><div class="mt-vote-grid">' + rows + '<button class="mt-vote mt-skip" data-mvote="skip">' + F.icon('cross') + '<span>' + E(t('meetingSkip')) + '</span></button></div></div>'
        : '<p class="mt-ghost">' + E(t('meetingGhostNoVote')) + '</p>') +
      '<div class="mt-chat"><div class="mt-chat-list" id="mtChatList"></div><div class="chat-input"><input id="mtChatInput" maxlength="200" placeholder="' + E(t('meetingChatPlaceholder')) + '"><button class="btn small primary" id="mtChatSend">' + E(t('send')) + '</button></div></div>' +
      '</div>';
    el.querySelectorAll('[data-mvote]').forEach(b => b.addEventListener('click', () => {
      if (!F.socket) return;
      F.socket.emit('meeting:vote', { targetId: b.dataset.mvote });
    }));
    const inp = el.querySelector('#mtChatInput');
    const send = () => {
      const tx = inp ? inp.value.trim() : '';
      if (!tx) return;
      if (inp) inp.value = '';
      if (F.socket) F.socket.emit('meeting:chat', { text: tx });
    };
    const sb = el.querySelector('#mtChatSend');
    if (sb) sb.addEventListener('click', send);
    if (inp) {
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
      inp.addEventListener('keyup', (e) => e.stopPropagation());
    }
    if (F.resetJoy) F.resetJoy();
    markMeetingVote();
    renderMeetingChat();
  }
  function onMeetingEnd(d) {
    closeMeetingUI();
    if (!d) return;
    if (d.tie) addFeed(t('meetingTie'));
    else if (d.noVotes) addFeed(t('meetingNone'));
    else if (d.ejected) {
      addFeed(d.ejected === meId ? t('meetingEjectedSelf') : t('meetingEjected', { name: d.ejectedName, role: F.roleLabel(d.role) }));
      if (d.gunTo) addFeed(t('meetingGunPassed', { name: d.gunToName }));
    }
  }
  function tryReport() {
    const rpt = document.getElementById('hudReport');
    if (!rpt || rpt.classList.contains('hidden') || !rpt.dataset.body) return;
    if (F._reportBusy) return;
    F._reportBusy = true;
    setTimeout(() => { F._reportBusy = false; }, 900);
    if (F.socket) F.socket.emit('game:report', { bodyId: rpt.dataset.body });
  }

  function onEnd(d) {
    view.results = d.results; view.result = d.winner; view.reason = d.reason || '';
    endedAt = Date.now();
    if (!resultShown) { resultShown = true; renderResult(); }
    setTimeout(() => { if (F.gameVisible() && resultShown) F.hideGameScreen(); }, 9600);
  }

  const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  function onKeyDown(e) {
    if (!F.gameVisible()) return;
    if (taskUI) { if (e.code === 'Escape') closeTaskUI(); if (!/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) e.preventDefault(); return; }
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = KEYMAP[e.code];
    if (k) { if (!keys[k]) { keys[k] = true; sendInput(false); } e.preventDefault(); return; }
    if ((e.code === 'KeyE' || e.code === 'Space') && !e.repeat) { doAction(); e.preventDefault(); return; }
    if (e.code === 'KeyR' && !e.repeat) { tryReport(); e.preventDefault(); }
  }
  function onKeyUp(e) {
    if (!F.gameVisible() || taskUI) return;
    const k = KEYMAP[e.code];
    if (k) { keys[k] = false; sendInput(false); }
  }

  F.onRole = () => { localCd = 0; };
  F.initGameSockets = () => {
    const s = F.socket;
    if (s && !s._gameBound) {
      s._gameBound = true;
      s.on('game', onGame);
      s.on('gameev', onEvent);
      s.on('gameend', onEnd);
      s.on('meetingvoted', (d) => { meetingVote = d && d.targetId ? d.targetId : null; markMeetingVote(); });
      s.on('meetingchat', (m) => { if (!m) return; meetingChat.push(m); if (meetingChat.length > 80) meetingChat.shift(); renderMeetingChat(); });
      s.on('meetinglog', (d) => { meetingChat = (d && Array.isArray(d.chat)) ? d.chat.slice() : []; renderMeetingChat(); });
      s.on('meetingend', onMeetingEnd);
    }
    if (F._gameInit) return;
    F._gameInit = true;
    F.isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => {
      if (!F.gameVisible()) return;
      if (F.resetJoy) { F.resetJoy(); return; }
      keys = { up: false, down: false, left: false, right: false };
      sendInput(false);
    });
    document.addEventListener('visibilitychange', () => {
      if (!F.gameVisible()) return;
      if (document.hidden) {
        if (F.resetJoy) F.resetJoy();
        else { keys = { up: false, down: false, left: false, right: false }; sendInput(false); }
        lastTs = 0;
      } else {
        lastTs = 0;
      }
    });
    const el = gameEl();
    if (!el) return;
    const joy = el.querySelector('#joystick');
    const knob = el.querySelector('#joyKnob');
    if (joy) {
      let joyId = null;
      const DEAD = 0.12;
      F.resetJoy = () => {
        joyId = null;
        if (knob) knob.style.transform = 'translate(0px, 0px)';
        if (keys.up || keys.down || keys.left || keys.right) {
          keys.up = false; keys.down = false; keys.left = false; keys.right = false;
          sendInput(false);
        }
      };
      const getCenter = () => { const r = joy.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; };
      const maxR = () => joy.getBoundingClientRect().width * 0.34;
      const applyJoy = (cx, cy) => {
        const c = getCenter();
        let dx = cx - c.x, dy = cy - c.y;
        const dist = Math.hypot(dx, dy);
        const max = maxR();
        const k = dist ? Math.min(1, dist / max) : 0;
        const nx = dist ? dx / dist : 0, ny = dist ? dy / dist : 0;
        const px = nx * k * max, py = ny * k * max;
        if (knob) knob.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px)';
        const vx = nx * k, vy = ny * k;
        const up = vy < -DEAD, down = vy > DEAD, left = vx < -DEAD, right = vx > DEAD;
        if (up !== keys.up || down !== keys.down || left !== keys.left || right !== keys.right) {
          keys.up = up; keys.down = down; keys.left = left; keys.right = right;
          sendInput(false);
        }
      };
      const startJoy = (e) => {
        e.preventDefault();
        e.stopPropagation();
        joyId = (e.pointerId != null) ? e.pointerId : (e.changedTouches && e.changedTouches.length ? e.changedTouches[0].identifier : 0);
        try { joy.setPointerCapture(joyId); } catch (err) { /* yok */ }
        const cx = (e.touches && e.touches.length) ? e.touches[0].clientX : e.clientX;
        const cy = (e.touches && e.touches.length) ? e.touches[0].clientY : e.clientY;
        applyJoy(cx, cy);
      };
      const moveJoy = (e) => {
        if (joyId === null) return;
        if (e.pointerId != null && e.pointerId !== joyId) return;
        e.preventDefault();
        const cx = (e.touches && e.touches.length) ? e.touches[0].clientX : e.clientX;
        const cy = (e.touches && e.touches.length) ? e.touches[0].clientY : e.clientY;
        applyJoy(cx, cy);
      };
      const endJoy = (e) => {
        if (joyId === null) return;
        if (e && e.pointerId != null && e.pointerId !== joyId) return;
        F.resetJoy();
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
      window.addEventListener('pointerup', (e) => { if (joyId !== null && (e.pointerId == null || e.pointerId === joyId)) F.resetJoy(); });
      window.addEventListener('touchend', () => { if (joyId !== null) F.resetJoy(); });
    }
    const act = el.querySelector('#hudAction');
    if (act) act.addEventListener('pointerdown', (e) => { e.preventDefault(); doAction(); });
    const rptBtn = el.querySelector('#hudReport');
    if (rptBtn) rptBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); tryReport(); });
    const full = el.querySelector('#hudFull');
    if (full) full.addEventListener('click', () => {
      if (document.fullscreenElement) F.exitLandscape(); else enterLandscape();
    });
  };
})();
