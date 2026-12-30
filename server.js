/* Florexia - sunucu: REST API + Socket.IO (odalar, sohbet, oyun motoru) */
const rt = require('./lib/rt');
const express = rt.express;
const http = rt.http;
const { Server } = rt.SocketServer;
const crypto = require('crypto');
const path = require('path');
const D = require('./lib/data');
const FURNITURE = require('./public/js/furniture-layout.js');
const MAPS = require('./public/js/game-map.js');

const app = express();
const server = http.createServer(app);
// Sitenin ön yüzü farklı bir adreste olabilir (ör. florexa.web.app); izin verilen adresler.
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || 'https://florexia.web.app,https://florexia.firebaseapp.com').split(',').map((s) => s.trim()).filter(Boolean);
const originAllowed = (o) => !o || ALLOWED_ORIGINS.includes(o);
const io = new Server(server, { cors: { origin: (origin, cb) => cb(null, originAllowed(origin)) } });
const PORT = process.env.PORT || 3000;
app.set('trust proxy', 1);
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (o && originAllowed(o)) {
    res.setHeader('Access-Control-Allow-Origin', o);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
});
const DAY = 86400000;

function bestFriendBadgeCountServer(u, nowTs) {
  const set = new Set((u.bestFriends || []).map(b => b.userId));
  for (const f of (u.friends || [])) {
    if (D.dayCount(f.since, nowTs) >= 100) set.add(f.userId);
  }
  return set.size;
}
function eligibleForIt(u) {
  if (!u) return false;
  const ageDays = D.dayCount(u.createdAt, Date.now());
  return (u.friends || []).length >= 200 && bestFriendBadgeCountServer(u, Date.now()) >= 10 && ageDays >= 100;
}
function closeBadgeVotePeriod(type, p, nowTs) {
  if (!p || !p.votes) return;
  const closedAt = nowTs || now();
  const tally = {};
  for (const targetId of Object.values(p.votes)) {
    tally[targetId] = (tally[targetId] || 0) + 1;
  }
  const maleBadge = type === 'drama' ? 'drama_king' : 'it_boy';
  const femaleBadge = type === 'drama' ? 'drama_queen' : 'it_girl';
  const winners = [];
  for (const gender of ['e', 'k']) {
    let bestId = null, bestVotes = 0;
    for (const [targetId, count] of Object.entries(tally)) {
      const u = getUser(targetId);
      if (!u || u.gender !== gender) continue;
      if (type === 'it' && !eligibleForIt(u)) continue;
      if (count > bestVotes) { bestVotes = count; bestId = targetId; }
    }
    if (bestId && bestVotes > 0) {
      const u = getUser(bestId);
      if (u) {
        u.badges = Array.isArray(u.badges) ? u.badges : [];
        const bid = gender === 'e' ? maleBadge : femaleBadge;
        if (!u.badges.includes(bid)) u.badges.push(bid);
        D.refreshBadges(u);
        winners.push({ ...baseUser(u), gender, votes: bestVotes, badgeId: bid });
      }
    }
  }
  if (winners.length) {
    if (!Array.isArray(D.db.badgeWinners)) D.db.badgeWinners = [];
    D.db.badgeWinners.push({
      type,
      periodStart: p.periodStart || 0,
      periodEnd: p.periodEnd || closedAt,
      closedAt,
      winners
    });
    if (D.db.badgeWinners.length > 12) D.db.badgeWinners = D.db.badgeWinners.slice(-12);
  }
  D.save();
}
function ensureBadgeVotePeriod(type) {
  const nowTs = now();
  const len = type === 'drama' ? 60 * DAY : 120 * DAY;
  let p = D.db.badgeVotes && D.db.badgeVotes[type];
  // Eski (ertelemesiz) dönem varsa iptal edilir; oylama 2 ay sonra başlar.
  if (p && !p.delayed) p = null;
  if (!p || nowTs >= p.periodEnd) {
    let opensAt = nowTs + 60 * DAY;
    if (p) { closeBadgeVotePeriod(type, p, nowTs); opensAt = p.periodEnd; }
    p = { periodStart: opensAt, periodEnd: opensAt + len, votes: {}, delayed: true };
    if (!D.db.badgeVotes) D.db.badgeVotes = { drama: null, it: null };
    D.db.badgeVotes[type] = p;
    D.save();
  }
  return p;
}
const ROOM_MAX = 10;
const GAME_TIME = 8 * 60 * 1000;
const MEETING_TIME = Number(process.env.MEETING_TIME_MS) || 60 * 1000;

app.use(express.json({ limit: '20mb' }));

// İstek günlüğü: hata ayıklama için /api isteklerini terminale yazar.
app.use('/api', (req, res, next) => {
  const origJson = res.json.bind(res);
  res.locals.errCode = '';
  res.json = (body) => { if (body && body.error) res.locals.errCode = body.error; return origJson(body); };
  res.on('finish', () => {
    if (req.method !== 'GET' || res.statusCode >= 400) {
      console.log(new Date().toISOString().slice(11, 19), req.method, req.originalUrl.split('?')[0], res.statusCode, res.locals.errCode || '');
    }
  });
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// Android APK indirme sayfası (bordo/siyah, tuşlu)
app.get('/indir', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'indir.html'));
});

// Android APK dosyası
app.get('/Florexia.apk', (req, res) => {
  res.type('application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="Florexia.apk"');
  res.sendFile(path.join(__dirname, 'dist', 'Florexia.apk'));
});

D.load();

const sockets = new Map();     // userId -> Set(socket)
const onlineSet = new Set();
const proposals = new Map();   // evlilik teklifleri
const rooms = new Map();       // code -> room

/* ============================ YARDIMCILAR ============================ */
const now = () => Date.now();
const getUser = (id) => D.db.users[id] || null;
const pub = (u) => D.publicUser(u, onlineSet);

function emitUser(userId, event, data) {
  const set = sockets.get(userId);
  if (!set) return;
  for (const s of set) s.emit(event, data);
}
function pushMe(u) { if (u) { D.refreshBadges(u); D.save(); } emitUser(u.id, 'me', pub(u)); }
function notify(userId, payload) { emitUser(userId, 'notify', payload); }
function clientIp(req) {
  return String((req.headers['x-forwarded-for'] || '').split(',')[0] || req.ip || '').trim();
}
function banUser(t, reason) {
  if (!t || t.banned) return false;
  t.banned = true; t.bannedAt = now(); t.bannedReason = reason || '';
  for (const [tok, uid] of Object.entries(D.db.sessions || {})) if (uid === t.id) delete D.db.sessions[tok];
  const set = sockets.get(t.id);
  if (set) { for (const s of set) { try { s.emit('banned'); s.disconnect(true); } catch (e) { /* yok */ } } }
  sockets.delete(t.id); onlineSet.delete(t.id);
  D.save();
  return true;
}
function broadcastPresence() {
  const map = {};
  for (const r of rooms.values()) for (const p of r.players) map[p.userId] = r.code;
  io.emit('presence', { ids: Array.from(onlineSet), rooms: map });
}

function touchWeek() {
  const wk = D.weekKey();
  if (D.db.weekKey !== wk) {
    D.db.weekKey = wk;
    for (const u of Object.values(D.db.users)) { u.weeklyFame = 0; u.weeklyLikes = 0; }
    D.save();
  }
}
function addXp(u, amount) {
  if (!u || amount <= 0 || u.level >= D.MAX_LEVEL) return;
  u.xp += amount;
  const nl = D.levelFromXp(u.xp);
  if (nl > u.level) {
    u.level = nl;
    notify(u.id, { type: 'levelup', level: nl, diamonds: 0 });
    grantLevelRewards(u);
  }
}
/* Her 5 seviyede bir elmas; 50/100/150/200. seviyelerde ayrıca çerçeve. Bir kez verilir. */
function grantLevelRewards(u) {
  if (!u) return [];
  if (!Array.isArray(u.claimedLevelRewards)) u.claimedLevelRewards = [];
  const given = [];
  const top = Math.min(D.MAX_LEVEL, D.LEVEL_REWARD_MAX, u.level || 1);
  for (let lvl = 5; lvl <= top; lvl += 5) {
    if (u.claimedLevelRewards.includes(lvl)) continue;
    const r = D.levelRewardFor(lvl);
    if (!r) continue;
    u.claimedLevelRewards.push(lvl);
    u.diamonds = (u.diamonds || 0) + r.diamonds;
    u.maxDiamonds = Math.max(u.maxDiamonds || 0, u.diamonds);
    if (r.frame && u.inventory && Array.isArray(u.inventory.frames) && !u.inventory.frames.includes(r.frame)) u.inventory.frames.push(r.frame);
    given.push(r);
    notify(u.id, { type: 'levelreward', level: r.level, diamonds: r.diamonds, frame: r.frame || '' });
  }
  return given;
}
function addFame(u, amount) {
  if (!u || !amount) return;
  touchWeek();
  u.fame += amount;
  u.weeklyFame += amount;
}
function progress(u, type, n = 1) {
  if (!u) return;
  for (const q of u.quests) {
    if (!q || q.done) continue;
    const def = D.QUEST_BY_ID[q.id];
    if (def && def.type === type) {
      q.progress = Math.min(def.target, q.progress + n);
      if (q.progress >= def.target) q.done = true;
    }
  }
}
const areFriends = (u, otherId) => u.friends.some(f => f.userId === otherId);
const isBlocked = (u, otherId) => u.blocked.includes(otherId);
const blockedEither = (a, b) => isBlocked(a, b.id) || isBlocked(b, a.id);
const friendDays = (u, otherId) => {
  const f = u.friends.find(f => f.userId === otherId);
  return f ? D.dayCount(f.since) : 0;
};
function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}
function cleanMedia(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s) || /^data:image\//i.test(s) || /^data:video\//i.test(s)) return s.slice(0, 14 * 1024 * 1024);
  return '';
}
function slotsOf(u) { return 1 + (u.extraMarriageSlot ? 1 : 0); }
function miniUser(u) {
  return { id: u.id, name: u.name, username: u.username, avatar: u.avatar, frame: u.equipped.frame, gender: u.gender, level: u.level, online: onlineSet.has(u.id), showOnline: !!(u.settings && u.settings.showOnline), lastSeen: u.lastSeen };
}
function gbUserMini(u) {
  if (!u) return null;
  return { id: u.id, name: u.name || u.username || '?', username: u.username || '', avatar: u.avatar || '', frame: (u.equipped && u.equipped.frame) || 'frame_default', gender: u.gender || 'k' };
}
function guestbookView(t, viewerId) {
  const list = Array.isArray(t.guestbook) ? t.guestbook : [];
  return list.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(e => ({
    id: e.id, from: gbUserMini(getUser(e.from)), text: e.text, ts: e.ts,
    likes: (e.likes || []).length, likedByMe: (e.likes || []).includes(viewerId),
    replies: (e.replies || []).slice().sort((a, b) => (a.ts || 0) - (b.ts || 0)).map(r => ({ id: r.id, from: gbUserMini(getUser(r.from)), text: r.text, ts: r.ts }))
  }));
}
function confessionView(c, uid) {
  const likes = Array.isArray(c.likes) ? c.likes : [];
  const replies = Array.isArray(c.replies) ? c.replies : [];
  return { id: c.id, text: c.text, ts: c.ts, likes: likes.length, likedByMe: likes.includes(uid), replies: replies.slice(-50).map(r => ({ id: r.id, text: r.text, ts: r.ts })) };
}
function noteView(n, uid) {
  const likes = Array.isArray(n.likes) ? n.likes : [];
  const author = getUser(n.by);
  const tagUser = n.tag ? getUser(n.tag) : null;
  return { id: n.id, text: n.text, ts: n.ts, likes: likes.length, likedByMe: likes.includes(uid), author: author ? miniUser(author) : null, tag: tagUser ? miniUser(tagUser) : null };
}

/* ============================ REST API ============================ */
const api = express.Router();

function auth(req, res, next) {
  const u = D.userByToken(req.headers['x-token']);
  if (!u) return res.status(401).json({ error: 'AUTH' });
  if (u.banned) return res.status(403).json({ error: 'BANNED' });
  req.user = u;
  next();
}

api.get('/ping', (req, res) => res.json({ ok: true, time: now() }));

api.post('/register', (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const name = cleanText(req.body.name, 24) || username;
  const gender = req.body.gender === 'e' ? 'e' : (req.body.gender === 'k' ? 'k' : '');
  const birthday = D.cleanBirthday(req.body.birthday);
  if (!/^[a-z0-9_]{3,16}$/.test(username)) return res.status(400).json({ error: 'BAD_USERNAME' });
  if (password.length < 4) return res.status(400).json({ error: 'BAD_PASSWORD' });
  if (!gender) return res.status(400).json({ error: 'BAD_GENDER' });
  if (!birthday) return res.status(400).json({ error: 'BAD_BIRTHDAY' });
  if (D.findUserByUsername(username)) return res.status(400).json({ error: 'USERNAME_TAKEN' });
  const u = D.createUser({ username, password, name, gender, birthday });
  res.json({ token: u.token, user: pub(u) });
});

api.post('/login', (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const u = D.findUserByUsername(username);
  if (!u || u.passwordHash !== D.hashPassword(password)) return res.status(400).json({ error: 'BAD_LOGIN' });
  if (u.banned) return res.status(403).json({ error: 'BANNED' });
  if (!u.token) { u.token = crypto.randomBytes(16).toString('hex'); D.db.sessions[u.token] = u.id; }
  D.db.sessions[u.token] = u.id;
  D.save();
  res.json({ token: u.token, user: pub(u) });
});

api.get('/me', auth, (req, res) => { ensureBadgeVotePeriod('drama'); ensureBadgeVotePeriod('it'); D.refreshBadges(req.user); const levelRewards = grantLevelRewards(req.user); D.save(); res.json({ user: pub(req.user), levelRewards }); });

api.patch('/profile', auth, (req, res) => {
  const u = req.user, b = req.body;
  if (b.name !== undefined) { const n = cleanText(b.name, 24); if (n) u.name = n; }
  if (b.bio !== undefined) u.bio = cleanText(b.bio, 300);
  if (b.avatar !== undefined) u.avatar = cleanMedia(b.avatar);
  if (b.banner !== undefined) u.banner = cleanMedia(b.banner);
  if (b.guestbookColor !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(b.guestbookColor || ''))) u.guestbookColor = String(b.guestbookColor);
  if (b.music !== undefined) u.music = D.MUSIC_TRACKS.some(t => t.id === b.music) ? b.music : '';
  if (b.profileBg !== undefined) {
    const v = b.profileBg;
    if (v === null || v === '') { u.profileBg = null; }
    else if (typeof v === 'object') {
      const kind = v.kind === 'image' || v.kind === 'video' || v.kind === 'color' ? v.kind : null;
      let value = '';
      if (kind === 'color') {
        value = D.COLORS.some(c => c.id === v.value) ? v.value : '';
      } else {
        value = cleanMedia(v.value);
      }
      u.profileBg = kind && value ? { kind, value } : null;
    }
  }
  D.save(); pushMe(u); broadcastRoomOfUser(u.id);
  res.json({ ok: true, user: pub(u) });
});

