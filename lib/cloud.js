/* Florexia - bulut kaydı: veriyi Firebase Realtime Database ile eşitler.
   FIREBASE_SERVICE_ACCOUNT yoksa hiçbir şey yapmaz; oyun yerel data.json ile çalışır. */
let database = null;
let source = null;
let timer = null;
let busy = false;
let dirty = false;
let fails = 0;
let lastPush = 0;
const MIN_GAP = 2000;

async function init() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return false;
  const { initializeApp, getApps, getApp, cert } = require('firebase-admin/app');
  const { getDatabase } = require('firebase-admin/database');
  const cred = JSON.parse(raw);
  const url = process.env.FIREBASE_DB_URL || ('https://' + cred.project_id + '-default-rtdb.firebaseio.com');
  const app = getApps().length ? getApp() : initializeApp({ credential: cert(cred), databaseURL: url });
  database = getDatabase(app);
  return true;
}

function bind(data) { source = data; }

async function pull() {
  if (!database) return null;
  const snap = await database.ref('/').once('value');
  return snap.exists() ? snap.val() : null;
}

async function send() {
  if (!database || !source) return;
  if (busy) { dirty = true; return; }
  dirty = false;
  busy = true;
  try {
    await database.ref('/').set(source);
    lastPush = Date.now();
    fails = 0;
  } catch (e) {
    dirty = true;
    fails++;
    console.error('Bulut kaydı başarısız:', e.message);
  } finally {
    busy = false;
    if (dirty) schedule();
  }
}

function schedule() {
  if (!database || !source || timer || busy) return;
  const gap = Math.min(60000, MIN_GAP * (fails + 1));
  const wait = Math.max(0, gap - (Date.now() - lastPush));
  timer = setTimeout(() => { timer = null; send(); }, wait);
  if (timer.unref) timer.unref();
}

function push() { dirty = true; schedule(); }

async function pushNow() {
  if (!database || !source) return;
  dirty = true;
  await send();
}

async function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!database || !source) return;
  dirty = true;
  let guard = 0;
  while ((busy || dirty) && guard++ < 8) {
    if (busy) { await new Promise((r) => setTimeout(r, 400)); continue; }
    await send();
  }
  if (timer) { clearTimeout(timer); timer = null; }
}

module.exports = { init, bind, pull, push, pushNow, flush };
