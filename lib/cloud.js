/* Florexia - bulut kaydı: veriyi Firebase Realtime Database ile eşitler (REST).
   FIREBASE_SERVICE_ACCOUNT yoksa hiçbir şey yapmaz; oyun yerel data.json ile çalışır.
   Node ve Cloudflare Workers uyumludur (fetch + WebCrypto). */
let cred = null;      // { email, key, url }
let source = null;
let timer = null;
let busy = false;
let dirty = false;
let fails = 0;
let lastPush = 0;
let token = null;
let tokenExp = 0;
const MIN_GAP = 2000;

function b64url(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlText(text) {
  const enc = new TextEncoder().encode(text);
  return b64url(enc);
}

async function init() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return false;
  const c = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const url = (process.env.FIREBASE_DB_URL || ('https://' + c.project_id + '-default-rtdb.firebaseio.com')).replace(/\/+$/, '');
  const pem = String(c.private_key || '').replace(/\\n/g, '\n').replace(/\r/g, '');
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, '').replace(/-----END PRIVATE KEY-----/, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der.buffer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  cred = { email: c.client_email, key, url };
  token = null; tokenExp = 0;
  return true;
}

async function getToken() {
  if (token && Date.now() < tokenExp - 60000) return token;
  const now = Math.floor(Date.now() / 1000);
  const header = b64urlText(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64urlText(JSON.stringify({
    iss: cred.email,
    scope: 'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now, exp: now + 3600
  }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cred.key, new TextEncoder().encode(header + '.' + claims));
  const assertion = header + '.' + claims + '.' + b64url(sig);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + encodeURIComponent(assertion)
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error('token alinamadi: ' + (data.error_description || data.error || res.status));
  token = data.access_token;
  tokenExp = Date.now() + (Number(data.expires_in) || 3600) * 1000;
  return token;
}

function bind(data) { source = data; }

async function pull() {
  if (!cred) return null;
  const t = await getToken();
  const res = await fetch(cred.url + '/.json?access_token=' + encodeURIComponent(t));
  if (!res.ok) throw new Error('bulut okuma ' + res.status);
  const text = await res.text();
  if (!text || text === 'null') return null;
  return JSON.parse(text);
}

async function send() {
  if (!cred || !source) return;
  if (busy) { dirty = true; return; }
  dirty = false;
  busy = true;
  try {
    const t = await getToken();
    const res = await fetch(cred.url + '/.json?access_token=' + encodeURIComponent(t), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(source)
    });
    if (!res.ok) throw new Error('bulut yazma ' + res.status);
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
  if (!cred || !source || timer || busy) return;
  const gap = Math.min(60000, MIN_GAP * (fails + 1));
  const wait = Math.max(0, gap - (Date.now() - lastPush));
  timer = setTimeout(() => { timer = null; send(); }, wait);
  if (timer.unref) timer.unref();
}

function push() { dirty = true; schedule(); }

async function pushNow() {
  if (!cred || !source) return;
  dirty = true;
  await send();
}

async function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!cred || !source) return;
  dirty = true;
  let guard = 0;
  while ((busy || dirty) && guard++ < 8) {
    if (busy) { await new Promise((r) => setTimeout(r, 400)); continue; }
    await send();
  }
  if (timer) { clearTimeout(timer); timer = null; }
}

module.exports = { init, bind, pull, push, pushNow, flush };