api.post('/username', auth, (req, res) => {
  const u = req.user;
  const un = String(req.body.username || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{3,16}$/.test(un)) return res.status(400).json({ error: 'BAD_USERNAME' });
  if (un === u.username.toLowerCase()) return res.status(400).json({ error: 'SAME' });
  const other = D.findUserByUsername(un);
  if (other && other.id !== u.id) return res.status(400).json({ error: 'USERNAME_TAKEN' });
  const free = u.usernameFreeUsed < 2;
  if (!free && u.diamonds < 40) return res.status(400).json({ error: 'NOT_ENOUGH' });
  if (free) u.usernameFreeUsed++; else u.diamonds -= 40;
  u.username = un;
  D.save(); pushMe(u);
  res.json({ ok: true, user: pub(u), free });
});

api.get('/user/by-username/:username', auth, (req, res) => {
  const t = D.findUserByUsername(String(req.params.username || '').trim().toLowerCase());
  if (!t || t.banned) return res.status(404).json({ error: 'NOT_FOUND' });
  res.json({ id: t.id, username: t.username });
});

api.get('/user/:id', auth, (req, res) => {
  const u = req.user, t = getUser(req.params.id);
  if (t) {
    if (t.id !== u.id) {
      t.profileViews = (typeof t.profileViews === 'number' ? t.profileViews : 0) + 1;
      D.save();
    }
    D.refreshBadges(t); D.save();
  }
  if (!t) return res.status(404).json({ error: 'NOT_FOUND' });
  const relation = {
    isMe: t.id === u.id,
    isFriend: areFriends(u, t.id),
    friendDays: friendDays(u, t.id),
    incoming: u.friendReqs.some(r => r.fromId === t.id),
    outgoing: t.friendReqs.some(r => r.fromId === u.id),
    blockedByMe: isBlocked(u, t.id),
    blockedMe: isBlocked(t, u.id),
    likedByMe: t.profileLikes.includes(u.id),
    incomingMarriage: t.marriages.some(m => m.partnerId === u.id),
    bestFriend: u.bestFriends.some(b => b.userId === t.id)
  };
  const clubs = Object.values(D.db.clubs).filter(c => c.members.some(m => m.userId === t.id)).map(c => clubBrief(c, u.id));
  res.json({ user: pub(t), relation, clubs, guestbook: guestbookView(t, u.id) });
});

/* ----- Ziyaretçi defteri (herkese açık profil notları) ----- */
api.post('/guestbook/:userId', auth, (req, res) => {
  const u = req.user, t = getUser(req.params.userId);
  if (!t) return res.status(404).json({ error: 'NOT_FOUND' });
  if (blockedEither(u, t)) return res.status(400).json({ error: 'BLOCKED' });
  const text = cleanText(req.body.text, 200);
  if (!text) return res.status(400).json({ error: 'EMPTY' });
  if (/(.)\1{9,}/.test(text)) return res.status(400).json({ error: 'CONF_SPAM' });
  if (!Array.isArray(t.guestbook)) t.guestbook = [];
  const nowTs = now();
  const mine = t.guestbook.filter(e => e && e.from === u.id);
  const last = mine.reduce((m, e) => Math.max(m, e.ts || 0), 0);
  if (last && nowTs - last < 10 * 1000) return res.status(400).json({ error: 'GB_FAST' });
  if (mine.filter(e => nowTs - (e.ts || 0) < 3600 * 1000).length >= 20) return res.status(400).json({ error: 'GB_LIMIT' });
  const norm = text.toLocaleLowerCase('tr');
  if (mine.some(e => nowTs - (e.ts || 0) < 24 * 3600 * 1000 && String(e.text).toLocaleLowerCase('tr') === norm)) return res.status(400).json({ error: 'GB_DUP' });
  const e = { id: crypto.randomBytes(6).toString('hex'), from: u.id, text, ts: nowTs, likes: [], replies: [] };
  t.guestbook.unshift(e);
  if (t.guestbook.length > 200) t.guestbook.length = 200;
  if (t.id !== u.id) notify(t.id, { type: 'gbnote', from: miniUser(u), text });
  D.save();
  res.json({ ok: true, guestbook: guestbookView(t, u.id) });
});
api.post('/guestbook/:id/like', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.ownerId);
  if (!t) return res.status(404).json({ error: 'NOT_FOUND' });
  const e = (t.guestbook || []).find(x => x && x.id === req.params.id);
  if (!e) return res.status(404).json({ error: 'NOT_FOUND' });
  if (blockedEither(u, t)) return res.status(400).json({ error: 'BLOCKED' });
  if (!Array.isArray(e.likes)) e.likes = [];
  const i = e.likes.indexOf(u.id);
  if (i >= 0) e.likes.splice(i, 1);
  else {
    e.likes.push(u.id);
    if (e.from && e.from !== u.id) notify(e.from, { type: 'gblike', from: miniUser(u) });
  }
  D.save();
  res.json({ ok: true, liked: i < 0, guestbook: guestbookView(t, u.id) });
});
api.post('/guestbook/:id/reply', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.ownerId);
  if (!t) return res.status(404).json({ error: 'NOT_FOUND' });
  const e = (t.guestbook || []).find(x => x && x.id === req.params.id);
  if (!e) return res.status(404).json({ error: 'NOT_FOUND' });
  if (blockedEither(u, t)) return res.status(400).json({ error: 'BLOCKED' });
  const text = cleanText(req.body.text, 200);
  if (!text) return res.status(400).json({ error: 'EMPTY' });
  if (/(.)\1{9,}/.test(text)) return res.status(400).json({ error: 'CONF_SPAM' });
  if (!Array.isArray(e.replies)) e.replies = [];
  if (e.replies.length >= 100) return res.status(400).json({ error: 'GB_LIMIT' });
  const nowTs = now();
  let lastReply = 0;
  for (const x of (t.guestbook || [])) for (const r of ((x && x.replies) || [])) if (r && r.from === u.id) lastReply = Math.max(lastReply, r.ts || 0);
  if (lastReply && nowTs - lastReply < 5 * 1000) return res.status(400).json({ error: 'GB_FAST' });
  const r = { id: crypto.randomBytes(5).toString('hex'), from: u.id, text, ts: nowTs };
  e.replies.push(r);
  if (e.from && e.from !== u.id) notify(e.from, { type: 'gbreply', from: miniUser(u), text });
  D.save();
  res.json({ ok: true, guestbook: guestbookView(t, u.id) });
});

api.post('/like/:id', auth, (req, res) => {
  const u = req.user, t = getUser(req.params.id);
  if (!t || t.id === u.id) return res.status(400).json({ error: 'BAD' });
  touchWeek();
  const i = t.profileLikes.indexOf(u.id);
  if (i >= 0) { t.profileLikes.splice(i, 1); t.weeklyLikes = Math.max(0, t.weeklyLikes - 1); }
  else {
    t.profileLikes.push(u.id); t.weeklyLikes++;
    progress(u, 'profile_likes', 1);
    notify(t.id, { type: 'like', from: miniUser(u) });
  }
  D.save(); pushMe(t);
  res.json({ ok: true, liked: i < 0, likeCount: t.profileLikes.length, user: pub(t) });
});

api.post('/posts', auth, (req, res) => {
  const u = req.user;
  const raw = Array.isArray(req.body.media) ? req.body.media : (Array.isArray(req.body.medias) ? req.body.medias : [req.body.media]);
  const medias = raw.map(cleanMedia).filter(Boolean).slice(0, 10);
  const caption = cleanText(req.body.caption, 200);
  if (!medias.length) return res.status(400).json({ error: 'NO_MEDIA' });
  u.posts.unshift({ id: crypto.randomBytes(5).toString('hex'), media: medias[0], medias, caption, ts: now(), likes: [], comments: [] });
  if (u.posts.length > 60) u.posts.length = 60;
  progress(u, 'post_photo', 1);
  D.save(); pushMe(u);
  res.json({ ok: true, posts: u.posts });
});

api.delete('/posts/:postId', auth, (req, res) => {
  const u = req.user;
  const before = u.posts.length;
  u.posts = u.posts.filter(p => p.id !== req.params.postId);
  if (u.posts.length === before) return res.status(404).json({ error: 'NOT_FOUND' });
  D.save(); pushMe(u);
  res.json({ ok: true, posts: u.posts });
});

api.post('/posts/:postId/like', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.ownerId);
  if (!t) return res.status(404).json({ error: 'NOT_FOUND' });
  const p = t.posts.find(p => p.id === req.params.postId);
  if (!p) return res.status(404).json({ error: 'NOT_FOUND' });
  if (!Array.isArray(p.likes)) p.likes = [];
  touchWeek();
  const i = p.likes.indexOf(u.id);
  if (i >= 0) { p.likes.splice(i, 1); t.weeklyLikes = Math.max(0, t.weeklyLikes - 1); }
  else { p.likes.push(u.id); t.weeklyLikes++; progress(u, 'like_posts', 1); if (t.id !== u.id) notify(t.id, { type: 'postlike', from: miniUser(u), postId: p.id }); }
  D.save(); pushMe(t);
  res.json({ ok: true, liked: i < 0, likes: p.likes.length, postLikes: t.posts.reduce((s, x) => s + ((x && x.likes) || []).length, 0) });
});

api.post('/posts/:postId/comment', auth, (req, res) => {
  const u = req.user;
  const t = getUser(req.body.ownerId);
  if (!t) return res.status(404).json({ error: 'NOT_FOUND' });
  const p = t.posts.find(p => p.id === req.params.postId);
  if (!p) return res.status(404).json({ error: 'NOT_FOUND' });
  if (!Array.isArray(p.comments)) p.comments = [];
  const text = cleanText(req.body.text, 200);
  if (!text) return res.status(400).json({ error: 'EMPTY' });
  p.comments.push({ id: crypto.randomBytes(4).toString('hex'), from: u.id, name: u.name, avatar: u.avatar, text, ts: now() });
  if (p.comments.length > 200) p.comments.shift();
  if (t.id !== u.id) notify(t.id, { type: 'comment', from: miniUser(u), postId: p.id, text });
  D.save(); pushMe(t);
  res.json({ ok: true, comments: p.comments });
});

/* ----- Hikayeler (24 saat) ----- */
function activeStoryList() {
  const nowTs = now();
  let list = Array.isArray(D.db.stories) ? D.db.stories : [];
  const before = list.length;
  list = list.filter(s => s && s.media && s.userId && (nowTs - (s.ts || 0)) < DAY && getUser(s.userId));
  if (list.length !== before) { D.db.stories = list; D.save(); }
  return list;
}
api.get('/stories', auth, (req, res) => {
  const list = activeStoryList();
  const map = {};
  for (const s of list) {
    if (!map[s.userId]) map[s.userId] = [];
    const likes = Array.isArray(s.likes) ? s.likes : [];
    map[s.userId].push({ id: s.id, userId: s.userId, media: s.media, ts: s.ts, likes: likes.length, likedByMe: likes.includes(req.user.id) });
  }
  const groups = Object.values(map).map(arr => {
    arr.sort((a, b) => a.ts - b.ts);
    const u = getUser(arr[0].userId);
    return { userId: arr[0].userId, user: miniUser(u), ts: Math.max(...arr.map(x => x.ts)), stories: arr };
  });
  groups.sort((a, b) => b.ts - a.ts);
  res.json({ stories: groups });
});
api.post('/stories', auth, (req, res) => {
  const u = req.user;
  const media = cleanMedia(req.body.media);
  if (!media) return res.status(400).json({ error: 'NO_MEDIA' });
  const list = activeStoryList();
  const mine = list.filter(s => s.userId === u.id);
  if (mine.length >= 40) return res.status(400).json({ error: 'TOO_MANY_STORIES' });
  const story = { id: crypto.randomBytes(5).toString('hex'), userId: u.id, media, ts: now(), likes: [] };
  list.push(story);
  D.db.stories = list;
  D.save();
  res.json({ ok: true, story });
});
api.delete('/stories/:id', auth, (req, res) => {
  const u = req.user;
  const list = activeStoryList();
  const s = list.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'NOT_FOUND' });
  if (s.userId !== u.id) return res.status(400).json({ error: 'NOT_ALLOWED' });
  D.db.stories = list.filter(x => x.id !== s.id);
  D.save();
  res.json({ ok: true });
});
api.post('/stories/:id/like', auth, (req, res) => {
  const u = req.user;
  const list = activeStoryList();
  const s = list.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'NOT_FOUND' });
  if (!Array.isArray(s.likes)) s.likes = [];
  const i = s.likes.indexOf(u.id);
  if (i >= 0) s.likes.splice(i, 1);
  else { s.likes.push(u.id); if (s.userId !== u.id) notify(s.userId, { type: 'storylike', from: miniUser(u) }); }
  D.save();
  res.json({ ok: true, liked: i < 0, likes: s.likes.length });
});

/* ----- Hediye ----- */
function giftAnimGift(gift) {
  return { id: gift.id, icon: gift.icon, img: gift.img || '', name: gift.name, price: gift.price, fame: gift.fame };
}
/* Odadaki herkese hediye animasyonunu gönderir (exceptIds: animasyonu zaten gören kullanıcılar). */
function emitRoomGiftAnim(room, sender, receiver, gift, exceptIds) {
  if (!room) return;
  const socks = io.sockets.adapter.rooms.get('room:' + room.code);
  if (!socks) return;
  const payload = { from: miniUser(sender), to: miniUser(receiver), gift: giftAnimGift(gift), ts: now() };
  for (const sid of socks) {
    const s = io.sockets.sockets.get(sid);
    if (!s) continue;
    const uid = s.data && s.data.userId;
    if (exceptIds && exceptIds.includes(uid)) continue;
    s.emit('giftanim', payload);
  }
}
function applyGift(sender, receiver, gift, opts) {
  opts = opts || {};
  if (!gift || D.catOf(gift.id) !== 'gift') return { error: 'BAD_GIFT' };
  if (sender.id === receiver.id) return { error: 'SELF' };
  if (blockedEither(sender, receiver)) return { error: 'BLOCKED' };
  if (sender.diamonds < gift.price) return { error: 'NOT_ENOUGH' };
  sender.diamonds -= gift.price;
  receiver.gifts = Array.isArray(receiver.gifts) ? receiver.gifts : [];
  receiver.gifts.unshift({ id: gift.id, from: sender.id, fromName: sender.name, ts: now() });
  if (receiver.gifts.length > 50) receiver.gifts.length = 50;
  addFame(receiver, gift.fame);
  addXp(sender, Math.max(10, Math.round(gift.price / 2)));
  addXp(receiver, Math.max(5, Math.round(gift.fame / 2)));
  progress(sender, 'send_gifts', 1);
  D.save(); pushMe(sender); pushMe(receiver);
  const info = { from: miniUser(sender), gift: giftAnimGift(gift) };
  if (!opts.skipNotify) notify(receiver.id, { type: 'gift', ...info });
  return { ok: true, info };
}

