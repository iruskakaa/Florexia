const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const https = require('https');
const { GoogleAuth } = require('google-auth-library');

const PROJECT = 'florexia-45670';
const SITE = 'florexia-45670';
const PUB = path.join(__dirname, '..', 'public');
const API = 'https://firebasehosting.googleapis.com/v1beta1';
const BASE = `projects/${PROJECT}/sites/${SITE}`;

(async () => {
  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
  const client = await auth.getClient();
  const token = (await client.getAccessToken()).token;
  const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };

  const files = {};
  const list = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const rel = '/' + path.relative(PUB, p).split(path.sep).join('/');
        const gz = zlib.gzipSync(fs.readFileSync(p), { level: 9 });
        const hash = crypto.createHash('sha256').update(gz).digest('hex');
        files[rel] = hash;
        list.push({ rel, gz, hash });
      }
    }
  })(PUB);

  let r = await fetch(`${API}/sites/${SITE}/versions`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ config: { rewrites: [{ glob: '/indir', path: '/indir.html' }, { glob: '/hakkinda', path: '/hakkinda.html' }, { glob: '**', path: '/index.html' }], headers: [{ glob: '/', headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' } }, { glob: '/index.html', headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' } }, { glob: '/indir', headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' } }, { glob: '/indir.html', headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' } }, { glob: '/hakkinda', headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' } }, { glob: '/hakkinda.html', headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' } }, { glob: '/js/**', headers: { 'Cache-Control': 'no-cache' } }, { glob: '/css/**', headers: { 'Cache-Control': 'no-cache' } }] } })
  });
  let v = await r.json();
  if (!r.ok) throw new Error('create version: ' + JSON.stringify(v));
  const versionId = v.name.split('/').pop();
  console.log('version', versionId);

  r = await fetch(`${API}/sites/${SITE}/versions/${versionId}:populateFiles`, {
    method: 'POST', headers: H, body: JSON.stringify({ files })
  });
  const pop = await r.json();
  if (!r.ok) throw new Error('populate: ' + JSON.stringify(pop));
  const need = new Set(pop.uploadRequiredHashes || []);
  console.log('upload', need.size, 'of', list.length);

  const uploadUrl = pop.uploadUrl;
  let idx = 0;
  async function worker() {
    while (idx < list.length) {
      const f = list[idx++];
      if (!need.has(f.hash)) continue;
      await new Promise((res, rej) => {
        const u = new URL(`${uploadUrl}/${f.hash}`);
        const req = https.request({
          hostname: u.hostname, path: u.pathname + u.search, method: 'POST',
          headers: {
            'Authorization': 'Bearer ' + token,
            'Content-Type': 'application/octet-stream',
            'Content-Length': f.gz.length
          }
        }, (resp) => {
          let body = '';
          resp.on('data', c => body += c);
          resp.on('end', () => {
            if (resp.statusCode >= 200 && resp.statusCode < 300) res();
            else rej(new Error('upload ' + f.rel + ' ' + resp.statusCode + ' ' + body));
          });
        });
        req.on('error', rej);
        req.end(f.gz);
      });
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));

  r = await fetch(`${API}/sites/${SITE}/versions/${versionId}?updateMask=status`, {
    method: 'PATCH', headers: H, body: JSON.stringify({ status: 'FINALIZED' })
  });
  const fin = await r.json();
  if (!r.ok) throw new Error('finalize: ' + JSON.stringify(fin));
  console.log('finalized', fin.status);

  r = await fetch(`${API}/projects/${PROJECT}/sites/${SITE}/channels/live/releases?versionName=${encodeURIComponent(`${BASE}/versions/${versionId}`)}`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ message: 'Yürüyüş animasyonu ve hareket yumuşatma düzeltmesi' })
  });
  const rel = await r.json();
  if (!r.ok) throw new Error('release: ' + JSON.stringify(rel));
  console.log('released', rel.name);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
