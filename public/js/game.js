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
  let feed = [];
  let endedAt = 0;
  let resultShown = false;
  const view = { players: [], pos: {}, guns: [], bodies: [], alive: [], meeting: null, state: null, timeLeft: 0, result: null, reason: '', results: null, walk: {}, moving: {} };
  let meetingChat = [];
  let meetingVote = null;
  const fmtSec = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const SHOE = { shoes_basic: '#3b3b44', shoes_sneakers: '#f4f4f4', shoes_boots: '#6b3e1d', shoes_heels: '#d81b60', shoes_neon: '#00e5ff' };
  const WEAPON = { weapon_black: '#2b2b33', weapon_gold: '#f5c542', weapon_ruby: '#e0355c', weapon_neon: '#00e5ff', weapon_ice: '#a8e6ff' };
  const KNIFE = { knife_black: '#2b2b33', knife_gold: '#f5c542', knife_ruby: '#e0355c', knife_neon: '#00e5ff', knife_ice: '#a8e6ff' };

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
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a0f14);
    const amb = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(amb);
    const dir = new THREE.DirectionalLight(0xffffff, 0.75);
    dir.position.set(300, 500, 200);
    scene.add(dir);
    const hemi = new THREE.HemisphereLight(0xffeedd, 0x331122, 0.35);
    scene.add(hemi);
    camera = new THREE.PerspectiveCamera(50, 1, 1, 8000);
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
    view.players = []; view.pos = {}; view.guns = []; view.bodies = []; view.alive = []; view.meeting = null; view.state = 'playing'; view.timeLeft = 0;
    view.tasks = []; view.progress = { done: 0, total: 0 }; view.emergencyReady = false;
    view.result = null; view.reason = ''; view.results = null; view.walk = {}; view.moving = {};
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
    view.players = []; view.pos = {}; view.guns = []; view.bodies = []; view.alive = []; view.meeting = null; view.results = null; view.result = null; view.walk = {}; view.moving = {};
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
    if (!F.gameVisible()) return;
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
      if (F.socket) F.socket.emit('game:task', { taskId: st.id });
      localCd = 0.8;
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

  /* ---------- mobilya / dekor: KayKit 3D (Three.js) ---------- */
  let floorGroup = null;
  let currentFloorIdx = -1;
  let taskMarkers = [];
  const checkerTex = {};
  function getCheckerTex(hex) {
    if (checkerTex[hex]) return checkerTex[hex];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    c.fillStyle = hex; c.fillRect(0, 0, 64, 64);
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(0, 0, 32, 32); c.fillRect(32, 32, 32, 32);
    c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(32, 0, 32, 32); c.fillRect(0, 32, 32, 32);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    checkerTex[hex] = tex;
    return tex;
  }
  function placeModel(name, x, z, rotY) {
    const target = MODEL_TARGET[name] || 40;
    const bh = MODEL_BBOX_H[name] || 1;
    const scale = target / bh;
    const minY = MODEL_MINY[name] || 0;
    const apply = (tmpl) => {
      if (!tmpl || !floorGroup) return;
      const obj = tmpl.clone(true);
      obj.scale.set(scale, scale, scale);
      obj.position.set(x, -minY * scale, z);
      obj.rotation.y = rotY || 0;
      floorGroup.add(obj);
    };
    if (modelCache[name]) apply(modelCache[name]);
    else loadModel(name, apply);
  }
  function buildFurniture3D(fl) {
    const LAYOUT = window.FLOREX_FURNITURE || { layoutRoom: function () { return []; } };
    fl.rooms.forEach(r => {
      const items = LAYOUT.layoutRoom(r);
      items.forEach(f => placeModel(f.name, f.x, f.z, f.rot));
    });
  }
  function buildScene(floorIdx) {
    if (floorGroup) { scene.remove(floorGroup); floorGroup = null; }
    currentFloorIdx = floorIdx;
    floorGroup = new THREE.Group();
    scene.add(floorGroup);
    const fl = MAPS.floors[floorIdx];
    // ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAPS.W, MAPS.H), new THREE.MeshLambertMaterial({ color: 0x2a1a1f }));
    ground.rotation.x = -Math.PI/2;
    ground.position.set(MAPS.W/2, -0.5, MAPS.H/2);
    floorGroup.add(ground);
    // room floors
    fl.rooms.forEach(r => {
      const geo = new THREE.PlaneGeometry(Math.max(1, r.w-16), Math.max(1, r.h-16));
      let mat;
      if (r.checker) {
        const tex = getCheckerTex(r.color);
        const tx = tex.clone();
        tx.needsUpdate = true;
        tx.repeat.set(Math.max(1, Math.round(r.w / 70)), Math.max(1, Math.round(r.h / 70)));
        mat = new THREE.MeshLambertMaterial({ map: tx });
      } else {
        mat = new THREE.MeshLambertMaterial({ color: parseInt(r.color.replace('#',''), 16) });
      }
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI/2;
      m.position.set(r.x + r.w/2, 0.05, r.y + r.h/2);
      floorGroup.add(m);
    });
    // walls
    fl.walls.forEach(w => {
      const geo = new THREE.BoxGeometry(w[2], 40, w[3]);
      const mat = new THREE.MeshLambertMaterial({ color: 0xe8d4d8 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(w[0]+w[2]/2, 20, w[1]+w[3]/2);
      floorGroup.add(m);
    });
    // stairs
    fl.stairs.forEach(s => {
      const geo = new THREE.BoxGeometry(s.w, 6, s.h);
      const mat = new THREE.MeshLambertMaterial({ color: s.dir==='up' ? 0xc2183f : 0x5a3a42 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(s.x+s.w/2, 3, s.y+s.h/2);
      floorGroup.add(m);
    });
    // Kafeterya: ortada yuvarlak masa, üstünde kırmızı acil toplantı butonu
    const tb = fl.table;
    if (tb) {
      const woodMat = new THREE.MeshLambertMaterial({ color: 0xb9773f });
      const darkWood = new THREE.MeshLambertMaterial({ color: 0x7a4a24 });
      const top = new THREE.Mesh(new THREE.CylinderGeometry(tb.r, tb.r, 10, 48), woodMat);
      top.position.set(tb.x, 46, tb.y);
      floorGroup.add(top);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(10, 16, 46, 16), darkWood);
      leg.position.set(tb.x, 21, tb.y);
      floorGroup.add(leg);
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 10;
        const seat = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 18, 16), darkWood);
        seat.position.set(tb.x + Math.cos(a) * (tb.r + 22), 9, tb.y + Math.sin(a) * (tb.r + 22));
        floorGroup.add(seat);
      }
      const base = new THREE.Mesh(new THREE.CylinderGeometry(26, 29, 6, 28), new THREE.MeshLambertMaterial({ color: 0x2a2228 }));
      base.position.set(tb.x, 52.5, tb.y);
      floorGroup.add(base);
      const red = new THREE.Mesh(new THREE.CylinderGeometry(17, 19, 9, 28), new THREE.MeshLambertMaterial({ color: 0xe01828, emissive: 0x6a0010 }));
      red.position.set(tb.x, 59.5, tb.y);
      floorGroup.add(red);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xff2a38, emissive: 0x550008 }));
      dome.position.set(tb.x, 64, tb.y);
      dome.scale.y = 0.55;
      floorGroup.add(dome);
    }
    // Görev işaretleri (sadece oyuncunun kendi görevleri için görünür)
    taskMarkers = [];
    (MAPS.tasks || []).forEach(st => {
      const grp = new THREE.Group();
      grp.position.set(st.x, 0, st.y);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(22, 3.5, 8, 28), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 1.5;
      grp.add(ring);
      const box = new THREE.Mesh(new THREE.BoxGeometry(16, 16, 16), mat);
      box.position.y = 30;
      grp.add(box);
      grp.userData.taskId = st.id;
      floorGroup.add(grp);
      taskMarkers.push(grp);
    });
    buildFurniture3D(fl);
    // terrace open balcony: real sky backdrop (upper floor bottom band)
    const terrace = fl.rooms.find(r => r.key === 'terrace');
    const isUpper = (MAPS.floors.indexOf(fl) === 1);
    if (terrace || isUpper) {
      const cx = terrace ? (terrace.x + terrace.w/2) : (MAPS.W/2);
      const cz = terrace ? (terrace.y + terrace.h/2) : (MAPS.H - 120);
      const skyGeo = new THREE.SphereGeometry(420, 24, 12, 0, Math.PI*2, 0, Math.PI/2);
      const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ color: 0x87ceeb, side: THREE.BackSide }));
      sky.position.set(cx, 0, cz);
      floorGroup.add(sky);
      const sun = new THREE.Mesh(new THREE.SphereGeometry(28, 16, 16), new THREE.MeshBasicMaterial({ color: 0xfff2a6 }));
      sun.position.set(cx + 120, 320, cz - 180);
      floorGroup.add(sun);
      for (let i = 0; i < 6; i++) {
        const cloud = new THREE.Mesh(new THREE.PlaneGeometry(90, 30), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
        cloud.position.set(cx - 180 + i*70, 260 + (i%2)*30, cz - 120 + (i%3)*40);
        cloud.rotation.x = -Math.PI/2;
        floorGroup.add(cloud);
      }
      // remove terrace walls to make it open: hide wall meshes inside terrace bbox
    }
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
    charTexture[pid] = tex;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(60, 60, 1);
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
      sp.position.set(pos.x, 30, pos.y);
      drawCharToCanvas(p.id, p, pos, ts);
    });
    Object.keys(charSprite).forEach(pid => { if (!seen.has(pid)) charSprite[pid].visible = false; });
    // camera follow
    if (mePos) {
      const tx = mePos.x, tz = mePos.y;
      const dist = 260, height = 310; // pitch ~50 deg, farther
      camera.position.set(tx, height, tz + dist);
      camera.lookAt(tx, 0, tz);
    } else {
      camera.position.set(MAPS.W/2, 310, MAPS.H/2 + 260);
      camera.lookAt(MAPS.W/2, 0, MAPS.H/2);
    }
    // görev işaretleri: kendi görevlerim, dönerek
    const myTaskMap = {};
    (view.tasks || []).forEach(tk => { myTaskMap[tk.id] = tk; });
    const meSpriteP = view.players.find(p => p.id === meId);
    const meAliveNow = !!(meSpriteP && meSpriteP.a);
    const canTasks = meAliveNow && (F.role || 'innocent') !== 'killer';
    taskMarkers.forEach(m => {
      const tk = myTaskMap[m.userData.taskId];
      m.visible = !!(canTasks && tk && !tk.done);
      if (m.visible) {
        const b = m.children[1];
        if (b) { b.rotation.y = ts * 0.002; b.position.y = 30 + Math.sin(ts * 0.004) * 4; }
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
    let h = '<div class="hud-tasks-title">' + F.icon('quests') + ' ' + E(t('tasksTitle')) + '</div>';
    mine.forEach(tk => {
      const st = (MAPS.tasks || []).find(x => x.id === tk.id);
      if (!st) return;
      h += '<div class="hud-task' + (tk.done ? ' done' : '') + '"><span class="ht-ic">' + F.icon(tk.done ? 'check' : 'quests') + '</span><span class="ht-name">' + E(lname(st.name)) + '</span></div>';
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

    const roleEl = document.getElementById('hudRole');
    const r = F.role || 'innocent';
    roleEl.className = 'hud-role r-' + r;
    roleEl.innerHTML = '<span class="role-ic">' + F.icon(F.roleEmoji(r)) + '</span><b>' + E(F.roleLabel(r)) + '</b>';

    const btn = document.getElementById('hudAction');
    const meP = view.players.find(p => p.id === meId);
    const inMeeting = !!view.meeting;
    if (btn) {
      const aliveMe = !!(meP && meP.a && view.state === 'playing' && !inMeeting);
      let show = false, cls = 'action-btn', html = '';
      if (aliveMe) {
        if (r !== 'killer' && view.emergencyReady && nearButton()) {
          show = true; cls = 'action-btn r-emergency';
          html = F.icon('flag') + ' ' + E(t('emergencyAction')) + (localCd > 0 ? ' ' + localCd.toFixed(1) : '');
        } else {
          const st = r !== 'killer' ? nearStation() : null;
          if (st) {
            show = true; cls = 'action-btn r-task';
            html = F.icon('quests') + ' ' + E(t('taskAction'));
          } else if (r === 'killer' || r === 'sheriff' || r === 'rescuer') {
            show = true; cls = 'action-btn r-' + r + (localCd > 0 ? ' cd' : '');
            html = localCd > 0 ? F.icon('hourglass') + ' ' + localCd.toFixed(1) : (r === 'killer' ? F.icon('knife') + ' ' + t('actionKill') : F.icon('gun') + ' ' + t('actionShoot'));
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
        rpt.innerHTML = F.icon('flag') + ' ' + E(t('reportBody'));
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
    view.players.forEach(p => {
      const cur = view.pos[p.id];
      if (!cur) return;
      if (cur.f !== p.f) { cur.f = p.f; cur.x = p.x; cur.y = p.y; return; }
      const d = Math.hypot(p.x - cur.x, p.y - cur.y);
      if (d > 90) { cur.x = p.x; cur.y = p.y; view.moving[p.id] = false; return; }
      view.moving[p.id] = d > 1.2;
      if (d > 1.2) view.walk[p.id] = (view.walk[p.id] || 0) + dt * 11;
      cur.x += (p.x - cur.x) * k;
      cur.y += (p.y - cur.y) * k;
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
      view.pos = {}; view.results = null; view.result = null; view.walk = {}; view.moving = {};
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
    const seen = new Set();
    view.players.forEach(p => {
      seen.add(p.id);
      const cur = view.pos[p.id];
      if (!cur || cur.f !== p.f || Math.hypot(p.x - cur.x, p.y - cur.y) > 80) view.pos[p.id] = { x: p.x, y: p.y, f: p.f };
    });
    Object.keys(view.pos).forEach(id => { if (!seen.has(id)) { delete view.pos[id]; delete view.walk[id]; delete view.moving[id]; } });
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
    else if (ev.type === 'task' && ev.by === meId) {
      const st = (MAPS.tasks || []).find(x => x.id === ev.taskId);
      if (st) addFeed(t('taskDone', { name: lname(st.name) }));
    }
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
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const k = KEYMAP[e.code];
    if (k) { if (!keys[k]) { keys[k] = true; sendInput(false); } e.preventDefault(); return; }
    if ((e.code === 'KeyE' || e.code === 'Space') && !e.repeat) { doAction(); e.preventDefault(); return; }
    if (e.code === 'KeyR' && !e.repeat) { tryReport(); e.preventDefault(); }
  }
  function onKeyUp(e) {
    if (!F.gameVisible()) return;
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