api.post('/gift', auth, (req, res) => {
  const r = getUser(req.body.to);
  if (!r) return res.status(404).json({ error: 'NOT_FOUND' });
  const gift = D.SHOP_BY_ID[req.body.giftId];
  const out = applyGift(req.user, r, gift);
  if (out.error) return res.status(400).json({ error: out.error });
  /* Odadayken atılan hediye, odadaki herkesin ekranında animasyonla çıkar. */
  const sRoom = roomOfUser(req.user.id);
  const rRoom = roomOfUser(r.id);
  const except = [req.user.id, r.id];
  if (sRoom) emitRoomGiftAnim(sRoom, req.user, r, gift, except);
  if (rRoom && rRoom !== sRoom) emitRoomGiftAnim(rRoom, req.user, r, gift, except);
  res.json({ ok: true, user: pub(req.user) });
});

/* ----- Mağaza / gardırop ----- */
api.post('/shop/buy', auth, (req, res) => {
  const u = req.user;
  const item = D.SHOP_BY_ID[req.body.itemId];
  if (!item || item.questOnly) return res.status(400).json({ error: 'BAD_ITEM' });
  if (D.catOf(item.id) === 'gift') return res.status(400).json({ error: 'USE_GIFT' });
  if (D.catOf(item.id) === 'upgrade') {
    if (u.extraMarriageSlot) return res.status(400).json({ error: 'OWNED' });
    if (u.diamonds < item.price) return res.status(400).json({ error: 'NOT_ENOUGH' });
    u.diamonds -= item.price; u.extraMarriageSlot = true;
  } else {
    const cat = D.catOf(item.id);
    const listKey = cat === 'frame' ? 'frames' : cat === 'hat' ? 'hats' : cat === 'shoe' ? 'shoes' : cat === 'ring' ? 'rings' : null;
    if (!listKey) return res.status(400).json({ error: 'BAD_ITEM' });
    const owned = cat === 'ring' ? false : u.inventory[listKey].includes(item.id);
    if (owned) return res.status(400).json({ error: 'OWNED' });
    if (u.diamonds < item.price) return res.status(400).json({ error: 'NOT_ENOUGH' });
    u.diamonds -= item.price;
    u.inventory[listKey].push(item.id);
  }
  progress(u, 'buy_item', 1);
  D.save(); pushMe(u);
  res.json({ ok: true, user: pub(u) });
});

api.post('/equip', auth, (req, res) => {
  const u = req.user;
  const slot = req.body.slot, id = req.body.itemId;
  if (slot === 'skin') {
    if (!D.SKINS.some(s => s.id === id)) return res.status(400).json({ error: 'BAD_ITEM' });
    u.equipped.skin = id;
  } else if (slot === 'color') {
    if (!D.COLORS.some(c => c.id === id)) return res.status(400).json({ error: 'BAD_ITEM' });
    u.equipped.color = id;
  } else if (slot === 'hat') {
    if (!D.HATS.some(h => h.id === id)) return res.status(400).json({ error: 'BAD_ITEM' });
    if (!(u.inventory.hats || []).includes(id)) return res.status(400).json({ error: 'NOT_OWNED' });
    u.equipped.hat = id;
  } else if (slot === 'frame') {
    if (!u.inventory.frames.includes(id)) return res.status(400).json({ error: 'NOT_OWNED' });
    u.equipped.frame = id;
  } else if (slot === 'shoe') {
    if (!D.SHOES.some(s => s.id === id)) return res.status(400).json({ error: 'BAD_ITEM' });
    if (!(u.inventory.shoes || []).includes(id)) return res.status(400).json({ error: 'NOT_OWNED' });
    u.equipped.shoes = id;
  } else if (slot === 'badge') {
    if (id !== '' && !(u.badges || []).includes(id)) return res.status(400).json({ error: 'NOT_OWNED' });
    u.equipped.badge = id || '';
  } else {
    return res.status(400).json({ error: 'BAD_ITEM' });
  }
  D.save(); pushMe(u); broadcastRoomOfUser(u.id);
  res.json({ ok: true, user: pub(u) });
});

/* ----- Görevler ----- */
api.post('/quests/claim', auth, (req, res) => {
  const u = req.user;
  const idx = u.quests.findIndex(q => q && q.id === req.body.questId);
  if (idx < 0) return res.status(400).json({ error: 'BAD' });
  const q = u.quests[idx], def = D.QUEST_BY_ID[q.id];
  if (!def) return res.status(400).json({ error: 'BAD' });
  if (!q.done) return res.status(400).json({ error: 'NOT_DONE' });
  const r = def.reward || {};
  const given = {};
  if (r.diamonds) { u.diamonds += r.diamonds; given.diamonds = r.diamonds; }
  if (r.frame) {
    if (u.inventory.frames.includes(r.frame)) { u.diamonds += 100; given.diamonds = (given.diamonds || 0) + 100; }
    else { u.inventory.frames.push(r.frame); given.frame = r.frame; }
  }
  u.questCounts[q.id] = (u.questCounts[q.id] || 0) + 1;
  const nq = D.pickQuest(u, [q.id]);
  u.quests[idx] = nq || { id: 'q_play3', progress: 0, done: false };
  D.save(); pushMe(u);
  res.json({ ok: true, given, user: pub(u) });
});

/* ----- Kullanıcı arama & arkadaşlar ----- */
api.get('/users/search', auth, (req, res) => {
  const u = req.user;
  const q = String(req.query.q || '').trim().toLowerCase();
  if (q.length < 2) return res.json({ users: [] });
  const list = Object.values(D.db.users).filter(x => x.id !== u.id && !blockedEither(u, x) && (x.username.toLowerCase().includes(q) || x.name.toLowerCase().includes(q)));
  list.sort((a, b) => (b.username.toLowerCase() === q ? 1 : 0) - (a.username.toLowerCase() === q ? 1 : 0));
  res.json({
    users: list.slice(0, 20).map(x => ({
      ...miniUser(x), online: onlineSet.has(x.id),
      isFriend: areFriends(u, x.id),
      outgoing: x.friendReqs.some(r => r.fromId === u.id),
      incoming: u.friendReqs.some(r => r.fromId === x.id)
    }))
  });
});

api.post('/friends/request', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.userId);
  if (!t || t.id === u.id) return res.status(400).json({ error: 'BAD' });
  if (blockedEither(u, t)) return res.status(400).json({ error: 'BLOCKED' });
  if (areFriends(u, t.id)) return res.status(400).json({ error: 'ALREADY_FRIENDS' });
  const incoming = u.friendReqs.find(r => r.fromId === t.id);
  if (incoming) {
    u.friendReqs = u.friendReqs.filter(r => r.fromId !== t.id);
    makeFriends(u, t);
    notify(t.id, { type: 'friendaccept', from: miniUser(u) });
    return res.json({ ok: true, friends: true });
  }
  if (!t.friendReqs.some(r => r.fromId === u.id)) {
    t.friendReqs.push({ fromId: u.id, ts: now() });
    notify(t.id, { type: 'friendreq', from: miniUser(u) });
  }
  D.save(); pushMe(u); pushMe(t);
  res.json({ ok: true, sent: true });
});

function makeFriends(a, b) {
  if (!areFriends(a, b.id)) a.friends.push({ userId: b.id, since: now() });
  if (!areFriends(b, a.id)) b.friends.push({ userId: a.id, since: now() });
  progress(a, 'add_friends', 1);
  progress(b, 'add_friends', 1);
  D.save(); pushMe(a); pushMe(b);
}

api.post('/friends/respond', auth, (req, res) => {
  const u = req.user, from = getUser(req.body.fromId);
  const reqItem = u.friendReqs.find(r => r.fromId === req.body.fromId);
  if (!reqItem || !from) return res.status(400).json({ error: 'BAD' });
  u.friendReqs = u.friendReqs.filter(r => r.fromId !== from.id);
  if (req.body.accept) {
    makeFriends(u, from);
    notify(from.id, { type: 'friendaccept', from: miniUser(u) });
  }
  D.save(); pushMe(u);
  res.json({ ok: true, accepted: !!req.body.accept, user: pub(u) });
});

api.post('/friends/remove', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.userId);
  if (!t) return res.status(404).json({ error: 'NOT_FOUND' });
  u.friendRemovals = (u.friendRemovals || 0) + 1;
  u.friends = u.friends.filter(f => f.userId !== t.id);
  t.friends = t.friends.filter(f => f.userId !== u.id);
  u.bestFriends = u.bestFriends.filter(b => b.userId !== t.id);
  t.bestFriends = t.bestFriends.filter(b => b.userId !== u.id);
  D.save(); pushMe(u); pushMe(t);
  res.json({ ok: true });
});

api.post('/block', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.userId);
  if (!t || t.id === u.id) return res.status(400).json({ error: 'BAD' });
  t.blockedCount = (t.blockedCount || 0) + 1;
  if (!u.blocked.includes(t.id)) u.blocked.push(t.id);
  u.friends = u.friends.filter(f => f.userId !== t.id);
  t.friends = t.friends.filter(f => f.userId !== u.id);
  D.save(); pushMe(u);
  res.json({ ok: true });
});
api.post('/unblock', auth, (req, res) => {
  const u = req.user;
  u.blocked = u.blocked.filter(id => id !== req.body.userId);
  D.save(); pushMe(u);
  res.json({ ok: true });
});
api.post('/report', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.userId);
  if (!t) return res.status(404).json({ error: 'NOT_FOUND' });
  if (t.id === u.id) return res.status(400).json({ error: 'BAD' });
  const ip = clientIp(req);
  // Aynı kişi veya aynı cihaz (IP) aynı kullanıcıyı birden fazla kez şikayet edemez.
  const dup = (D.db.reports || []).some(r => r && r.target === t.id && (r.by === u.id || (ip && r.ip === ip)));
  if (dup) return res.status(400).json({ error: 'ALREADY_REPORTED' });
  t.reportedCount = (t.reportedCount || 0) + 1;
  D.db.reports.push({ id: crypto.randomBytes(5).toString('hex'), by: u.id, byName: u.username, ip, target: t.id, targetName: t.username, reason: cleanText(req.body.reason, 300), context: cleanText(req.body.context, 100), ts: now() });
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  // 15 farklı kişiden (1 hafta içinde) şikayet alan hesap banlanır.
  const distinct = new Set((D.db.reports || []).filter(r => r && r.target === t.id && (now() - (r.ts || 0)) <= WEEK).map(r => r.by)).size;
  let banned = false;
  if (distinct >= 15 && !t.banned) banned = banUser(t, 'reports');
  D.save();
  res.json({ ok: true, banned });
});

api.post('/bestfriend', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.userId);
  if (!t || !areFriends(u, t.id)) return res.status(400).json({ error: 'NOT_FRIENDS' });
  if (req.body.add) {
    if (!u.bestFriends.some(b => b.userId === t.id)) u.bestFriends.push({ userId: t.id, since: now() });
  } else { u.bestFriends = u.bestFriends.filter(b => b.userId !== t.id); u.bestFriendRemovals = (u.bestFriendRemovals || 0) + 1; }
  D.save(); pushMe(u);
  res.json({ ok: true, user: pub(u) });
});

/* ----- Rozet oylaması ----- */
api.get('/badges/vote/status', auth, (req, res) => {
  ensureBadgeVotePeriod('drama'); ensureBadgeVotePeriod('it');
  const u = req.user, nowTs = now();
  const out = {};
  for (const type of ['drama', 'it']) {
    const p = D.db.badgeVotes[type];
    out[type] = { opensAt: p.periodStart, closesAt: p.periodEnd, open: nowTs >= p.periodStart && nowTs < p.periodEnd, voted: !!(p.votes && p.votes[u.id]), targetId: p.votes ? p.votes[u.id] : null };
  }
  res.json({ status: out, eligibleIt: eligibleForIt(u) });
});
api.post('/badges/vote', auth, (req, res) => {
  const u = req.user;
  const type = req.body.type === 'it' ? 'it' : (req.body.type === 'drama' ? 'drama' : null);
  const targetId = req.body.targetId;
  if (!type) return res.status(400).json({ error: 'BAD' });
  const t = getUser(targetId);
  if (!t || t.id === u.id) return res.status(400).json({ error: 'BAD' });
  if (blockedEither(u, t)) return res.status(400).json({ error: 'BLOCKED' });
  if (type === 'it' && !eligibleForIt(t)) return res.status(400).json({ error: 'NOT_ELIGIBLE' });
  const p = ensureBadgeVotePeriod(type);
  if (now() < p.periodStart) return res.status(400).json({ error: 'VOTING_CLOSED' });
  if (!p.votes) p.votes = {};
  if (p.votes[u.id]) return res.status(400).json({ error: 'ALREADY_VOTED' });
  p.votes[u.id] = t.id;
  D.save();
  res.json({ ok: true });
});

/* ----- Evlilik ----- */
api.post('/marry', auth, (req, res) => {
  const u = req.user, t = getUser(req.body.userId), ringId = req.body.ringId;
  if (!t || t.id === u.id) return res.status(400).json({ error: 'BAD' });
  if (blockedEither(u, t)) return res.status(400).json({ error: 'BLOCKED' });
  if (D.catOf(ringId) !== 'ring') return res.status(400).json({ error: 'BAD_RING' });
  const ri = u.inventory.rings.indexOf(ringId);
  if (ri < 0) return res.status(400).json({ error: 'NO_RING' });
  if (u.marriages.some(m => m.partnerId === t.id)) return res.status(400).json({ error: 'ALREADY_MARRIED' });
  if (u.marriages.length >= slotsOf(u)) return res.status(400).json({ error: 'SLOTS_FULL' });
  if (t.marriages.length >= slotsOf(t)) return res.status(400).json({ error: 'TARGET_SLOTS_FULL' });
  u.inventory.rings.splice(ri, 1);
  const id = crypto.randomBytes(6).toString('hex');
  proposals.set(id, { id, from: u.id, to: t.id, ringId, ts: now() });
  notify(t.id, { type: 'proposal', proposalId: id, ringId, from: pub(u) });
  D.save(); pushMe(u);
  res.json({ ok: true, proposalId: id });
});

api.post('/marriage/respond', auth, (req, res) => {
  const u = req.user, p = proposals.get(req.body.proposalId);
  if (!p || p.to !== u.id) return res.status(400).json({ error: 'BAD' });
  proposals.delete(p.id);
  const from = getUser(p.from);
  if (!from) return res.status(400).json({ error: 'BAD' });
  if (!req.body.accept) {
    from.inventory.rings.push(p.ringId); D.save(); pushMe(from);
    notify(from.id, { type: 'married_no', by: miniUser(u) });
    return res.json({ ok: true, accepted: false, user: pub(u) });
  }
  const space = from.marriages.length < slotsOf(from) && u.marriages.length < slotsOf(u);
  if (!space || blockedEither(from, u)) {
    from.inventory.rings.push(p.ringId); D.save(); pushMe(from);
    return res.status(400).json({ error: 'SLOTS_FULL' });
  }
  const t = now();
  from.marriages.push({ partnerId: u.id, ringId: p.ringId, since: t, by: from.id });
  u.marriages.push({ partnerId: from.id, ringId: p.ringId, since: t, by: from.id });
  from.marriageCount = (from.marriageCount || 0) + 1;
  u.marriageCount = (u.marriageCount || 0) + 1;
  progress(from, 'marry', 1); progress(u, 'marry', 1);
  addXp(from, 40); addXp(u, 40);
  D.save(); pushMe(from); pushMe(u);
  notify(from.id, { type: 'married_yes', by: miniUser(u), ringId: p.ringId });
  broadcastRoomOfUser(from.id); broadcastRoomOfUser(u.id);
  res.json({ ok: true, accepted: true, user: pub(u) });
});

api.post('/divorce', auth, (req, res) => {
  const u = req.user, p = getUser(req.body.partnerId);
  if (!p) return res.status(404).json({ error: 'NOT_FOUND' });
  const m = u.marriages.find(m => m.partnerId === p.id);
  if (!m) return res.status(400).json({ error: 'NOT_MARRIED' });
  const t = now(), days = D.dayCount(m.since, t);
  u.marriages = u.marriages.filter(x => x.partnerId !== p.id);
  p.marriages = p.marriages.filter(x => x.partnerId !== u.id);
  u.divorceCount = (u.divorceCount || 0) + 1;
  p.divorceCount = (p.divorceCount || 0) + 1;
  u.exMarriages.unshift({ partnerId: p.id, ringId: m.ringId, days, endedAt: t });
  p.exMarriages.unshift({ partnerId: u.id, ringId: m.ringId, days, endedAt: t });
  const prop = getUser(m.by);
  if (prop) prop.inventory.rings.push(m.ringId);
  D.save(); pushMe(u); pushMe(p);
  notify(p.id, { type: 'divorced', by: miniUser(u) });
  broadcastRoomOfUser(u.id); broadcastRoomOfUser(p.id);
  res.json({ ok: true, user: pub(u) });
});

api.post('/marriage/slots', auth, (req, res) => res.status(400).json({ error: 'USE_SHOP' }));

/* ----- Mesajlar ----- */
function dmId(a, b) {
  return 'dm_' + crypto.createHash('sha1').update([a, b].sort().join('|')).digest('hex').slice(0, 16);
}
function dmConv(a, b) {
  const id = dmId(a, b);
  let c = D.db.conversations[id];
  if (!c) {
    c = { id, type: 'dm', members: [a, b], name: '', avatar: '', messages: [], createdAt: now(), updatedAt: now() };
    D.db.conversations[id] = c;
  }
  return c;
}
function convView(c, u) {
  const msgs = Array.isArray(c.messages) ? c.messages : (c.messages = []);
  const last = msgs[msgs.length - 1];
  return {
    id: c.id, type: c.type, name: c.name, avatar: c.avatar, members: c.members,
    last: last ? { from: last.from, text: String(last.text || '').slice(0, 80), ts: last.ts } : null,
    unread: msgs.filter(m => m.from !== u.id && !(m.readBy || []).includes(u.id)).length,
    updatedAt: c.updatedAt
  };
}
function convOther(c, u) {
  return getUser(c.members.find(id => id !== u.id));
}
function canUseConv(c, u) {
  if (!c || !c.members.includes(u.id)) return false;
  // Engelleyen kişi sohbeti kullanabilir; engellenen kişi mesaj atamaz.
  if (c.type === 'dm') {
    const other = convOther(c, u);
    if (other && isBlocked(other, u.id)) return false;
  }
  return true;
}

api.get('/conversations', auth, (req, res) => {
  const u = req.user;
  const list = Object.values(D.db.conversations).filter(c => canUseConv(c, u)).map(c => convView(c, u));
  list.sort((a, b) => b.updatedAt - a.updatedAt);
  res.json({ conversations: list });
});

api.post('/conversations', auth, (req, res) => {
  const u = req.user, b = req.body;
  if (b.type === 'dm') {
    const t = getUser(b.userId);
    if (!t || t.id === u.id) return res.status(400).json({ error: 'BAD' });
    // Hedef beni engellediyse mesaj başlatamam; ben hedefi engellediysem başlatabilirim.
    if (isBlocked(t, u.id)) return res.status(400).json({ error: 'BLOCKED' });
    const c = dmConv(u.id, t.id);
    D.save();
    return res.json({ conversation: convView(c, u) });
  }
  if (b.type === 'group') {
    const name = cleanText(b.name, 40);
    if (!name) return res.status(400).json({ error: 'BAD_NAME' });
    const ids = Array.from(new Set([u.id, ...(Array.isArray(b.memberIds) ? b.memberIds : [])])).filter(id => getUser(id) && !blockedEither(u, getUser(id)));
    if (ids.length < 2) return res.status(400).json({ error: 'NEED_MEMBERS' });
    if (ids.length > 30) return res.status(400).json({ error: 'TOO_MANY' });
    const id = 'grp_' + crypto.randomBytes(5).toString('hex');
    const c = { id, type: 'group', members: ids, name, avatar: cleanMedia(b.avatar), createdBy: u.id, messages: [], createdAt: now(), updatedAt: now() };
    D.db.conversations[id] = c;
    D.save();
    for (const id of ids) if (id !== u.id) notify(id, { type: 'added_group', convId: c.id, name });
    return res.json({ conversation: convView(c, u) });
  }
  res.status(400).json({ error: 'BAD' });
});

api.get('/conversations/:id', auth, (req, res) => {
  const u = req.user, c = D.db.conversations[req.params.id];
  if (!canUseConv(c, u)) return res.status(404).json({ error: 'NOT_FOUND' });
  const msgs = Array.isArray(c.messages) ? c.messages : (c.messages = []);
  let changed = false;
  for (const m of msgs) { if (!Array.isArray(m.readBy)) m.readBy = [m.from]; if (!m.readBy.includes(u.id)) { m.readBy.push(u.id); changed = true; } }
  if (changed) { D.save(); if (u.settings && u.settings.readReceipts !== false) emitToMembers(c, u.id, 'convread', { convId: c.id, by: u.id }); }
  const members = c.members.map(id => getUser(id)).filter(Boolean).map(miniUser);
  const full = c.members.map(id => { const x = getUser(id); return { id, readReceipts: x && x.settings ? !!x.settings.readReceipts : true }; });
  res.json({ conversation: { ...convView(c, u), messages: msgs.slice(-300), memberInfo: members, memberFlags: full } });
});

function emitToMembers(c, exceptId, event, data) {
  for (const id of c.members) if (id !== exceptId) emitUser(id, event, data);
}

api.post('/conversations/:id/message', auth, (req, res) => {
  const u = req.user, c = D.db.conversations[req.params.id];
  if (c && c.type === 'dm' && c.members && c.members.includes(u.id)) {
    const other = convOther(c, u);
    if (other && isBlocked(other, u.id)) return res.status(403).json({ error: 'BLOCKED' });
  }
  if (!canUseConv(c, u)) return res.status(404).json({ error: 'NOT_FOUND' });
  if (!Array.isArray(c.messages)) c.messages = [];
  const text = cleanText(req.body.text, 2000);
  if (!text) return res.status(400).json({ error: 'EMPTY' });
  if (/ship/i.test(text)) { u.shipCount = (u.shipCount || 0) + 1; D.save(); pushMe(u); }
  const msg = { id: crypto.randomBytes(5).toString('hex'), from: u.id, text, ts: now(), readBy: [u.id] };
  c.messages.push(msg);
  if (c.messages.length > 500) c.messages.shift();
  c.updatedAt = now();
  progress(u, 'messages', 1);
  D.save();
  emitToMembers(c, u.id, 'notify', { type: 'msg', convId: c.id, group: c.type === 'group', name: c.type === 'group' ? c.name : u.name, from: miniUser(u), text: text.slice(0, 90) });
  emitToMembers(c, u.id, 'convevent', { convId: c.id, msg });
  res.json({ ok: true, message: msg, user: pub(u) });
});

api.patch('/conversations/:id', auth, (req, res) => {
  const u = req.user, c = D.db.conversations[req.params.id];
  if (!c || c.type !== 'group' || !c.members.includes(u.id)) return res.status(404).json({ error: 'NOT_FOUND' });
  if (req.body.name !== undefined) { const n = cleanText(req.body.name, 40); if (n) c.name = n; }
  if (req.body.avatar !== undefined) c.avatar = cleanMedia(req.body.avatar);
  D.save();
  emitToMembers(c, null, 'convevent', { convId: c.id, updated: true });
  res.json({ ok: true, conversation: convView(c, u) });
});

api.post('/conversations/:id/leave', auth, (req, res) => {
  const u = req.user, c = D.db.conversations[req.params.id];
  if (!c || c.type !== 'group' || !c.members.includes(u.id)) return res.status(404).json({ error: 'NOT_FOUND' });
  c.members = c.members.filter(id => id !== u.id);
  if (!c.members.length) delete D.db.conversations[c.id];
  D.save();
  res.json({ ok: true });
});

/* ----- Kulüpler ----- */
function clubRole(c, userId) {
  if (c.owners.includes(userId)) return 'owner';
  if (c.admins.includes(userId)) return 'admin';
  if (c.members.some(m => m.userId === userId)) return 'member';
  return '';
}
function clubBrief(c, userId) {
  return {
    id: c.id, name: c.name, bio: c.bio || '', avatar: c.avatar || '', createdAt: c.createdAt,
    memberCount: c.members.length, max: D.CLUB_MAX, role: userId ? clubRole(c, userId) : '', owners: c.owners
  };
}
function cleanClubBody(b) {
  const out = {};
  if (b.name !== undefined) out.name = cleanText(b.name, 30);
  if (b.bio !== undefined) out.bio = cleanText(b.bio, 300);
  if (b.avatar !== undefined) out.avatar = cleanMedia(b.avatar);
  return out;
}
function addUserClubRef(u, clubId) { if (u && Array.isArray(u.clubs) && !u.clubs.includes(clubId)) u.clubs.push(clubId); }
function removeUserClubRef(u, clubId) { if (u && Array.isArray(u.clubs)) u.clubs = u.clubs.filter(id => id !== clubId); }

api.get('/clubs', auth, (req, res) => {
  const u = req.user;
  const list = Object.values(D.db.clubs).map(c => clubBrief(c, u.id));
  list.sort((a, b) => b.memberCount - a.memberCount || a.createdAt - b.createdAt);
  res.json({ clubs: list, mine: list.filter(c => c.role).map(c => c.id) });
});

api.get('/clubs/:id', auth, (req, res) => {
  const u = req.user, c = D.db.clubs[req.params.id];
  if (!c) return res.status(404).json({ error: 'NO_CLUB' });
  const rank = { owner: 0, admin: 1, member: 2 };
  const members = c.members.map(m => {
    const mu = getUser(m.userId);
    if (!mu) return null;
    return { ...miniUser(mu), joinedAt: m.joinedAt, role: clubRole(c, m.userId) };
  }).filter(Boolean);
  members.sort((a, b) => rank[a.role] - rank[b.role] || a.joinedAt - b.joinedAt);
  res.json({ club: clubBrief(c, u.id), members });
});

api.post('/clubs', auth, (req, res) => {
  const u = req.user, b = cleanClubBody(req.body || {});
  const name = b.name || '';
  if (name.length < 2) return res.status(400).json({ error: 'BAD_NAME' });
  const owned = Object.values(D.db.clubs).filter(c => c.owners.includes(u.id)).length;
  if (owned >= 10) return res.status(400).json({ error: 'CLUB_LIMIT' });
  const id = 'club_' + crypto.randomBytes(5).toString('hex');
  const c = { id, name, bio: b.bio || '', avatar: b.avatar || '', owners: [u.id], admins: [], members: [{ userId: u.id, joinedAt: now() }], createdAt: now() };
  D.db.clubs[id] = c;
  addUserClubRef(u, id);
  D.save(); pushMe(u);
  res.json({ ok: true, club: clubBrief(c, u.id) });
});

api.patch('/clubs/:id', auth, (req, res) => {
  const u = req.user, c = D.db.clubs[req.params.id];
  if (!c) return res.status(404).json({ error: 'NO_CLUB' });
  const role = clubRole(c, u.id);
  if (role !== 'owner' && role !== 'admin') return res.status(400).json({ error: 'NOT_ALLOWED' });
  const b = cleanClubBody(req.body || {});
  if (b.name !== undefined) { if (b.name.length < 2) return res.status(400).json({ error: 'BAD_NAME' }); c.name = b.name; }
  if (b.bio !== undefined) c.bio = b.bio;
  if (b.avatar !== undefined) c.avatar = b.avatar;
  D.save();
  res.json({ ok: true, club: clubBrief(c, u.id) });
});

api.post('/clubs/:id/join', auth, (req, res) => {
  const u = req.user, c = D.db.clubs[req.params.id];
  if (!c) return res.status(404).json({ error: 'NO_CLUB' });
  if (clubRole(c, u.id)) return res.status(400).json({ error: 'ALREADY_MEMBER' });
  if (c.members.length >= D.CLUB_MAX) return res.status(400).json({ error: 'CLUB_FULL' });
  c.members.push({ userId: u.id, joinedAt: now() });
  addUserClubRef(u, c.id);
  D.save(); pushMe(u);
  res.json({ ok: true, club: clubBrief(c, u.id) });
});

api.post('/clubs/:id/leave', auth, (req, res) => {
  const u = req.user, c = D.db.clubs[req.params.id];
  if (!c) return res.status(404).json({ error: 'NO_CLUB' });
  const role = clubRole(c, u.id);
  if (!role) return res.status(400).json({ error: 'NOT_MEMBER' });
  if (role === 'owner') return res.status(400).json({ error: 'CLUB_OWNER' });
  c.members = c.members.filter(m => m.userId !== u.id);
  c.admins = c.admins.filter(id => id !== u.id);
  removeUserClubRef(u, c.id);
  D.save(); pushMe(u);
  res.json({ ok: true });
});

api.post('/clubs/:id/kick', auth, (req, res) => {
  const u = req.user, c = D.db.clubs[req.params.id];
  if (!c) return res.status(404).json({ error: 'NO_CLUB' });
  const role = clubRole(c, u.id);
  if (role !== 'owner' && role !== 'admin') return res.status(400).json({ error: 'NOT_ALLOWED' });
  const t = getUser(req.body.userId);
  if (!t || !c.members.some(m => m.userId === t.id)) return res.status(400).json({ error: 'NOT_MEMBER' });
  if (t.id === u.id) return res.status(400).json({ error: 'BAD' });
  const tr = clubRole(c, t.id);
  if (tr === 'owner' || (tr === 'admin' && role !== 'owner')) return res.status(400).json({ error: 'NOT_ALLOWED' });
  c.members = c.members.filter(m => m.userId !== t.id);
  c.admins = c.admins.filter(id => id !== t.id);
  removeUserClubRef(t, c.id);
  D.save(); pushMe(t); pushMe(u);
  res.json({ ok: true });
});

api.post('/clubs/:id/admin', auth, (req, res) => {
  const u = req.user, c = D.db.clubs[req.params.id];
  if (!c) return res.status(404).json({ error: 'NO_CLUB' });
  if (clubRole(c, u.id) !== 'owner') return res.status(400).json({ error: 'NOT_ALLOWED' });
  const t = getUser(req.body.userId);
  if (!t || !c.members.some(m => m.userId === t.id)) return res.status(400).json({ error: 'NOT_MEMBER' });
  if (clubRole(c, t.id) === 'owner') return res.status(400).json({ error: 'BAD' });
  const make = req.body.admin !== false;
  if (make) { if (!c.admins.includes(t.id)) c.admins.push(t.id); }
  else c.admins = c.admins.filter(id => id !== t.id);
  D.save();
  notify(t.id, { type: 'club_admin', club: c.name, admin: make, by: miniUser(u) });
  res.json({ ok: true, admins: c.admins });
});

api.delete('/clubs/:id', auth, (req, res) => {
  const u = req.user, c = D.db.clubs[req.params.id];
  if (!c) return res.status(404).json({ error: 'NO_CLUB' });
  if (clubRole(c, u.id) !== 'owner') return res.status(400).json({ error: 'NOT_ALLOWED' });
  for (const m of c.members) { const mu = getUser(m.userId); if (mu) removeUserClubRef(mu, c.id); }
  delete D.db.clubs[c.id];
  D.save(); pushMe(u);
  res.json({ ok: true });
});

/* ----- Liderlik, ayarlar, öneri ----- */
function baseUser(u) {
  return { id: u.id, name: u.name, username: u.username, avatar: u.avatar, frame: u.equipped.frame, gender: u.gender, level: u.level };
}
function leaderboardData() {
  touchWeek();
  const users = Object.values(D.db.users);
  const base = baseUser;
  const fame = users.filter(u => u.weeklyFame > 0).sort((a, b) => b.weeklyFame - a.weeklyFame).slice(0, 100).map(u => ({ ...base(u), value: u.weeklyFame }));
  const likes = users.filter(u => u.weeklyLikes > 0).sort((a, b) => b.weeklyLikes - a.weeklyLikes).slice(0, 100).map(u => ({ ...base(u), value: u.weeklyLikes }));

  const marriages = [], seenM = new Set();
  for (const u of users) for (const m of u.marriages) {
    const p = getUser(m.partnerId); if (!p) continue;
    const key = [u.id, p.id].sort().join('|');
    if (seenM.has(key)) continue; seenM.add(key);
    marriages.push({ a: base(u), b: base(p), value: D.dayCount(m.since), ringId: m.ringId });
  }
  marriages.sort((x, y) => y.value - x.value);

  const bf = [];
  for (const u of users) for (const f of u.friends) {
    if (f.userId < u.id) continue;
    const p = getUser(f.userId); if (!p) continue;
    const a = u.bestFriends.find(x => x.userId === p.id);
    const b = p.bestFriends.find(x => x.userId === u.id);
    let days = 0, isBest = false;
    if (a) { days = Math.max(days, D.dayCount(a.since)); isBest = true; }
    if (b) { days = Math.max(days, D.dayCount(b.since)); isBest = true; }
    const fd = D.dayCount(f.since);
    if (fd >= 100) { days = Math.max(days, fd); isBest = true; }
    if (isBest) bf.push({ a: base(u), b: base(p), value: days });
  }
  bf.sort((x, y) => y.value - x.value);

  const sheriff = users.filter(u => (u.sheriffWins || 0) > 0).sort((a, b) => (b.sheriffWins || 0) - (a.sheriffWins || 0)).slice(0, 100).map(u => ({ ...base(u), value: u.sheriffWins || 0 }));
  const killer = users.filter(u => (u.killerWins || 0) > 0).sort((a, b) => (b.killerWins || 0) - (a.killerWins || 0)).slice(0, 100).map(u => ({ ...base(u), value: u.killerWins || 0 }));
  const hero = users.filter(u => (u.heroWins || 0) > 0).sort((a, b) => (b.heroWins || 0) - (a.heroWins || 0)).slice(0, 100).map(u => ({ ...base(u), value: u.heroWins || 0 }));
  const innocent = users.filter(u => (u.innocentWins || 0) > 0).sort((a, b) => (b.innocentWins || 0) - (a.innocentWins || 0)).slice(0, 100).map(u => ({ ...base(u), value: u.innocentWins || 0 }));
  const level = users.slice().sort((a, b) => (b.level || 0) - (a.level || 0) || (b.xp || 0) - (a.xp || 0)).slice(0, 100).map(u => ({ ...base(u), value: u.level || 1, xp: u.xp || 0 }));

  const clubs = Object.values(D.db.clubs || {}).map(c => {
    const totalWins = (c.members || []).reduce((s, m) => s + (getUser(m.userId) ? (getUser(m.userId).gameWins || 0) : 0), 0);
    return { id: c.id, name: c.name, avatar: c.avatar || '', memberCount: (c.members || []).length, max: D.CLUB_MAX, totalWins };
  }).sort((a, b) => b.totalWins - a.totalWins).slice(0, 100);

  return { fame, likes, marriages: marriages.slice(0, 100), bestFriends: bf.slice(0, 100), sheriff, killer, hero, innocent, level, clubs, weekKey: D.db.weekKey };
}
function badgeVotePayload(u) {
  ensureBadgeVotePeriod('drama'); ensureBadgeVotePeriod('it');
  const nowTs = now();
  const out = {};
  for (const type of ['drama', 'it']) {
    const p = D.db.badgeVotes[type];
    const open = nowTs >= p.periodStart && nowTs < p.periodEnd;
    const votedFor = (p.votes && p.votes[u.id]) || null;
    let candidates = [];
    if (open && !votedFor) {
      candidates = Object.values(D.db.users)
        .filter(x => x.id !== u.id && !blockedEither(u, x) && (type !== 'it' || eligibleForIt(x)))
        .sort((a, b) => (b.fame || 0) - (a.fame || 0))
        .slice(0, 100)
        .map(x => ({ ...baseUser(x), gender: x.gender, online: onlineSet.has(x.id) }));
    }
    const vf = votedFor ? getUser(votedFor) : null;
    out[type] = { open, opensAt: p.periodStart, closesAt: p.periodEnd, votedFor, votedForName: vf ? vf.name : '', candidates };
  }
  return out;
}
api.get('/leaderboard', auth, (req, res) => res.json(leaderboardData()));

/* ----- Gazete: liderlik tablolarında ilk 10'daki kişilerin hafta içindeki en çok beğenilen gönderileri ----- */
api.get('/newspaper', auth, (req, res) => {
  const d = leaderboardData();
  const topIds = new Set();
  for (const k of ['fame', 'likes', 'sheriff', 'killer', 'hero', 'innocent', 'level']) {
    for (const x of (d[k] || []).slice(0, 10)) topIds.add(x.id);
  }
  for (const k of ['marriages', 'bestFriends']) {
    for (const x of (d[k] || []).slice(0, 10)) { topIds.add(x.a.id); topIds.add(x.b.id); }
  }
  const start = D.weekStartTs(), end = start + 7 * DAY;
  const posts = [];
  for (const id of topIds) {
    const u = getUser(id);
    if (!u) continue;
    for (const p of (u.posts || [])) {
      if (!p || !(p.ts >= start && p.ts < end)) continue;
      if (!(p.likes || []).length) continue;
      posts.push({
        id: p.id, author: baseUser(u), media: p.media, caption: p.caption || '', ts: p.ts,
        likes: (p.likes || []).length, comments: (p.comments || []).length
      });
    }
  }
  posts.sort((a, b) => b.likes - a.likes || b.ts - a.ts);
  const topUsers = Array.from(topIds).map(id => getUser(id)).filter(Boolean).map(baseUser);
  // Doğum günü bugün olanlar ve önümüzdeki 7 gün içinde olanlar
  const birthdays = [];
  for (const u of Object.values(D.db.users)) {
    if (!u.birthday) continue;
    const days = D.birthdayDaysUntil(u.birthday, Date.now());
    if (days == null || days > 7) continue;
    birthdays.push({ ...baseUser(u), birthday: u.birthday, daysUntil: days });
  }
  birthdays.sort((a, b) => a.daysUntil - b.daysUntil || String(a.name).localeCompare(String(b.name)));
  // Kapanan son rozet oylaması dönemlerinin kazananları (Drama Queen/King, IT Girl/Boy)
  const latestWinners = {};
  for (const w of (Array.isArray(D.db.badgeWinners) ? D.db.badgeWinners : [])) {
    if (!w || !w.type) continue;
    if (!latestWinners[w.type] || (w.periodEnd || 0) > (latestWinners[w.type].periodEnd || 0)) latestWinners[w.type] = w;
  }
  const badgeWinners = Object.values(latestWinners).sort((a, b) => (b.periodEnd || 0) - (a.periodEnd || 0));
  res.json({ weekKey: d.weekKey, weekStart: start, weekEnd: end, week: D.db.weekKey, posts: posts.slice(0, 12), topUsers, birthdays, badgeWinners, voting: badgeVotePayload(req.user) });
});

api.patch('/settings', auth, (req, res) => {
  const u = req.user, b = req.body;
  if (b.lang === 'tr' || b.lang === 'en') u.settings.lang = b.lang;
  if (b.readReceipts !== undefined) u.settings.readReceipts = !!b.readReceipts;
  if (b.showOnline !== undefined) u.settings.showOnline = !!b.showOnline;
  if (b.birthday !== undefined) {
    const bd = D.cleanBirthday(b.birthday);
    if (!bd) return res.status(400).json({ error: 'BAD_BIRTHDAY' });
    u.birthday = bd;
  }
  D.save(); pushMe(u);
  res.json({ ok: true, user: pub(u) });
});

api.post('/suggestion', auth, (req, res) => {
  const u = req.user;
  const text = cleanText(req.body.text, 1000);
  if (!text) return res.status(400).json({ error: 'EMPTY' });
  D.db.suggestions.push({ id: crypto.randomBytes(5).toString('hex'), by: u.id, byName: u.username, text, ts: now() });
  D.save();
  res.json({ ok: true });
});

api.post('/users/batch', auth, (req, res) => {
  const ids = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 200) : [];
  const users = {};
  for (const id of ids) {
    const u = getUser(id);
    if (!u) continue;
    users[id] = { ...miniUser(u), online: onlineSet.has(u.id), lastSeen: u.lastSeen, showOnline: !!(u.settings && u.settings.showOnline), equipped: u.equipped };
  }
  res.json({ users });
});

/* ----- Anonim itiraflar ----- */
api.get('/confessions', auth, (req, res) => {
  const uid = req.user.id;
  const list = (D.db.confessions || []).slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 100).map(c => confessionView(c, uid));
  res.json({ confessions: list });
});
api.post('/confessions/:id/like', auth, (req, res) => {
  const u = req.user;
  const c = (D.db.confessions || []).find(x => x && x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'NOT_FOUND' });
  if (!Array.isArray(c.likes)) c.likes = [];
  const i = c.likes.indexOf(u.id);
  if (i >= 0) c.likes.splice(i, 1); else c.likes.push(u.id);
  D.save();
  res.json({ ok: true, liked: i < 0, likes: c.likes.length, confession: confessionView(c, u.id) });
});
api.post('/confessions/:id/reply', auth, (req, res) => {
  const u = req.user;
  const all = D.db.confessions || [];
  const c = all.find(x => x && x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'NOT_FOUND' });
  const text = cleanText(req.body.text, 200).replace(/\s+/g, ' ');
  if (text.length < 2) return res.status(400).json({ error: 'CONF_SHORT' });
  if (/https?:\/\/|www\.|t\.me\//i.test(text)) return res.status(400).json({ error: 'CONF_LINK' });
  if (/(.)\1{9,}/.test(text)) return res.status(400).json({ error: 'CONF_SPAM' });
  if (!Array.isArray(c.replies)) c.replies = [];
  const nowTs = now();
  let lastReply = 0, hourCount = 0;
  for (const x of all) for (const r of ((x && x.replies) || [])) {
    if (!r || r.by !== u.id) continue;
    lastReply = Math.max(lastReply, r.ts || 0);
    if (nowTs - (r.ts || 0) < 3600 * 1000) hourCount++;
  }
  if (lastReply && nowTs - lastReply < 10 * 1000) return res.status(400).json({ error: 'CONF_RATE' });
  if (hourCount >= 30) return res.status(400).json({ error: 'CONF_LIMIT' });
  const norm = text.toLocaleLowerCase('tr');
  if (c.replies.some(r => r && r.by === u.id && nowTs - (r.ts || 0) < 24 * 3600 * 1000 && String(r.text).toLocaleLowerCase('tr') === norm)) return res.status(400).json({ error: 'CONF_DUP' });
  c.replies.push({ id: crypto.randomBytes(5).toString('hex'), by: u.id, text, ts: nowTs });
  if (c.replies.length > 100) c.replies.splice(0, c.replies.length - 100);
  D.save();
  res.json({ ok: true, confession: confessionView(c, u.id) });
});
api.post('/confessions', auth, (req, res) => {
  const u = req.user;
  const ip = clientIp(req);
  const text = cleanText(req.body.text, 280).replace(/\s+/g, ' ');
  if (text.length < 5) return res.status(400).json({ error: 'CONF_SHORT' });
  if (/https?:\/\/|www\.|t\.me\//i.test(text)) return res.status(400).json({ error: 'CONF_LINK' });
  if (/(.)\1{9,}/.test(text)) return res.status(400).json({ error: 'CONF_SPAM' });
  const all = D.db.confessions;
  const nowTs = now();
  const mine = all.filter(c => c && c.by === u.id);
  const last = mine.reduce((m, c) => Math.max(m, c.ts || 0), 0);
  if (nowTs - last < 60 * 1000) return res.status(400).json({ error: 'CONF_COOLDOWN' });
  if (mine.filter(c => nowTs - (c.ts || 0) < 3600 * 1000).length >= 5) return res.status(400).json({ error: 'CONF_LIMIT' });
  if (ip && all.filter(c => c && c.ip === ip && nowTs - (c.ts || 0) < 3600 * 1000).length >= 10) return res.status(400).json({ error: 'CONF_LIMIT' });
  const norm = text.toLocaleLowerCase('tr');
  if (all.some(c => c && nowTs - (c.ts || 0) < 24 * 3600 * 1000 && String(c.text).toLocaleLowerCase('tr') === norm)) return res.status(400).json({ error: 'CONF_DUP' });
  const c = { id: crypto.randomBytes(6).toString('hex'), text, ts: nowTs, by: u.id, ip, likes: [], replies: [] };
  all.push(c);
  if (all.length > 2000) all.splice(0, all.length - 2000);
  D.save();
  res.json({ ok: true, confession: { id: c.id, text: c.text, ts: c.ts } });
});

/* ----- Arkadaş notları (Instagram notları gibi) ----- */
api.get('/notes', auth, (req, res) => {
  const u = req.user;
  const uid = u.id;
  const list = (D.db.notes || []).slice()
    .filter(n => n && n.by && n.text)
    .filter(n => {
      if (n.by === uid) return true;
      const author = getUser(n.by);
      if (!author || blockedEither(u, author)) return false;
      return (author.friends || []).some(f => f.userId === uid) || (u.friends || []).some(f => f.userId === n.by);
    })
    .sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .slice(0, 100)
    .map(n => noteView(n, uid));
  res.json({ notes: list });
});
api.post('/notes', auth, (req, res) => {
  const u = req.user;
  const ip = clientIp(req);
  const text = cleanText(req.body.text, 120).replace(/\s+/g, ' ');
  if (text.length < 1) return res.status(400).json({ error: 'EMPTY' });
  const tag = (req.body.tag && typeof req.body.tag === 'string') ? req.body.tag.trim() : '';
  let tagId = '';
  if (tag) {
    const tu = getUser(tag) || findUserByUsername(tag);
    if (!tu) return res.status(400).json({ error: 'NOT_FOUND' });
    tagId = tu.id;
  }
  const all = D.db.notes;
  const nowTs = now();
  const mine = all.filter(n => n && n.by === u.id);
  const last = mine.reduce((m, n) => Math.max(m, n.ts || 0), 0);
  if (last && nowTs - last < 15 * 1000) return res.status(400).json({ error: 'NOTE_COOLDOWN' });
  if (mine.filter(n => nowTs - (n.ts || 0) < 3600 * 1000).length >= 10) return res.status(400).json({ error: 'NOTE_LIMIT' });
  if (ip && all.filter(n => n && n.ip === ip && nowTs - (n.ts || 0) < 3600 * 1000).length >= 20) return res.status(400).json({ error: 'NOTE_LIMIT' });
  const n = { id: crypto.randomBytes(6).toString('hex'), text, ts: nowTs, by: u.id, ip, likes: [], tag: tagId };
  all.push(n);
  if (all.length > 2000) all.splice(0, all.length - 2000);
  D.save();
  res.json({ ok: true, note: noteView(n, u.id) });
});
api.post('/notes/:id/like', auth, (req, res) => {
  const u = req.user;
  const n = (D.db.notes || []).find(x => x && x.id === req.params.id);
  if (!n) return res.status(404).json({ error: 'NOT_FOUND' });
  if (!Array.isArray(n.likes)) n.likes = [];
  const i = n.likes.indexOf(u.id);
  if (i >= 0) n.likes.splice(i, 1); else n.likes.push(u.id);
  D.save();
  res.json({ ok: true, liked: i < 0, likes: n.likes.length, note: noteView(n, u.id) });
});
api.delete('/notes/:id', auth, (req, res) => {
  const u = req.user;
  const all = D.db.notes || [];
  const idx = all.findIndex(x => x && x.id === req.params.id);
  if (idx < 0) return res.status(404).json({ error: 'NOT_FOUND' });
  if (all[idx].by !== u.id) return res.status(403).json({ error: 'BAD' });
  all.splice(idx, 1);
  D.save();
  res.json({ ok: true });
});

api.get('/catalog', auth, (req, res) => {
  res.json({ shop: D.SHOP, frames: D.FRAMES, gifts: D.GIFTS, hats: D.HATS, shoes: D.SHOES, skins: D.SKINS, colors: D.COLORS, tracks: D.MUSIC_TRACKS, quests: D.QUEST_POOL.concat(D.MILESTONE_QUESTS), badges: D.BADGES });
});

app.use('/api', api);

// API hatalarında HTML yerine her zaman JSON dön (istemci anlamlı mesaj gösterebilsin).
app.use('/api', (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'TOO_BIG' });
  if (err && (err.type === 'entity.parse.failed' || err.status === 400)) return res.status(400).json({ error: 'BAD' });
  console.error('API HATA', req.method, req.originalUrl, err && err.message);
  res.status(500).json({ error: 'BAD' });
});

/* ============================ ODALAR ============================ */
function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  } while (rooms.has(code));
  return code;
}
function createRoom(hostId) {
  const room = { code: makeCode(), hostId, players: [], locked: [], chat: [], music: null, lobby: {}, game: null, inputs: {}, startVotes: [], createdAt: now() };
  rooms.set(room.code, room);
  return room;
}
function freeSlot(room) {
  for (let s = 0; s < ROOM_MAX; s++) {
    if (room.locked.includes(s)) continue;
    if (!room.players.some(p => p.slot === s)) return s;
  }
  return -1;
}
function roomOfUser(userId) {
  for (const r of rooms.values()) if (r.players.some(p => p.userId === userId)) return r;
  return null;
}
function playerInfo(p) {
  const u = getUser(p.userId);
  if (!u) return null;
  return {
    id: u.id, slot: p.slot, name: u.name, username: u.username, avatar: u.avatar,
    frame: u.equipped.frame, gender: u.gender, level: u.level, xp: u.xp, equipped: u.equipped,
    marriages: u.marriages.map(m => ({ partnerId: m.partnerId, ringId: m.ringId, since: m.since }))
  };
}
function roomView(room, viewerId) {
  let chat = room.chat;
  if (viewerId) {
    const v = getUser(viewerId);
    if (v && Array.isArray(v.blocked) && v.blocked.length) chat = chat.filter(m => !v.blocked.includes(m.from));
  }
  return {
    code: room.code, hostId: room.hostId, max: ROOM_MAX, locked: room.locked,
    players: room.players.map(playerInfo).filter(Boolean),
    chat: chat.slice(-50), music: room.music, playing: !!room.game,
    startVotes: room.startVotes || [],
    game: room.game ? { state: room.game.state, timeLeft: Math.max(0, Math.round((room.game.endsAt - now()) / 1000)), meeting: !!room.game.meeting } : null
  };
}
function broadcastRoom(room) {
  if (!room) return;
  const socks = io.sockets.adapter.rooms.get('room:' + room.code);
  if (!socks) return;
  for (const sid of socks) {
    const s = io.sockets.sockets.get(sid);
    if (!s) continue;
    const uid = s.data && s.data.userId;
    s.emit('room', roomView(room, uid));
  }
}
function broadcastRoomOfUser(userId) { const r = roomOfUser(userId); if (r) broadcastRoom(r); }

function joinRoom(room, u, socket) {
  if (!room.players.some(p => p.userId === u.id)) {
    const slot = freeSlot(room);
    if (slot < 0) { if (socket) socket.emit('toast', { error: 'ROOM_FULL' }); return false; }
    if (room.game && room.game.state === 'playing') { if (socket) socket.emit('toast', { error: 'IN_GAME' }); return false; }
    room.players.push({ userId: u.id, slot });
  }
  room.lobby = room.lobby || {};
  if (!room.lobby[u.id]) {
    const me = room.players.find(p => p.userId === u.id);
    const sp = GARDEN.spawns[((me ? me.slot : 0) + GARDEN.spawns.length) % GARDEN.spawns.length];
    room.lobby[u.id] = { x: sp.x, y: sp.y };
  }
  const set = sockets.get(u.id);
  if (set) for (const s of set) s.join('room:' + room.code);
  if (socket) socket.join('room:' + room.code);
  broadcastRoom(room);
  broadcastLobby(room);
  broadcastPresence();
  return true;
}

function removeFromGame(room, userId) {
  if (!room.game) return;
  delete room.game.players[userId];
  delete room.inputs[userId];
  if (Array.isArray(room.game.bodies)) room.game.bodies = room.game.bodies.filter(b => b.targetId !== userId);
  if (room.game.meeting && room.game.meeting.votes) delete room.game.meeting.votes[userId];
  if (room.game.state === 'playing') checkWin(room);
}

function leaveRoom(userId, opts = {}) {
  const room = roomOfUser(userId);
  if (!room) return;
  room.players = room.players.filter(p => p.userId !== userId);
  if (room.startVotes) room.startVotes = room.startVotes.filter(id => id !== userId);
  delete room.inputs[userId];
  if (room.lobby) delete room.lobby[userId];
  const set = sockets.get(userId);
  if (set) for (const s of set) {
    s.leave('room:' + room.code);
    s.emit(opts.kicked ? 'kicked' : 'leftRoom', { code: room.code });
  }
  removeFromGame(room, userId);
  if (room.players.length === 0) {
    rooms.delete(room.code);
    broadcastPresence();
    return;
  }
  if (room.hostId === userId) {
    const next = room.players[Math.floor(Math.random() * room.players.length)];
    room.hostId = next.userId;
  }
  broadcastRoom(room);
  broadcastPresence();
}

/* ============================ BAHÇE (LOBİ) ============================ */
const GARDEN = MAPS.garden;
const GFL = { W: GARDEN.W, H: GARDEN.H, edge: GARDEN.edge, walls: GARDEN.walls, circles: GARDEN.circles };

function lobbyView(room) {
  const players = [];
  for (const p of room.players) {
    const lp = room.lobby && room.lobby[p.userId];
    if (lp) players.push({ id: p.userId, x: Math.round(lp.x * 10) / 10, y: Math.round(lp.y * 10) / 10 });
  }
  return { players };
}
function broadcastLobby(room) {
  if (room) io.to('room:' + room.code).emit('lobby', lobbyView(room));
}
function stepLobby(room) {
  const tnow = Date.now();
  let dt = room._lobbyAt ? (tnow - room._lobbyAt) / 1000 : 0.05;
  room._lobbyAt = tnow;
  if (!(dt > 0)) dt = 0.05;
  dt = Math.min(dt, 0.25);
  const R = 13, sp = 150 * dt;
  if (!room.lobby) return;
  for (const [id, p] of Object.entries(room.lobby)) {
    const inp = room.inputs[id];
    if (!inp) continue;
    const dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    if (!dx && !dy) continue;
    const len = Math.hypot(dx, dy);
    const nx = p.x + (dx / len) * sp, ny = p.y + (dy / len) * sp;
    if (!hitsWall(GFL, nx, p.y, R)) p.x = nx;
    if (!hitsWall(GFL, p.x, ny, R)) p.y = ny;
  }
}

/* ============================ OYUN ============================ */
function hitsWall(floor, x, y, r) {
  const mw = floor.W || MAPS.W, mh = floor.H || MAPS.H;
  const edge = (floor.edge || 16) + r;
  if (x < edge || x > mw - edge || y < edge || y > mh - edge) return true;
  const walls = floor.walls;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const cx = Math.max(w[0], Math.min(x, w[0] + w[2]));
    const cy = Math.max(w[1], Math.min(y, w[1] + w[3]));
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy < r * r) return true;
  }
  if (floor.circles) {
    for (let i = 0; i < floor.circles.length; i++) {
      const c = floor.circles[i];
      const dx = x - c.x, dy = y - c.y, rr2 = c.r + r;
      if (dx * dx + dy * dy < rr2 * rr2) return true;
    }
  }
  if (floor.obstacles) {
    for (let i = 0; i < floor.obstacles.length; i++) {
      const c = floor.obstacles[i];
      const dx = x - c.x, dy = y - c.y, rr2 = c.r + r;
      if (dx * dx + dy * dy < rr2 * rr2) return true;
    }
  }
  return false;
}

function startGame(room) {
  const ids = room.players.map(p => p.userId).filter(id => getUser(id));
  const n = ids.length;
  if (n < 2 || room.game) return;
  room.startVotes = [];
  const killerCount = n >= 8 && Math.random() < 0.5 ? 2 : 1;
  let sheriffCount = n >= 6 && Math.random() < 0.4 ? 2 : 1;
  if (killerCount + sheriffCount > n - 1) sheriffCount = Math.max(1, n - 1 - killerCount);
  // Rol seçimi: son oyunlarda aynı rolü alan oyunculara düşük öncelik ver,
  // böylece aynı kişi üst üste katil/şerif olmaz (2 oyuncuda roller sırayla değişir).
  const shuffled = [...ids];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp;
  }
  const pickByStreak = (pool, key) => {
    let min = Infinity;
    for (const id of pool) { const u = getUser(id); const s = (u && u[key]) || 0; if (s < min) min = s; }
    const low = pool.filter(id => { const u = getUser(id); return ((u && u[key]) || 0) === min; });
    return low[Math.floor(Math.random() * low.length)];
  };
  const pool = [...shuffled];
  const killers = [], sheriffs = [];
  for (let i = 0; i < killerCount && pool.length; i++) {
    const id = pickByStreak(pool, 'killerStreak');
    killers.push(id); pool.splice(pool.indexOf(id), 1);
  }
  for (let i = 0; i < sheriffCount && pool.length; i++) {
    const id = pickByStreak(pool, 'sheriffStreak');
    sheriffs.push(id); pool.splice(pool.indexOf(id), 1);
  }
  const roles = {};
  for (const id of ids) {
    roles[id] = killers.includes(id) ? 'killer' : (sheriffs.includes(id) ? 'sheriff' : 'innocent');
    const u = getUser(id);
    if (!u) continue;
    if (roles[id] === 'killer') { u.killerStreak = (u.killerStreak || 0) + 1; u.sheriffStreak = 0; }
    else if (roles[id] === 'sheriff') { u.sheriffStreak = (u.sheriffStreak || 0) + 1; u.killerStreak = 0; }
    else { u.killerStreak = 0; u.sheriffStreak = 0; }
  }
  D.save();
  const floor0 = MAPS.floors[0];
  const players = {};
  ids.forEach((id, i) => {
    const sp = floor0.spawns[i % floor0.spawns.length];
    players[id] = { x: sp.x, y: sp.y, f: 0, alive: true, role: roles[id], cd: 0, stairCd: 0, ejected: false, eUsed: false, tasks: pickTasks() };
  });
  room.game = { state: 'playing', startedAt: now(), endsAt: now() + GAME_TIME, players, guns: [], bodies: [], meeting: null, result: null, reason: '', endAt: 0, results: null };
  room.inputs = {};
  room.chat = [];
  for (const id of ids) emitUser(id, 'role', { role: roles[id] });
  broadcastRoom(room);
  broadcastGame(room, true);
}

function nameOf(id) { const u = getUser(id); return u ? u.name : '?'; }

/* ---------- Görevler (Among Us tarzı) ---------- */
const TASK_COUNT = 4;
function pickTasks() {
  const pool = (MAPS.tasks || []).slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
  }
  return pool.slice(0, Math.min(TASK_COUNT, pool.length)).map(t => ({ id: t.id, done: false }));
}
function taskProgress(g) {
  let done = 0, total = 0;
  for (const p of Object.values(g.players)) {
    if (!p.alive || p.role === 'killer' || !Array.isArray(p.tasks)) continue;
    total += p.tasks.length;
    done += p.tasks.filter(t => t.done).length;
  }
  return { done, total };
}
function completeTask(room, userId, taskId) {
  const g = room.game;
  const p = g && g.players[userId];
  if (!g || g.state !== 'playing' || g.meeting || !p || !p.alive) return false;
  const tk = (p.tasks || []).find(t => t.id === taskId);
  if (!tk || tk.done) return false;
  const st = (MAPS.tasks || []).find(t => t.id === taskId);
  if (!st || st.y == null || Math.hypot(st.x - p.x, st.y - p.y) > 88) return false;
  tk.done = true;
  io.to('room:' + room.code).emit('gameev', { type: 'task', by: userId, taskId });
  // Görevler oyunu bitirmez; hepsi bitince sadece haber verilir.
  const tp = taskProgress(g);
  if (tp.total > 0 && tp.done >= tp.total) io.to('room:' + room.code).emit('gameev', { type: 'alltasks' });
  return true;
}
function startEmergencyMeeting(room, userId) {
  const g = room.game;
  const p = g && g.players[userId];
  if (!g || g.state !== 'playing' || g.meeting) return false;
  if (!p || !p.alive || p.role === 'killer' || p.eUsed) return false;
  const fl = MAPS.floors[p.f];
  const tb = fl && fl.table;
  if (!tb || Math.hypot(tb.x - p.x, tb.y - p.y) > tb.r + 50) return false;
  p.eUsed = true;
  g.meeting = { startedAt: now(), endsAt: now() + MEETING_TIME, reporterId: userId, targetId: null, emergency: true, votes: {}, chat: [] };
  room.inputs = {};
  io.to('room:' + room.code).emit('gameev', { type: 'emergency', by: userId });
  return true;
}

function gamePayload(room, onlyFor, viewerId) {
  const g = room.game;
  if (!g) return null;
  const all = Object.entries(g.players).map(([id, p]) => ({ id, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, f: p.f, a: p.alive }));
  // Oyun sırasında ölü oyuncular (hayalet) kimseye gösterilmez; sadece kendisi kendini görür.
  let players;
  if (g.state === 'playing') players = onlyFor ? all.filter(p => p.a || p.id === onlyFor) : all.filter(p => p.a);
  else players = all;
  const bodies = (g.bodies || []).map(b => ({ id: b.id, x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, f: b.f, reportable: b.role !== 'killer' }));
  const meeting = g.meeting ? {
    endsAt: g.meeting.endsAt,
    timeLeft: Math.max(0, Math.ceil((g.meeting.endsAt - now()) / 1000)),
    reporterId: g.meeting.reporterId,
    targetId: g.meeting.targetId,
    emergency: !!g.meeting.emergency,
    myVote: (g.meeting.votes && viewerId) ? (g.meeting.votes[viewerId] || null) : null
  } : null;
  const meP = viewerId ? g.players[viewerId] : null;
  const payload = {
    t: now(), state: g.state, result: g.result, reason: g.reason || '',
    players,
    alive: all.filter(p => p.a).map(p => p.id),
    bodies,
    meeting,
    guns: g.guns.map(gu => ({ x: gu.x, y: gu.y, f: gu.f })),
    timeLeft: Math.max(0, Math.round((g.endsAt - now()) / 1000)),
    myTasks: meP && Array.isArray(meP.tasks) ? meP.tasks : [],
    progress: taskProgress(g),
    myEmergencyReady: !!(meP && !meP.eUsed)
  };
  if (onlyFor && g.results) payload.results = g.results;
  return payload;
}

function broadcastGame(room, full) {
  const g = room.game;
  if (!g) return;
  const roomName = 'room:' + room.code;
  const memberSockets = io.sockets.adapter.rooms.get(roomName);
  if (!memberSockets) return;
  const deadIds = new Set();
  if (g.state === 'playing') {
    for (const [id, p] of Object.entries(g.players)) if (!p.alive) deadIds.add(id);
  }
  // Ölü oyuncu (hayalet) herkese canlı listesiyle gider; sadece kendi soketine kendisi de eklenir.
  for (const sid of memberSockets) {
    const s = io.sockets.sockets.get(sid);
    if (!s) continue;
    const uid = s.data && s.data.userId;
    const payload = gamePayload(room, deadIds.has(uid) ? uid : null, uid);
    if (!payload) continue;
    if (g.results) payload.results = g.results;
    s.emit('game', payload);
  }
}

function killPlayer(room, targetId, cause, actorId) {
  const g = room.game;
  const p = g.players[targetId];
  if (!p || !p.alive) return;
  p.alive = false;
  if (p.role === 'sheriff' || p.role === 'rescuer') g.guns.push({ x: p.x, y: p.y, f: p.f });
  if (p.role !== 'killer') {
    if (!Array.isArray(g.bodies)) g.bodies = [];
    g.bodies.push({ id: crypto.randomBytes(4).toString('hex'), targetId, x: p.x, y: p.y, f: p.f, role: p.role });
  }
  io.to('room:' + room.code).emit('gameev', { type: 'death', target: targetId, by: actorId, cause, x: p.x, y: p.y, f: p.f, wasSheriff: p.role === 'sheriff' || p.role === 'rescuer' });
  checkWin(room);
}

/* ---------- Toplantı / oylama ---------- */
function findReportableBody(room, reporterId, bodyId) {
  const g = room.game;
  const p = g && g.players[reporterId];
  if (!p || !p.alive || p.role === 'killer') return null;
  if (!Array.isArray(g.bodies)) return null;
  let body = bodyId ? g.bodies.find(b => b.id === bodyId) : null;
  const ok = (b) => b && b.role !== 'killer' && b.f === p.f && Math.hypot(b.x - p.x, b.y - p.y) <= 95;
  if (!ok(body)) {
    body = null;
    let bd = 95;
    for (const b of g.bodies) {
      if (!ok(b)) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < bd) { bd = d; body = b; }
    }
  }
  return body || null;
}
function startMeeting(room, reporterId, bodyId) {
  const g = room.game;
  if (!g || g.state !== 'playing' || g.meeting) return false;
  const body = findReportableBody(room, reporterId, bodyId);
  if (!body) return false;
  g.bodies = g.bodies.filter(b => b.id !== body.id);
  g.meeting = { startedAt: now(), endsAt: now() + MEETING_TIME, reporterId, targetId: body.targetId, votes: {}, chat: [] };
  room.inputs = {};
  io.to('room:' + room.code).emit('gameev', { type: 'report', by: reporterId, target: body.targetId });
  return true;
}
function finishMeeting(room) {
  const g = room.game;
  const m = g && g.meeting;
  if (!m) return;
  g.meeting = null;
  room.inputs = {};
  const tally = {};
  let total = 0;
  for (const [voter, target] of Object.entries(m.votes || {})) {
    const vp = g.players[voter];
    if (!vp || !vp.alive) continue;
    if (target === 'skip') continue;
    const tp = g.players[target];
    if (!tp || !tp.alive || target === voter) continue;
    tally[target] = (tally[target] || 0) + 1;
    total++;
  }
  let best = null, bestN = 0, tie = false;
  for (const [id, n] of Object.entries(tally)) {
    if (n > bestN) { best = id; bestN = n; tie = false; }
    else if (n === bestN && n > 0) tie = true;
  }
  const out = { ejected: null, ejectedName: '', role: '', tie: !!(best && tie), noVotes: total === 0, votes: tally, gunTo: '', gunToName: '' };
  if (best && !tie && g.players[best]) {
    const p = g.players[best];
    const eu = getUser(best);
    out.ejected = best;
    out.ejectedName = eu ? eu.name : '?';
    out.role = p.role;
    p.alive = false;
    p.ejected = true;
    // Şerif (veya silahlı kurtarıcı) atılırsa silahı rastgele canlı bir iyi oyuncuya geçer.
    if (p.role === 'sheriff' || p.role === 'rescuer') {
      const cands = Object.entries(g.players).filter(([id, o]) => id !== best && o.alive && o.role !== 'killer');
      if (cands.length) {
        const [rid, rp] = cands[Math.floor(Math.random() * cands.length)];
        if (rp.role === 'innocent') { rp.role = 'rescuer'; emitUser(rid, 'role', { role: 'rescuer' }); }
        out.gunTo = rid;
        out.gunToName = nameOf(rid);
      }
    }
  }
  io.to('room:' + room.code).emit('meetingend', out);
  if (out.ejected) checkWin(room);
  if (room.game) broadcastGame(room, true);
}

function doAction(room, id, p) {
  const g = room.game;
  if (g.meeting) return;
  const others = Object.entries(g.players).filter(([oid, o]) => oid !== id && o.alive && o.f === p.f);
  if (p.role === 'killer') {
    let best = null, bd = 66;
    for (const [oid, o] of others) {
      if (o.role === 'killer') continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < bd) { bd = d; best = oid; }
    }
    if (best) { p.cd = 5; killPlayer(room, best, 'killed', id); }
  } else if (p.role === 'sheriff' || p.role === 'rescuer') {
    let best = null, bd = 135;
    for (const [oid, o] of others) {
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < bd) { bd = d; best = oid; }
    }
    if (best) {
      p.cd = 3;
      const t = g.players[best];
      io.to('room:' + room.code).emit('gameev', { type: 'shot', by: id, x: t.x, y: t.y, f: t.f });
      if (t && t.role === 'killer') {
        p.heroKilledKiller = true;
        killPlayer(room, best, 'shot', id);
      } else {
        // Şerif masumu vurursa: masum ölür, şerif de ölür, silahı düşer, oyun devam eder.
        killPlayer(room, best, 'shot', id);
        killPlayer(room, id, 'friendly', id);
      }
    }
  }
}

function checkWin(room) {
  const g = room.game;
  if (!g || g.state !== 'playing') return;
  const alive = Object.values(g.players).filter(p => p.alive);
  const killers = alive.filter(p => p.role === 'killer').length;
  const good = alive.length - killers;
  // Oyun sadece katilin ölmesi, iyilerin bitmesi veya sürenin dolmasıyla biter.
  // Tüm görevlerin bitmesi oyunu bitirmez.
  if (killers === 0) finishGame(room, 'innocents', 'allkillers');
  else if (good === 0) finishGame(room, 'killers', 'allgood');
}

function finishGame(room, winner, reason) {
  const g = room.game;
  if (!g || g.state !== 'playing') return;
  g.state = 'ended'; g.result = winner; g.reason = reason || ''; g.endAt = now() + 9000; g.meeting = null;
  const results = {};
  for (const [id, p] of Object.entries(g.players)) {
    const u = getUser(id);
    const won = winner === 'killers' ? p.role === 'killer' : p.role !== 'killer';
    const lvl = (u && u.level) ? u.level : 1;
    // XP seviye bandına göre: 1-99: 80/30, 100-499: 100/50, 500+: 150/70; hayatta kalan masum +70
    let baseWin = 80, baseLose = 30;
    if (lvl >= 500) { baseWin = 150; baseLose = 70; }
    else if (lvl >= 100) { baseWin = 100; baseLose = 50; }
    let xp = won ? baseWin : baseLose;
    // Tamamlanan her görev için ek XP (oyun bitişini etkilemez).
    const taskBonus = Array.isArray(p.tasks) ? p.tasks.filter(t => t.done).length * 10 : 0;
    xp += taskBonus;
    results[id] = { role: p.role, won, alive: !!p.alive, xp };
    if (u) {
      progress(u, 'play_games', 1);
      if (won) {
        progress(u, 'win_games', 1);
        u.gameWins = (u.gameWins || 0) + 1;
        if (p.role === 'sheriff') { u.sheriffWins = (u.sheriffWins || 0) + 1; progress(u, 'win_sheriff', 1); }
        if (p.role === 'killer') { u.killerWins = (u.killerWins || 0) + 1; progress(u, 'win_killer', 1); }
        if (p.role === 'rescuer' && p.heroKilledKiller) { u.heroWins = (u.heroWins || 0) + 1; progress(u, 'win_hero', 1); }
        if (p.role === 'innocent' && p.alive) { u.innocentWins = (u.innocentWins || 0) + 1; }
      }
      addXp(u, xp);
      pushMe(u);
    }
  }
  g.results = results;
  D.save();
  broadcastGame(room, true);
  io.to('room:' + room.code).emit('gameend', { winner, reason: g.reason, results });
}

function stepGame(room) {
  const g = room.game;
  // Gerçek geçen süre: zamanlayıcı gecikse bile hız ve mesafe doğru kalır.
  const tnow = Date.now();
  let dt = g._stepAt ? (tnow - g._stepAt) / 1000 : 0.05;
  g._stepAt = tnow;
  if (!(dt > 0)) dt = 0.05;
  dt = Math.min(dt, 0.25);
  // Toplantı sırasında oyun duraklar; oyun süresi de durur.
  if (g.meeting) {
    g.endsAt += dt * 1000;
    if (now() >= g.meeting.endsAt) finishMeeting(room);
    return;
  }
  const fl = MAPS.floors;
  const R = 13;
  // Uzun karelerde duvardan geçmemek için hareketi 50 ms'lik küçük adımlara böl.
  const steps = Math.max(1, Math.ceil(dt / 0.05));
  const sdt = dt / steps;
  for (let s = 0; s < steps; s++) {
    for (const [id, p] of Object.entries(g.players)) {
      const inp = room.inputs[id];
      if (p.cd > 0) p.cd = Math.max(0, p.cd - sdt);
      if (p.stairCd > 0) p.stairCd = Math.max(0, p.stairCd - sdt);
      let dx = 0, dy = 0;
      if (inp) {
        if (inp.up) dy -= 1;
        if (inp.down) dy += 1;
        if (inp.left) dx -= 1;
        if (inp.right) dx += 1;
      }
      if (dx || dy) {
        const len = Math.hypot(dx, dy) || 1;
        const sp = (p.alive ? 145 : 175) * sdt;
        const nx = p.x + (dx / len) * sp;
        const ny = p.y + (dy / len) * sp;
        if (!hitsWall(fl[p.f], nx, p.y, R)) p.x = nx;
        if (!hitsWall(fl[p.f], p.x, ny, R)) p.y = ny;
      }
      if (p.stairCd <= 0) {
        for (const s2 of fl[p.f].stairs) {
          if (p.x > s2.x + 2 && p.x < s2.x + s2.w - 2 && p.y > s2.y + 2 && p.y < s2.y + s2.h - 2) {
            p.f = s2.to; p.x = s2.tx; p.y = s2.ty; p.stairCd = 1.6;
            io.to('room:' + room.code).emit('gameev', { type: 'stairs', by: id });
            break;
          }
        }
      }
    }
  }
  for (const [id, p] of Object.entries(g.players)) {
    const inp = room.inputs[id];
    if (inp && inp.action) {
      inp.action = false;
      if (p.alive && p.cd <= 0) doAction(room, id, p);
    }
    if (p.alive && p.role === 'innocent' && g.state === 'playing') {
      const gi = g.guns.findIndex(gu => gu.f === p.f && Math.hypot(gu.x - p.x, gu.y - p.y) < 32);
      if (gi >= 0) {
        g.guns.splice(gi, 1);
        p.role = 'rescuer';
        emitUser(id, 'role', { role: 'rescuer' });
        io.to('room:' + room.code).emit('gameev', { type: 'pickup', by: id });
      }
    }
  }
  if (g.state === 'playing' && now() >= g.endsAt) finishGame(room, 'innocents', 'time');
}

let loopTimer = null;
function startLoop() {
  if (loopTimer) return;
  loopTimer = setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.game) {
      if (room.players.length) { stepLobby(room); broadcastLobby(room); }
      continue;
    }
    const g = room.game;
    if (g.state === 'playing') {
      stepGame(room);
      if (room.game && room.game.state === 'playing') broadcastGame(room);
    } else if (g.state === 'ended' && now() >= g.endAt) {
      room.game = null; room.inputs = {}; room.startVotes = [];
      broadcastRoom(room);
      broadcastLobby(room);
    }
  }
}, 50);
}

/* ============================ SOCKET.IO ============================ */
io.on('connection', (socket) => {
  socket.on('hello', (data) => {
    const u = D.userByToken(data && data.token);
    if (!u || u.banned) { socket.emit('authfail'); return; }
    socket.data.userId = u.id;
    if (!sockets.has(u.id)) sockets.set(u.id, new Set());
    sockets.get(u.id).add(socket);
    onlineSet.add(u.id);
    u.lastSeen = now();
    u.loginCount = (u.loginCount || 0) + 1;
    const hr = new Date().getHours();
    if (hr >= 22 || hr < 6) u.nightCount = (u.nightCount || 0) + 1; else u.dayCount = (u.dayCount || 0) + 1;
    D.save();
    socket.emit('me', pub(u));
    broadcastPresence();
    const room = roomOfUser(u.id);
    if (room) {
      socket.join('room:' + room.code);
      socket.emit('room', roomView(room, u.id));
      socket.emit('lobby', lobbyView(room));
      if (room.game && room.game.players[u.id]) socket.emit('role', { role: room.game.players[u.id].role });
      if (room.game && room.game.meeting) {
        const v = u; const blocked = Array.isArray(v.blocked) ? v.blocked : [];
        socket.emit('meetinglog', { chat: (room.game.meeting.chat || []).filter(m => !blocked.includes(m.from)) });
      }
      if (room.game) broadcastGame(room, true);
    }
  });

  const withUser = (fn) => (data) => {
    const u = getUser(socket.data.userId);
    if (!u) return;
    fn(u, data || {});
  };
  const inRoom = (u) => roomOfUser(u.id);

  socket.on('room:create', withUser((u) => {
    if (inRoom(u)) { socket.emit('room', roomView(inRoom(u), u.id)); return; }
    const room = createRoom(u.id);
    joinRoom(room, u, socket);
  }));

  socket.on('room:quick', withUser((u) => {
    if (inRoom(u)) { socket.emit('room', roomView(inRoom(u), u.id)); return; }
    // 1) Arkadaşımın odası
    for (const f of u.friends) {
      const fr = roomOfUser(f.userId);
      if (fr && freeSlot(fr) >= 0 && !(fr.game && fr.game.state === 'playing')) { joinRoom(fr, u, socket); return; }
    }
    // 2) Uygun açık oda
    for (const r of rooms.values()) {
      if (freeSlot(r) >= 0 && !(r.game && r.game.state === 'playing')) { joinRoom(r, u, socket); return; }
    }
    // 3) Yeni oda kur
    const room = createRoom(u.id);
    joinRoom(room, u, socket);
  }));

  socket.on('room:code', withUser((u, data) => {
    const code = String(data.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) { socket.emit('toast', { error: 'NO_ROOM' }); return; }
    const cur = inRoom(u);
    if (cur) {
      if (cur.code === code) { socket.emit('room', roomView(cur, u.id)); return; }
      leaveRoom(u.id);
    }
    joinRoom(room, u, socket);
  }));

  socket.on('room:leave', withUser((u) => leaveRoom(u.id)));

  socket.on('room:lock', withUser((u, data) => {
    const room = inRoom(u);
    if (!room || room.hostId !== u.id) return;
    const slot = Number(data.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot >= ROOM_MAX) return;
    const occupied = room.players.some(p => p.slot === slot);
    if (data.locked) {
      if (!occupied && !room.locked.includes(slot)) room.locked.push(slot);
    } else room.locked = room.locked.filter(s => s !== slot);
    broadcastRoom(room);
  }));

  socket.on('room:kick', withUser((u, data) => {
    const room = inRoom(u);
    if (!room || room.hostId !== u.id) return;
    if (data.userId === u.id) return;
    if (!room.players.some(p => p.userId === data.userId)) return;
    leaveRoom(data.userId, { kicked: true });
  }));

  socket.on('room:host', withUser((u, data) => {
    const room = inRoom(u);
    if (!room || room.hostId !== u.id) return;
    if (!room.players.some(p => p.userId === data.userId) || data.userId === u.id) return;
    room.hostId = data.userId;
    broadcastRoom(room);
  }));

  socket.on('room:start', withUser((u) => {
    const room = inRoom(u);
    if (!room || room.game) return;
    if (!room.players.some(p => p.userId === u.id)) return;
    if (!room.startVotes) room.startVotes = [];
    if (!room.startVotes.includes(u.id)) room.startVotes.push(u.id);
    broadcastRoom(room);
    if (room.startVotes.length >= 2 && room.players.length >= 2) {
      const votes = [...room.startVotes];
      room.startVotes = [];
      startGame(room);
    }
  }));

  socket.on('room:chat', withUser((u, data) => {
    const room = inRoom(u);
    if (!room) return;
    const text = cleanText(data.text, 200);
    if (!text) return;
    if (/ship/i.test(text)) { u.shipCount = (u.shipCount || 0) + 1; D.save(); pushMe(u); }
    room.chat.push({ from: u.id, name: u.name, avatar: u.avatar, frame: u.equipped.frame, text, ts: now() });
    if (room.chat.length > 80) room.chat.shift();
    broadcastRoom(room);
  }));

  socket.on('room:gift', withUser((u, data) => {
    const room = inRoom(u);
    if (!room) return;
    if (!room.players.some(p => p.userId === data.toUserId)) return;
    const r = getUser(data.toUserId);
    const gift = D.SHOP_BY_ID[data.giftId];
    const out = applyGift(u, r, gift, { skipNotify: true });
    if (out.error) { socket.emit('toast', { error: out.error }); return; }
    broadcastRoom(room);
    emitRoomGiftAnim(room, u, r, gift);
  }));

  socket.on('room:invite', withUser((u, data) => {
    const room = inRoom(u);
    if (!room) return;
    const t = getUser(data.userId);
    if (!t || !areFriends(u, t.id)) return;
    if (roomOfUser(t.id)) { socket.emit('toast', { error: 'IN_ROOM' }); return; }
    notify(t.id, { type: 'invite', code: room.code, from: miniUser(u), count: room.players.length });
    socket.emit('toast', { ok: 'INVITE_SENT' });
  }));

  socket.on('room:music', withUser((u, data) => {
    const room = inRoom(u);
    if (!room || room.hostId !== u.id) return;
    const id = data.trackId;
    room.music = D.MUSIC_TRACKS.some(t => t.id === id) ? id : null;
    broadcastRoom(room);
  }));

  socket.on('lobby:input', withUser((u, data) => {
    const room = inRoom(u);
    if (!room || (room.game && room.game.state === 'playing')) return;
    room.inputs[u.id] = { up: !!data.up, down: !!data.down, left: !!data.left, right: !!data.right };
  }));

  socket.on('game:input', withUser((u, data) => {
    const room = inRoom(u);
    if (!room || !room.game || room.game.state !== 'playing') return;
    if (room.game.meeting) return;
    if (!room.game.players[u.id]) return;
    const prev = room.inputs[u.id] || {};
    const next = {
      up: !!data.up, down: !!data.down, left: !!data.left, right: !!data.right,
      action: prev.action || !!data.action
    };
    room.inputs[u.id] = next;
  }));

  socket.on('game:report', withUser((u, data) => {
    const room = inRoom(u);
    if (!room || !room.game || room.game.state !== 'playing') return;
    startMeeting(room, u.id, data.bodyId);
  }));

  socket.on('game:emergency', withUser((u) => {
    const room = inRoom(u);
    if (!room || !room.game || room.game.state !== 'playing') return;
    if (startEmergencyMeeting(room, u.id)) broadcastGame(room, true);
  }));

  socket.on('game:task', withUser((u, data) => {
    const room = inRoom(u);
    if (!room || !room.game || room.game.state !== 'playing') return;
    if (completeTask(room, u.id, String(data.taskId || ''))) broadcastGame(room, true);
  }));

  socket.on('meeting:vote', withUser((u, data) => {
    const room = inRoom(u);
    const g = room && room.game;
    const m = g && g.meeting;
    if (!m) return;
    const p = g.players[u.id];
    if (!p || !p.alive) return;
    const target = String(data.targetId || 'skip');
    if (target !== 'skip') {
      const tp = g.players[target];
      if (!tp || !tp.alive || target === u.id) return;
    }
    m.votes[u.id] = target;
    socket.emit('meetingvoted', { targetId: target });
  }));

  socket.on('meeting:chat', withUser((u, data) => {
    const room = inRoom(u);
    const g = room && room.game;
    const m = g && g.meeting;
    if (!m) return;
    const text = cleanText(data.text, 200);
    if (!text) return;
    const msg = { from: u.id, name: u.name, text, ts: now() };
    m.chat.push(msg);
    if (m.chat.length > 80) m.chat.shift();
    io.to('room:' + room.code).emit('meetingchat', msg);
  }));

  socket.on('disconnect', () => {
    const uid = socket.data.userId;
    if (!uid) return;
    const set = sockets.get(uid);
    if (set) {
      set.delete(socket);
      if (!set.size) sockets.delete(uid);
    }
    if (!sockets.has(uid)) {
      onlineSet.delete(uid);
      const u = getUser(uid);
      if (u) { u.lastSeen = now(); D.save(); }
      leaveRoom(uid);
      broadcastPresence();
    }
  });
});

app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const cloud = require('./lib/cloud');

async function initData() {
  startLoop();
  try {
    if (await cloud.init()) {
      cloud.bind(D.db);
      let remote = null, pullOk = false;
      for (let attempt = 0; attempt < 6 && !pullOk; attempt++) {
        try { remote = await cloud.pull(); pullOk = true; }
        catch (e) { console.error('Bulut okunamadı (' + (attempt + 1) + '):', e.message); if (attempt < 5) await new Promise((r) => setTimeout(r, 2000)); }
      }
      if (!pullOk) {
        // Bulut okunamadıysa eski yerel kopyayı bulutun üzerine yazma (veri kaybını önle).
        console.error('Bulut kaydı bu açılışta kapalı: veri kaybını önlemek için bulutun üzerine yazılmayacak.');
      } else {
        if (remote && D.applyRemote(remote)) {
          D.saveNow();
          console.log('Veriler buluttan yüklendi');
        } else {
          await cloud.pushNow();
          console.log('Veriler buluta kaydedildi');
        }
        D.setOnChange(() => cloud.push());
        // Tek seferlik veri düzeltmesi: bachiraa seviyesini sıfırla, tun_big3 hesabını sil.
        if (!D.db._fixusersDone) {
          const bach = Object.values(D.db.users).find(u => u.username.toLowerCase() === 'bachiraa');
          if (bach) { bach.xp = 0; bach.level = 1; D.normalizeUser(bach); }
          const tun = Object.values(D.db.users).find(u => u.username.toLowerCase() === 'tun_big3');
          if (tun) {
            const tid = tun.id;
            delete D.db.users[tid];
            for (const [tok, uid] of Object.entries(D.db.sessions)) if (uid === tid) delete D.db.sessions[tok];
            for (const u of Object.values(D.db.users)) {
              u.friends = (u.friends || []).filter(f => f.userId !== tid);
              u.bestFriends = (u.bestFriends || []).filter(b => b.userId !== tid);
              u.blocked = (u.blocked || []).filter(id => id !== tid);
              u.marriages = (u.marriages || []).filter(m => m.partnerId !== tid);
              u.exMarriages = (u.exMarriages || []).filter(m => m.partnerId !== tid);
              u.friendReqs = (u.friendReqs || []).filter(r => r.fromId !== tid);
            }
            for (const [cid, c] of Object.entries(D.db.conversations || {})) {
              if (c && Array.isArray(c.members) && c.members.includes(tid)) {
                if (c.type === 'dm') delete D.db.conversations[cid];
                else c.members = c.members.filter(id => id !== tid);
              }
            }
          }
          D.db._fixusersDone = true;
          D.saveNow();
          try { await cloud.pushNow(); } catch (e) {}
          console.log('fixusers migration applied');
        }
        // Tek seferlik: tüm oyuncuların seviyesini 1'den başlat (hızlı seviye atlama düzeltmesi).
        if (!D.db._resetAllLevelsDone) {
          for (const u of Object.values(D.db.users)) {
            u.xp = 0; u.level = 1; D.normalizeUser(u);
          }
          D.db._resetAllLevelsDone = true;
          D.saveNow();
          try { await cloud.pushNow(); } catch (e) {}
          console.log('reset all levels applied');
        }
        // Tek seferlik: test hesaplarini (zztest/zzta/zztb) ve izlerini sil.
        if (!D.db._cleanTestUsers1) {
          for (const u of Object.values(D.db.users)) {
            if (!/^zz(test|ta|tb)\d+$/.test(u.username || '')) continue;
            const tid = u.id;
            delete D.db.users[tid];
            for (const [tok, uid] of Object.entries(D.db.sessions || {})) if (uid === tid) delete D.db.sessions[tok];
            for (const o of Object.values(D.db.users)) {
              o.friends = (o.friends || []).filter(f => f.userId !== tid);
              o.bestFriends = (o.bestFriends || []).filter(b => b.userId !== tid);
              o.blocked = (o.blocked || []).filter(id => id !== tid);
              o.marriages = (o.marriages || []).filter(m => m.partnerId !== tid);
              o.exMarriages = (o.exMarriages || []).filter(m => m.partnerId !== tid);
              o.friendReqs = (o.friendReqs || []).filter(r => r.fromId !== tid);
            }
            for (const [cid, c] of Object.entries(D.db.conversations || {})) {
              if (c && Array.isArray(c.members) && c.members.includes(tid)) {
                if (c.type === 'dm') delete D.db.conversations[cid];
                else c.members = c.members.filter(id => id !== tid);
              }
            }
          }
          D.db._cleanTestUsers1 = true;
          D.saveNow();
          try { await cloud.pushNow(); } catch (e) {}
          console.log('clean test users applied');
        }
      }
    }
  } catch (e) { console.error('Bulut başlatılamadı:', e.message); }
}

async function start() {
  await initData();
  server.listen(PORT, '0.0.0.0', () => console.log('Florexia sunucusu ' + PORT + ' portunda çalışıyor'));
}

if (typeof require !== 'undefined' && require.main === module) start();

function shutdown() {
  D.saveNow();
  Promise.race([cloud.flush(), new Promise((r) => setTimeout(r, 10000))]).finally(() => process.exit(0));
}
if (typeof process !== 'undefined' && process.on) {
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { app, io, rooms, sockets, D, cloud, initData, start };
