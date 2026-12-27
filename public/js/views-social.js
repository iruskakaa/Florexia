/* Florexia - sosyal görünümler: profil, arkadaşlar, mesajlar, liderlik, ayarlar */
(function () {
  const F = window.F;
  const DAY = 86400000;
  const E = F.esc;
  const $ = F.$;

  F.timeAgo = (ts) => {
    if (!ts) return '';
    const m = Math.floor((Date.now() - ts) / 60000);
    if (m < 1) return t('justNow');
    if (m < 60) return m + ' ' + t('min');
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' ' + t('hoursUnit');
    return Math.floor(h / 24) + ' ' + t('daysUnit');
  };
  F.statusText = (u) => {
    if (!u) return '';
    if (u.settings && u.settings.showOnline === false) return t('offline');
    if (u.online) return t('online');
    return t('lastSeen', { time: F.timeAgo(u.lastSeen) });
  };
  F.isOnline = (u) => !!(u && u.online && (u.settings ? u.settings.showOnline !== false : true));
  F.miniMe = () => {
    const m = F.me || {};
    return { id: m.id, name: m.name, username: m.username, avatar: m.avatar, frame: m.equipped ? m.equipped.frame : 'frame_default', gender: m.gender };
  };
  F.item = (id) => ((F.catalog && F.catalog.shop) || []).find(x => x.id === id);
  F.giftItem = (id) => ((F.catalog && F.catalog.gifts) || []).find(x => x.id === id);
  F.ringName = (id) => { const it = F.item(id); return it ? lname(it.name) : ''; };
  F.ringStars = (id) => { const it = F.item(id); return it && it.tier ? F.icon('ring') + F.icon('fame', 'sm').repeat(it.tier) : F.icon('ring'); };
  F.openUserProfile = (id) => {
    F.profilePreview = false;
    F.profileUserId = (F.me && id === F.me.id) ? null : id;
    F.showView('profile');
  };
  F.fetchUsers = async (ids) => {
    const uniq = [...new Set(ids.filter(Boolean))];
    if (!uniq.length) return {};
    const r = await F.api('/users/batch', 'POST', { ids: uniq.slice(0, 200) });
    return (r.ok && r.data.users) || {};
  };

  function personCard(u, sub, actions, act, id) {
    if (!u) u = { name: '?', frame: 'frame_default' };
    return '<div class="pcard" ' + (act ? 'data-act="' + act + '" data-id="' + E(id || u.id || '') + '"' : '') + '>' +
      F.avatar(u, 44) +
      '<div class="pcard-main"><b>' + E(u.name || u.username || '?') + '</b>' + (sub ? '<span class="muted small">' + sub + '</span>' : '') + '</div>' +
      (actions || '') + '</div>';
  }
  function statBox(label, value, sub) {
    return '<div class="stat"><span class="stat-label">' + E(label) + '</span><b class="stat-val">' + value + '</b>' + (sub ? '<span class="muted small">' + sub + '</span>' : '') + '</div>';
  }
  function postPreviewHTML() {
    const list = Array.isArray(F.postMedias) ? F.postMedias : [];
    return list.map((src, i) => {
      const isVideo = /^data:video|\.(mp4|webm)(\?|$)/i.test(src);
      const inner = isVideo ? '<video src="' + E(src) + '" muted playsinline></video>' : '<img src="' + E(src) + '" alt="">';
      return '<div class="pp-item">' + inner + '<button type="button" class="pp-remove" data-act="post-remove-media" data-i="' + i + '" title="' + E(t('delete')) + '">×</button></div>';
    }).join('');
  }
  function refreshPostPreview(root) {
    const pv = root && root.querySelector('#postPreview');
    if (pv) pv.innerHTML = postPreviewHTML();
  }

  /* ============================ PROFİL ============================ */
  F.views.profile = async () => {
    const root = $('#view');
    const targetId = F.profileUserId || (F.me && F.me.id);
    if (!targetId) return;
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    if (!F.catalog) await F.ensureCatalog();
    const [r, storyRes] = await Promise.all([F.api('/user/' + targetId), F.api('/stories')]);
    if (!r.ok) { root.innerHTML = '<div class="empty">' + E(F.err(r.error)) + '</div>'; return; }
    const u = r.data.user, rel = r.data.relation;
    F.profileGuestbook = Array.isArray(r.data.guestbook) ? r.data.guestbook : [];
    const uClubs = r.data.clubs || [];
    const storyGroups = (storyRes.ok && storyRes.data && storyRes.data.stories) || [];
    const storyGroup = storyGroups.find(g => g.userId === targetId) || null;
    const ids = [];
    (u.marriages || []).forEach(m => ids.push(m.partnerId));
    (u.exMarriages || []).forEach(m => ids.push(m.partnerId));
    (u.friends || []).forEach(f => ids.push(f.userId));
    (u.bestFriends || []).forEach(b => ids.push(b.userId));
    (u.gifts || []).slice(0, 12).forEach(g => ids.push(g.from));
    const map = await F.fetchUsers(ids);
    renderProfile(root, u, rel, map, uClubs, storyGroup);
  };

  function actionButtons(u, rel, storyGroup, preview) {
    const watchBtn = storyGroup ? '<button class="btn primary small" data-act="watch-story">' + F.icon('play') + ' ' + E(t(rel.isMe ? 'watchMyStory' : 'watchStory')) + '</button>' : '';
    if (preview) return '<button class="btn ghost small" data-act="preview-exit">' + F.icon('eye') + ' ' + E(t('previewExit')) + '</button>';
    if (rel.isMe) {
      return watchBtn +
        '<button class="btn primary small" data-act="edit">' + F.icon('edit') + ' ' + E(t('editProfile')) + '</button>' +
        '<button class="btn ghost small" data-act="preview-profile">' + F.icon('eye') + ' ' + E(t('previewProfile')) + '</button>' +
        '<button class="btn ghost small" data-act="change-username">@ ' + E(t('changeUsername')) + '</button>' +
        '<button class="btn ghost small" data-act="new-post">' + F.icon('camera') + ' ' + E(t('newPost')) + '</button>';
    }
    let h = '';
    if (rel.blockedByMe) {
      return '<button class="btn ghost small" data-act="unblock">' + E(t('unblock')) + '</button>' +
        '<button class="btn ghost small danger" data-act="report">' + F.icon('flag') + ' ' + E(t('report')) + '</button>';
    }
    h += watchBtn;
    h += '<button class="btn small ' + (rel.likedByMe ? 'liked' : 'ghost') + '" data-act="like">' + (rel.likedByMe ? F.icon('heart') : F.icon('heart', 'off')) + ' ' + E(t('likeProfile')) + '</button>';
    if (rel.isFriend) h += '<button class="btn ghost small" data-act="remove-friend">' + E(t('removeFriend')) + '</button>';
    else if (rel.incoming) {
      h += '<button class="btn primary small" data-act="accept-friend">' + E(t('accept')) + '</button>';
      h += '<button class="btn ghost small" data-act="reject-friend">' + E(t('reject')) + '</button>';
    } else if (rel.outgoing) h += '<button class="btn ghost small" disabled>' + E(t('requested')) + '</button>';
    else h += '<button class="btn primary small" data-act="add-friend">' + F.icon('plus') + ' ' + E(t('addFriend')) + '</button>';
    if (!rel.blockedMe) {
      h += '<button class="btn ghost small" data-act="message">' + F.icon('messages') + ' ' + E(t('message')) + '</button>';
      h += '<button class="btn ghost small" data-act="marry">' + F.icon('ring') + ' ' + E(t('marry')) + '</button>';
    }
    h += '<button class="btn ghost small" data-act="report">' + F.icon('flag') + ' ' + E(t('report')) + '</button>';
    h += '<button class="btn ghost small danger" data-act="block">' + F.icon('ban') + ' ' + E(t('block')) + '</button>';
    return h;
  }

  function renderProfile(root, u, rel, map, uClubs, storyGroup) {
    const isMeReal = rel.isMe;
    const preview = isMeReal && !!F.profilePreview;
    const isMe = isMeReal && !preview;
    uClubs = uClubs || [];
    const now = Date.now();
    const ms = u.marriageSlots || 1;
    const bg = (u && u.profileBg) || null;
    let bgHtml = '';
    if (bg && bg.kind === 'image' && bg.value) {
      bgHtml = '<div class="profile-bg profile-bg-img"><img src="' + E(bg.value) + '" alt=""></div>';
    } else if (bg && bg.kind === 'video' && bg.value) {
      bgHtml = '<div class="profile-bg profile-bg-vid"><video src="' + E(bg.value) + '" autoplay muted loop playsinline></video></div>';
    } else if (bg && bg.kind === 'color' && bg.value) {
      bgHtml = '<div class="profile-bg profile-bg-color" style="--pbg:' + E(F.colorHex(bg.value)) + '"></div>';
    } else {
      bgHtml = '<div class="profile-bg profile-bg-default"></div>';
    }
    let topBar = '';
    const roomScreen = document.getElementById('roomScreen');
    const inRoom = F._profileFromRoom || F.currentRoom || (roomScreen && roomScreen.dataset && roomScreen.dataset.code);
    if (inRoom) topBar = '<button class="btn primary" data-act="back-to-room" style="position:fixed;left:max(12px,calc(50% - 228px));top:64px;z-index:9999;border-radius:999px;padding:8px 14px;">➫ Odaya dön</button>';
    let h = topBar + bgHtml + '<div class="profile-fx"></div><div class="profile">';
    if (preview) h += '<div class="preview-bar">' + F.icon('eye') + ' ' + E(t('previewBanner')) + '</div>';
    h += '<button class="gb-book-btn" data-act="open-guestbook" title="' + E(t('guestbookButton')) + '">' + F.icon('book') + '<b class="gb-book-count">' + (F.profileGuestbook.length || 0) + '</b></button>';

    /* Banner + başlık */
    h += '<div class="p-banner ' + (u.banner ? 'has-img' : '') + '">' + (u.banner ? '<img src="' + E(u.banner) + '" alt="">' : '<div class="p-banner-art"></div>') + '</div>';
    h += '<div class="card p-head"><div class="p-head-top">' + F.avatar(u, 86, 'p-av') +
      '<div class="p-id"><div class="p-name">' + E(u.name) + '</div>' +
      '<div class="p-user">@' + E(u.username) + '</div>' +
      '<div class="p-meta"><span class="badge lv">' + E(t('level')) + ' ' + u.level + '</span>' + F.badgeChips(u) +
      (u.settings && u.settings.showOnline === false ? '' : '<span class="badge ' + (F.isOnline(u) ? 'on' : '') + '">' + (F.isOnline(u) ? '<span class="dot on"></span>' : '') + E(F.statusText(u)) + '</span>') + '</div>' +
      '<div class="muted small p-since">' + E(t('memberSince')) + ': ' + E(new Date(u.createdAt).toLocaleDateString()) + '</div>' +
      (u.birthday ? '<div class="p-bday-line">' + F.icon('cake') + ' ' + E(t('birthday')) + ': ' + E(u.birthday.day + ' ' + t('month_' + u.birthday.month)) + '</div>' : '') +
      '</div></div>' +
      '<div class="p-bio">' + (u.bio ? F.linkify(u.bio) : '<span class="muted">' + E(t('noBio')) + '</span>') + '</div>' +
      '<div class="p-actions">' + actionButtons(u, rel, storyGroup, preview) + '</div></div>';

    /* İstatistikler */
    h += '<div class="stats-grid">' +
      statBox(t('level'), u.level + ' <span class="muted small">/ 985</span>') +
      statBox(t('fame'), F.icon('fame') + ' ' + F.fmt(u.fame), '+' + F.fmt(u.weeklyFame) + ' ' + t('week').toLowerCase()) +
      statBox(t('likeLevel'), F.icon('heart') + ' ' + F.fmt(u.likeCount)) +
      statBox(t('profLikes'), F.fmt((u.profileLikes || []).length)) +
      statBox(t('profileVisitors'), F.icon('eye') + ' ' + F.fmt(u.profileViews || 0)) +
      statBox(t('posts'), F.fmt((u.posts || []).length)) +
      statBox(t('lbSheriff'), F.fmt(u.sheriffWins || 0)) +
      statBox(t('lbKiller'), F.fmt(u.killerWins || 0)) +
      statBox(t('lbInnocent'), F.fmt(u.innocentWins || 0)) +
      statBox(t('lbHero'), F.fmt(u.heroWins || 0)) +
      '</div>';

    /* Profil ziyaretçileri: sadece sayı görünür, kimlerin baktığı görünmez */
    h += '<section class="card" id="visitors"><h3>' + F.icon('eye') + ' ' + E(t('profileVisitors')) + ' <span class="muted small">' + F.fmt(u.profileViews || 0) + '</span></h3>' +
      '<p class="muted">' + E(t('profileVisitorsText', { n: F.fmt(u.profileViews || 0) })) + '</p></section>';

    /* Kulüpler */
    h += '<section class="card" id="profile-clubs"><h3>' + F.icon('clubs') + ' ' + E(t('clubsTitle')) + ' <span class="muted small">' + uClubs.length + '</span></h3>';
    if (uClubs.length) {
      h += '<div class="cards-list">' + uClubs.map(c =>
        '<div class="pcard" data-act="open-club" data-id="' + E(c.id) + '">' + F.clubAvatar(c, 40) +
        '<div class="pcard-main"><b>' + E(c.name) + '</b><span class="muted small">' + E(t('clubMembersShort', { n: c.memberCount })) +
        (c.role === 'owner' ? ' • ' + E(t('clubRoleOwner')) : c.role === 'admin' ? ' • ' + E(t('clubRoleAdmin')) : '') + '</span></div></div>'
      ).join('') + '</div>';
    } else h += '<p class="muted">' + E(t('noClubsProfile')) + '</p>';
    h += '</section>';

    /* Hediyeler: profilde gorunur, hediyeler buradan gonderilir */
    const giftDefs = (F.catalog && F.catalog.gifts) || [];
    const received = (u.gifts || []).slice(0, 12);
    const canGift = !isMeReal && !rel.blockedByMe && !rel.blockedMe;
    const giverMap = {};
    (u.gifts || []).forEach(g => {
      const gd = F.giftItem(g.id) || {};
      const fame = gd.fame || 0;
      if (!giverMap[g.from]) giverMap[g.from] = { name: (map[g.from] && map[g.from].name) || g.fromName || '?', fame: 0 };
      giverMap[g.from].fame += fame;
    });
    const topGiver = Object.values(giverMap).sort((a, b) => b.fame - a.fame)[0] || null;
    h += '<section class="card" id="gifts"><h3>' + F.icon('gift') + ' ' + E(t('latestGifts')) + ' <span class="muted small">' + (u.gifts || []).length + '</span></h3>';
    if (received.length) {
      h += '<div class="gift-list">' + received.map(g => {
        const gd = F.giftItem(g.id) || { icon: 'gift', name: { tr: t('gift'), en: t('gift') } };
        const from = map[g.from] || { id: g.from, name: g.fromName || '?' };
        return '<div class="gl-row" data-act="view" data-id="' + E(g.from || '') + '">' + F.avatar(from, 34) +
          '<div class="gl-mid"><b>' + E(from.name || g.fromName || '?') + '</b><span class="muted small">' + E(lname(gd.name)) + ' • ' + E(F.fmtDate(g.ts, true)) + '</span></div>' +
          '<span class="gl-ic">' + F.icon(gd.icon) + '</span></div>';
      }).join('') + '</div>';
    } else {
      h += '<p class="muted">' + E(t('noGifts')) + '</p>';
    }
    if (topGiver) h += '<p class="muted small">' + F.icon('fame') + ' ' + E(t('topPopularityGiver')) + ': <b>' + E(topGiver.name) + '</b> (' + F.fmt(topGiver.fame) + ')</p>';
    if (canGift) {
      h += '<p class="muted small">' + F.icon('diamond') + ' ' + F.fmt(F.me.diamonds) + ' • ' + E(t('giftSendHint')) + '</p>' +
        '<div class="gift-grid">' + giftDefs.map(g =>
          '<button class="gift-item ' + (F.me.diamonds < g.price ? 'poor' : '') + '" data-act="send-gift" data-gift="' + E(g.id) + '">' +
          '<span class="gi">' + F.icon(g.icon) + '</span><span>' + E(lname(g.name)) + '</span>' +
          '<span class="price">' + F.icon('diamond') + ' ' + g.price + '</span><span class="muted small">+' + g.fame + ' ' + F.icon('fame') + '</span></button>').join('') + '</div>';
    }
    h += '</section>';

    /* Evlilik */
    h += '<section class="card"><h3>' + F.icon('ring') + ' ' + E(t('marriages')) + ' <span class="muted small">' + (u.marriages || []).length + '/' + ms + '</span></h3>';
    if (!(u.marriages || []).length) h += '<p class="muted">' + E(isMe ? t('noMarriage') : t('noMarriageOther')) + '</p>';
    h += '<div class="cards-list">';
    (u.marriages || []).forEach(m => {
      const p = map[m.partnerId];
      const days = F.dayCount(m.since, now);
      const sub = F.ringStars(m.ringId) + ' ' + E(F.ringName(m.ringId)) + ' • ' + E(t('marriedDays', { n: days }));
      h += personCard(p, sub, isMe ? '<button class="btn small danger" data-act="divorce" data-id="' + E(m.partnerId) + '">' + E(t('divorce')) + '</button>' : '', 'view', m.partnerId);
    });
    h += '</div>';
    if (isMe) {
      if (!u.extraMarriageSlot) {
        h += '<div class="hint-row"><span class="muted small">' + F.icon('lock') + ' ' + E(t('slotLocked')) + '</span><button class="btn small primary" data-act="unlock-slot">' + E(t('unlockMarriageSlot')) + '</button></div>';
      }
    }
    h += '</section>';

    /* En yakın arkadaşlar */
    const bestMap = new Map();
    (u.bestFriends || []).forEach(b => bestMap.set(b.userId, { since: b.since, manual: true }));
    (u.friends || []).forEach(f => {
      const fd = F.dayCount(f.since, now);
      if (fd >= 100) {
        const cur = bestMap.get(f.userId);
        if (!cur) bestMap.set(f.userId, { since: f.since, manual: false });
        else cur.since = Math.min(cur.since, f.since);
      }
    });
    const bestList = [...bestMap.entries()].sort((a, b) => a[1].since - b[1].since);
    h += '<section class="card"><h3>' + F.icon('heart') + ' ' + E(t('bestFriends')) + ' <span class="muted small">' + bestList.length + '</span></h3>' +
      '<div class="cards-list">';
    bestList.forEach(([id, info]) => {
      const days = F.dayCount(info.since, now);
      const sub = E(F.days(days)) + (info.manual ? ' • ' + F.icon('fame') : ' • 100+');
      const act = (isMe && info.manual) ? '<button class="btn small ghost" data-act="remove-best" data-id="' + E(id) + '">' + E(t('bestRemove')) + '</button>' : '';
      h += personCard(map[id], sub, act, 'view', id);
    });
    if (!bestList.length) h += '<p class="muted">' + E(t('none')) + '</p>';
    h += '</div>';
    if (isMe) h += '<div class="row end"><button class="btn small ghost" data-act="add-best">' + F.icon('plus') + ' ' + E(t('bestAdd')) + '</button></div>';
    h += '</section>';

    /* Eski evlilikler */
    h += '<section class="card"><h3>' + F.icon('heart-broken') + ' ' + E(t('exMarriages')) + '</h3><div class="cards-list">';
    if (!(u.exMarriages || []).length) h += '<p class="muted">' + E(t('noExMarriages')) + '</p>';
    (u.exMarriages || []).forEach(m => {
      const p = map[m.partnerId];
      const sub = F.ringStars(m.ringId) + ' ' + E(F.ringName(m.ringId)) + ' • ' + E(t('exDays', { n: m.days }));
      h += personCard(p, sub, '', 'view', m.partnerId);
    });
    h += '</div></section>';

    /* Arkadaşlar */
    const friends = [...(u.friends || [])].sort((a, b) => b.since - a.since);
    h += '<section class="card"><h3>' + F.icon('friends') + ' ' + E(t('friendsCount', { n: friends.length })) + '</h3><div class="cards-list">';
    if (!friends.length) h += '<p class="muted">' + E(isMe ? t('noFriends') : t('noFriendsOther')) + '</p>';
    friends.forEach(f => {
      const p = map[f.userId];
      const days = F.dayCount(f.since, now);
      const isBest = bestMap.has(f.userId);
      const act = isMe ? (isBest && bestMap.get(f.userId).manual
        ? '<button class="btn small ghost" data-act="remove-best" data-id="' + E(f.userId) + '">' + E(t('bestRemove')) + '</button>'
        : '<button class="btn small ghost" data-act="add-best-one" data-id="' + E(f.userId) + '">' + F.icon('fame') + ' ' + E(t('bestAdd')) + '</button>') : '';
      h += personCard(p, E(t('friendSince', { n: days })), act, 'view', f.userId);
    });
    h += '</div></section>';

    /* Müzik */
    h += '<section class="card"><h3>' + F.icon('music') + ' ' + E(t('music')) + '</h3>';
    if (u.music) {
      const tr = ((F.catalog && F.catalog.tracks) || []).find(x => x.id === u.music);
      const playing = F.music.isPlaying(u.music);
      h += '<div class="hint-row"><b>' + E(tr ? lname(tr.name) : u.music) + '</b>' +
        '<button class="btn small ' + (playing ? 'primary' : 'ghost') + '" data-act="music-toggle">' + (playing ? F.icon('stop') + ' ' + E(t('stopMusic')) : F.icon('play') + ' ' + E(t('playMusic'))) + '</button></div>';
    } else {
      h += '<p class="muted">' + E(t('noMusic')) + '</p>';
      if (isMe) { h += '<div class="row end"><button class="btn small ghost" data-act="edit">' + F.icon('music') + ' ' + E(t('editProfile')) + '</button></div>'; }
    }
    h += '</section>';

    /* Gönderiler */
    h += '<section class="card"><h3>' + F.icon('image') + ' ' + E(t('posts')) + ' <span class="muted small">' + (u.posts || []).length + '</span></h3>';
    if (isMe) {
      if (!Array.isArray(F.postMedias)) F.postMedias = [];
      h += '<div class="composer"><textarea id="postCaption" rows="2" placeholder="' + E(t('postPlaceholder')) + '"></textarea>' +
        '<div id="postPreview" class="post-preview">' + postPreviewHTML() + '</div>' +
        '<div class="row gap wrap"><label class="btn ghost small file-btn">' + F.icon('camera') + ' ' + E(t('upload')) + ' (GIF ' + E(t('gifSupported')) + ')<input type="file" accept="image/*" multiple id="postFile"></label>' +
        '<button class="btn ghost small" data-act="post-url">' + F.icon('link') + ' ' + E(t('orUrl')) + '</button>' +
        '<button class="btn primary small" data-act="post-share">' + E(t('sharePost')) + '</button></div></div>';
    }
    if (!(u.posts || []).length) h += '<p class="muted">' + E(isMe ? t('noPosts') : t('noPostsOther')) + '</p>';
    const meMini = { id: u.id, name: u.name, username: u.username, avatar: u.avatar, frame: u.equipped ? u.equipped.frame : 'frame_default', gender: u.gender };
    (u.posts || []).forEach(p => {
      const likes = Array.isArray(p.likes) ? p.likes : [];
      const liked = likes.includes(F.me.id);
      const open = preview || (F.openComments && F.openComments.has(p.id));
      const cm = Array.isArray(p.comments) ? p.comments : [];
      const mediaList = Array.isArray(p.medias) && p.medias.length ? p.medias : (p.media ? [p.media] : []);
      const media = mediaList.map(src => {
        const isVideo = /^data:video|\.(mp4|webm)(\?|$)/i.test(src);
        return isVideo ? '<video src="' + E(src) + '" controls playsinline></video>' : '<img src="' + E(src) + '" alt="">';
      }).join('');
      h += '<article class="post" data-post="' + E(p.id) + '">' +
        '<header>' + F.avatar(meMini, 36) + '<div class="post-meta"><b>' + E(u.name) + '</b><span class="muted small">' + E(F.timeAgo(p.ts)) + '</span></div>' +
        (isMe ? '<button class="icon-btn" data-act="del-post" data-post="' + E(p.id) + '" title="' + E(t('delete')) + '">' + F.icon('trash') + '</button>' : '') + '</header>' +
        '<div class="post-media' + (mediaList.length > 1 ? ' multi' : '') + '">' + media + '</div>' +
        (p.caption ? '<p class="post-cap">' + F.linkify(p.caption) + '</p>' : '') +
        (preview
          ? '<div class="post-bar"><span class="pill-btn ' + (liked ? 'liked' : '') + '">' + (liked ? F.icon('heart') : F.icon('heart', 'off')) + ' ' + likes.length + '</span><span class="pill-btn">' + F.icon('messages') + ' ' + cm.length + '</span></div>'
          : '<div class="post-bar"><button class="pill-btn ' + (liked ? 'liked' : '') + '" data-act="like-post" data-post="' + E(p.id) + '">' + (liked ? F.icon('heart') : F.icon('heart', 'off')) + ' ' + likes.length + '</button>' +
            '<button class="pill-btn" data-act="comment-toggle" data-post="' + E(p.id) + '">' + F.icon('messages') + ' ' + cm.length + '</button></div>') +
        '<div class="comments ' + (open ? '' : 'hidden') + '">' +
        '<div class="comment-list">' + commentListHTML(cm) + '</div>' +
        (preview ? '' : '<div class="comment-input"><input class="cm-input" data-post="' + E(p.id) + '" maxlength="200" placeholder="' + E(t('commentPlaceholder')) + '"><button class="btn small primary" data-act="comment-send" data-post="' + E(p.id) + '">' + E(t('send')) + '</button></div>') +
        '</div></article>';
    });
    h += '</section></div>';

    root.innerHTML = h;
    bindProfile(root, u, rel, storyGroup);
  }

  function commentHTML(c) {
    return '<div class="comment">' + F.avatar({ name: c.name, avatar: c.avatar }, 24) + '<div><b>' + E(c.name) + '</b> <span class="muted small">' + E(F.timeAgo(c.ts)) + '</span><div>' + F.linkify(c.text) + '</div></div></div>';
  }
  function commentListHTML(comments) {
    if (!comments || !comments.length) return '<p class="muted small comment-empty">' + E(t('noComments')) + '</p>';
    return comments.map(commentHTML).join('');
  }

  function bindProfile(root, u, rel, storyGroup) {
    const isMe = rel.isMe;
    const reload = () => { if (isMe) return F.refreshMe().then(() => F.views.profile()); F.views.profile(); };

    const fileInput = root.querySelector('#postFile');
    if (fileInput) fileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      if (!Array.isArray(F.postMedias)) F.postMedias = [];
      F.postMediaLoading = true;
      try {
        for (const f of files) {
          if (F.postMedias.length >= 10) break;
          const src = await F.readImage(f, 1000);
          F.postMedias.push(src);
          refreshPostPreview(root);
        }
      } catch (err) { F.toastErr(typeof err === 'string' ? err : 'BAD_IMAGE'); }
      F.postMediaLoading = false;
      refreshPostPreview(root);
    });

    F.viewClick(root, async (e) => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'back-to-room') { if (F.leaveProfileToRoom) F.leaveProfileToRoom(); return; }
      const id = el.dataset.id || el.dataset.post;
      try {
        if (act === 'view') { F.openUserProfile(id); return; }
        if (act === 'preview-profile') { F.profilePreview = true; F.views.profile(); return; }
        if (act === 'preview-exit') { F.profilePreview = false; F.views.profile(); return; }
        if (act === 'open-guestbook') { F.openGuestbook(u, rel); return; }
        if (act === 'watch-story') { if (storyGroup && F.openStoryViewer) F.openStoryViewer([storyGroup], 0, 0); return; }
        if (act === 'open-club') { if (F.openClub) F.openClub(id); return; }
        if (act === 'edit') { openEditProfile(root, u); return; }
        if (act === 'change-username') { openChangeUsername(); return; }
        if (act === 'new-post') {
          F.closeModal();
          const ta = root.querySelector('#postCaption');
          if (ta) { ta.scrollIntoView({ behavior: 'smooth', block: 'center' }); ta.focus(); }
          return;
        }
        if (act === 'like') {
          const r = await F.api('/like/' + u.id, 'POST');
          if (!r.ok) return F.toastErr(r.error);
          F.views.profile();
          return;
        }
        if (act === 'equip-badge') {
          const r = await F.api('/equip', 'POST', { slot: 'badge', itemId: id });
          if (!r.ok) return F.toastErr(r.error);
          if (r.data.user) F.setMe(r.data.user);
          F.views.profile();
          return;
        }
        if (act === 'unequip-badge') {
          const r = await F.api('/equip', 'POST', { slot: 'badge', itemId: '' });
          if (!r.ok) return F.toastErr(r.error);
          if (r.data.user) F.setMe(r.data.user);
          F.views.profile();
          return;
        }
        if (act === 'add-friend') {
          const r = await F.api('/friends/request', 'POST', { userId: u.id });
          if (!r.ok) return F.toastErr(r.error);
          F.toast(r.data.friends ? t('n_friendaccept', { name: u.name }) : t('requested'), 'ok');
          F.views.profile();
          return;
        }
        if (act === 'accept-friend' || act === 'reject-friend') {
          const r = await F.api('/friends/respond', 'POST', { fromId: u.id, accept: act === 'accept-friend' });
          if (!r.ok) return F.toastErr(r.error);
          if (r.data.user) F.setMe(r.data.user);
          F.toast(t('saved'), 'ok');
          F.views.profile();
          return;
        }
        if (act === 'remove-friend') {
          if (!(await F.confirm(t('removeFriend'), t('removeFriendConfirm', { name: u.name }), t('remove'), true))) return;
          const r = await F.api('/friends/remove', 'POST', { userId: u.id });
          if (!r.ok) return F.toastErr(r.error);
          F.views.profile();
          return;
        }
        if (act === 'block') {
          if (!(await F.confirm(t('block'), t('blockConfirm', { name: u.name }), t('block'), true))) return;
          const r = await F.api('/block', 'POST', { userId: u.id });
          if (!r.ok) return F.toastErr(r.error);
          F.views.profile();
          return;
        }
        if (act === 'unblock') {
          const r = await F.api('/unblock', 'POST', { userId: u.id });
          if (!r.ok) return F.toastErr(r.error);
          F.views.profile();
          return;
        }
        if (act === 'report') { openReport(u); return; }
        if (act === 'message') {
          const r = await F.api('/conversations', 'POST', { type: 'dm', userId: u.id });
          if (!r.ok) return F.toastErr(r.error);
          F.activeConv = r.data.conversation.id;
          F.showView('messages', { keepConv: true });
          return;
        }
        if (act === 'gift') { openGiftModal(u, { onDone: reload }); return; }
        if (act === 'send-gift') {
          const gid = el.dataset.gift;
          const res = await F.api('/gift', 'POST', { to: u.id, giftId: gid });
          if (!res.ok) return F.toastErr(res.error);
          if (res.data.user) F.setMe(res.data.user);
          const g = F.giftItem(gid);
          if (g) F.giftAnim(F.miniMe(), g, { name: u.name });
          F.toast(t('giftSent'), 'ok');
          reload();
          return;
        }
        if (act === 'marry') { openRingModal(u, reload); return; }
        if (act === 'divorce') {
          const p = F.userNameCache && F.userNameCache[id];
          if (!(await F.confirm(t('divorce'), t('divorceConfirm', { name: p || '' }), t('divorce'), true))) return;
          const r = await F.api('/divorce', 'POST', { partnerId: id });
          if (!r.ok) return F.toastErr(r.error);
          await F.refreshMe();
          F.views.profile();
          return;
        }
        if (act === 'unlock-slot') {
          const r = await F.api('/shop/buy', 'POST', { itemId: 'upgrade_marriage_slot' });
          if (!r.ok) return F.toastErr(r.error);
          F.toast(t('unlockSuccess'), 'ok');
          await F.refreshMe();
          F.views.profile();
          return;
        }
        if (act === 'add-best') { openBestPicker(root); return; }
        if (act === 'add-best-one' || act === 'remove-best') {
          const r = await F.api('/bestfriend', 'POST', { userId: id, add: act === 'add-best-one' });
          if (!r.ok) return F.toastErr(r.error);
          await F.refreshMe();
          F.views.profile();
          return;
        }
        if (act === 'music-toggle') {
          if (F.music.isPlaying(u.music)) F.music.stop(); else F.music.play(u.music);
          F.views.profile();
          return;
        }
        if (act === 'post-remove-media') {
          const idx = Number(el.dataset.i);
          if (Array.isArray(F.postMedias) && idx >= 0) { F.postMedias.splice(idx, 1); refreshPostPreview(root); }
          return;
        }
        if (act === 'post-url') {
          const url = await F.prompt(t('orUrl'), 'https://...', '');
          if (url === null) return;
          const clean = url.trim();
          if (!clean) return;
          if (!Array.isArray(F.postMedias)) F.postMedias = [];
          if (F.postMedias.length >= 10) return;
          F.postMedias.push(clean);
          refreshPostPreview(root);
          return;
        }
        if (act === 'post-share') {
          if (F.postBusy) return;
          if (F.postMediaLoading) return F.toast(t('postPreparing'));
          if (!Array.isArray(F.postMedias) || !F.postMedias.length) return F.toastErr('NO_MEDIA');
          const cap = (root.querySelector('#postCaption') || {}).value || '';
          F.postBusy = true;
          el.disabled = true;
          el.textContent = t('postSending');
          let r;
          try {
            r = await F.api('/posts', 'POST', { media: F.postMedias.slice(), caption: cap });
          } finally {
            F.postBusy = false;
            el.disabled = false;
            el.textContent = t('sharePost');
          }
          if (!r.ok) return F.toastErr(r.error);
          F.postMedias = [];
          refreshPostPreview(root);
          const ta = root.querySelector('#postCaption');
          if (ta) ta.value = '';
          F.toast(t('saved'), 'ok');
          reload();
          return;
        }
        if (act === 'del-post') {
          if (!(await F.confirm(t('delete'), t('confirmDeletePost'), t('delete'), true))) return;
          const r = await F.api('/posts/' + id, 'DELETE');
          if (!r.ok) return F.toastErr(r.error);
          reload();
          return;
        }
        if (act === 'like-post') {
          const r = await F.api('/posts/' + id + '/like', 'POST', { ownerId: u.id });
          if (!r.ok) return F.toastErr(r.error);
          reload();
          return;
        }
        if (act === 'comment-toggle') {
          F.openComments = F.openComments || new Set();
          const postEl = el.closest('.post');
          const box = postEl && postEl.querySelector('.comments');
          if (F.openComments.has(id)) { F.openComments.delete(id); if (box) box.classList.add('hidden'); }
          else { F.openComments.add(id); if (box) box.classList.remove('hidden'); }
          return;
        }
        if (act === 'comment-send') {
          const postEl = el.closest('.post');
          const inp = root.querySelector('.cm-input[data-post="' + id + '"]');
          const text = inp ? inp.value.trim() : '';
          if (!text) return;
          const r = await F.api('/posts/' + id + '/comment', 'POST', { ownerId: u.id, text });
          if (!r.ok) return F.toastErr(r.error);
          const comments = (r.data && r.data.comments) || [];
          const list = postEl && postEl.querySelector('.comment-list');
          if (list) list.innerHTML = commentListHTML(comments);
          const btn = postEl && postEl.querySelector('[data-act="comment-toggle"]');
          if (btn) btn.innerHTML = F.icon('messages') + ' ' + comments.length;
          if (inp) inp.value = '';
          return;
        }
      } catch (err) { F.toastErr(typeof err === 'string' ? err : 'BAD'); }
    });
  }

  /* ---------- Ziyaretçi defteri (profildeki kitap simgesi) ---------- */
  const GB_COLORS = ['#c9ccd6', '#ff8fb3', '#f5c542', '#9b7bff', '#5ecbff', '#7be08f', '#ff9d5c', '#e23a63'];
  function gbOrnament() {
    const half = '<path d="M118 62 C110 44 92 36 72 36 C54 36 38 42 22 38 C12 36 4 30 2 22"/>' +
      '<path d="M84 36 C74 24 58 18 42 20 C30 21 22 26 16 30"/>' +
      '<path d="M60 36 C50 46 38 50 26 48 C20 47 16 44 14 40"/>' +
      '<path d="M100 50 C92 54 82 56 74 54 C68 52 66 48 70 46"/>' +
      '<path d="M108 46 C100 42 94 44 92 50 C90 56 96 58 98 54"/>' +
      '<circle cx="14" cy="16" r="5"/><circle cx="26" cy="8" r="3"/><circle cx="44" cy="12" r="2.2"/>';
    return '<svg class="gb-orn __CLS__" viewBox="0 0 240 70" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">' +
      '<g>' + half + '</g><g transform="translate(240 0) scale(-1 1)">' + half + '</g>' +
      '<path d="M120 66 C115 48 118 30 120 12 C122 30 125 48 120 66 Z" fill="currentColor" stroke="none"/>' +
      '</svg>';
  }
  F.openGuestbook = (u, rel) => {
    rel = rel || {};
    const isOwner = !!rel.isMe && !F.profilePreview;
    const canWrite = !F.profilePreview && !rel.blockedByMe && !rel.blockedMe;
    let list = Array.isArray(F.profileGuestbook) ? F.profileGuestbook.slice() : [];
    let color = /^#[0-9a-fA-F]{6}$/.test(u.guestbookColor || '') ? u.guestbookColor : '#c9ccd6';

    const noteHTML = (e) => {
      const f = e.from || { name: '?', frame: 'frame_default' };
      const uname = f.username ? '@' + f.username : '';
      const replies = (e.replies || []).map(r => {
        const rf = r.from || { name: '?', frame: 'frame_default' };
        return '<div class="gb-reply">' + F.avatar(rf, 26) + '<div class="gb-reply-body"><a href="#" class="mention" data-gb-user="' + E(rf.id || '') + '">' + E(rf.name || rf.username || '?') + '</a>' +
          (rf.username ? ' <span class="muted small">@' + E(rf.username) + '</span>' : '') + ' <span class="muted small">' + E(F.timeAgo(r.ts)) + '</span>' +
          '<div class="gb-reply-text">' + F.linkify(r.text) + '</div></div></div>';
      }).join('');
      return '<div class="gb-note">' +
        '<div class="gb-note-head">' + F.avatar(f, 36) + '<div class="gb-note-meta"><a href="#" class="mention" data-gb-user="' + E(f.id || '') + '">' + E(f.name || f.username || '?') + '</a><span class="muted small">' + (uname ? E(uname) + ' • ' : '') + E(F.fmtDate(e.ts, true)) + '</span></div></div>' +
        '<p class="gb-note-text">' + F.linkify(e.text) + '</p>' +
        '<div class="gb-note-bar"><button type="button" class="pill-btn ' + (e.likedByMe ? 'liked' : '') + '" data-gb-like="' + E(e.id) + '">' + (e.likedByMe ? F.icon('heart') : F.icon('heart', 'off')) + ' ' + (e.likes || 0) + '</button>' +
        (canWrite ? '<button type="button" class="pill-btn" data-gb-replytoggle="' + E(e.id) + '">' + F.icon('messages') + ' ' + E(t('guestbookReply')) + '</button>' : '') + '</div>' +
        (replies ? '<div class="gb-replies">' + replies + '</div>' : '') +
        (canWrite ? '<div class="gb-reply-box hidden" data-gb-replybox="' + E(e.id) + '"><input class="gb-reply-input" maxlength="200" placeholder="' + E(t('guestbookReplyPlaceholder')) + '"><button type="button" class="btn tiny primary" data-gb-replysend="' + E(e.id) + '">' + E(t('send')) + '</button></div>' : '') +
        '</div>';
    };
    const bodyHTML = () => {
      let h = '';
      if (canWrite) h += '<div class="gb-form"><textarea id="gbText" rows="2" maxlength="200" placeholder="' + E(t('guestbookPlaceholder', { name: u.name })) + '"></textarea><button type="button" class="btn primary small" data-gb-send>' + F.icon('book') + ' ' + E(t('guestbookSend')) + '</button></div>';
      if (!list.length) h += '<p class="muted center gb-empty">' + E(t('guestbookEmpty')) + '</p>';
      h += list.map(noteHTML).join('');
      return h;
    };

    const m = F.modal(
      '<div class="gb-wrap" id="gbWrap" style="--gbc:' + color + '">' +
      '<div class="gb-frame" aria-hidden="true"></div>' +
      gbOrnament().replace('__CLS__', 'gb-orn-top') + gbOrnament().replace('__CLS__', 'gb-orn-bottom') +
      '<div class="gb-inner">' +
      '<div class="gb-head"><h3>' + F.icon('book') + ' <span>' + E(t('guestbookTitle')) + '</span> <span class="muted small" id="gbCount">' + list.length + '</span></h3>' +
      '<button type="button" class="icon-btn gb-close" data-gb-close title="' + E(t('close')) + '">' + F.icon('cross') + '</button></div>' +
      (isOwner ? '<div class="gb-colors"><span class="muted small">' + E(t('guestbookColor')) + '</span>' +
        GB_COLORS.map(c => '<button type="button" class="gb-color ' + (c.toLowerCase() === color.toLowerCase() ? 'active' : '') + '" data-gb-color="' + c + '" style="background:' + c + '"></button>').join('') +
        '<input type="color" class="gb-color-input" id="gbColorInput" value="' + color + '" title="' + E(t('guestbookColor')) + '"></div>' : '') +
      '<div id="gbBody">' + bodyHTML() + '</div>' +
      '</div></div>', { cls: 'gb-modal' }
    );

    const updateList = (gb) => {
      if (Array.isArray(gb)) { list = gb; F.profileGuestbook = gb; }
      const b = m.querySelector('#gbBody'); if (b) b.innerHTML = bodyHTML();
      const cnt = m.querySelector('#gbCount'); if (cnt) cnt.textContent = list.length;
      const bc = document.querySelector('.gb-book-count'); if (bc) bc.textContent = list.length;
    };
    const saveColor = async (c) => {
      if (!/^#[0-9a-fA-F]{6}$/.test(c || '')) return;
      const r = await F.api('/profile', 'PATCH', { guestbookColor: c });
      if (!r.ok) return F.toastErr(r.error);
      color = c; u.guestbookColor = c;
      const w = m.querySelector('#gbWrap'); if (w) w.style.setProperty('--gbc', c);
      m.querySelectorAll('[data-gb-color]').forEach(x => x.classList.toggle('active', x.dataset.gbColor.toLowerCase() === c.toLowerCase()));
      const ci = m.querySelector('#gbColorInput'); if (ci) ci.value = c;
      if (r.data && r.data.user) F.setMe(r.data.user);
      F.toast(t('saved'), 'ok');
    };

    m.addEventListener('click', async (ev) => {
      try {
        if (ev.target.closest('[data-gb-close]')) return F.closeModal();
        const col = ev.target.closest('[data-gb-color]');
        if (col) return saveColor(col.dataset.gbColor);
        const gu = ev.target.closest('[data-gb-user]');
        if (gu) { if (!gu.dataset.gbUser) return; F.closeModal(); F.openUserProfile(gu.dataset.gbUser); return; }
        const lk = ev.target.closest('[data-gb-like]');
        if (lk) {
          const r = await F.api('/guestbook/' + lk.dataset.gbLike + '/like', 'POST', { ownerId: u.id });
          if (!r.ok) return F.toastErr(r.error);
          return updateList(r.data.guestbook);
        }
        const rt = ev.target.closest('[data-gb-replytoggle]');
        if (rt) {
          const box = m.querySelector('[data-gb-replybox="' + rt.dataset.gbReplytoggle + '"]');
          if (box) { box.classList.toggle('hidden'); if (!box.classList.contains('hidden')) { const inp = box.querySelector('input'); if (inp) inp.focus(); } }
          return;
        }
        const rs = ev.target.closest('[data-gb-replysend]');
        if (rs) {
          if (rs.disabled) return;
          const box = m.querySelector('[data-gb-replybox="' + rs.dataset.gbReplysend + '"]');
          const inp = box && box.querySelector('input');
          const text = inp ? inp.value.trim() : '';
          if (!text) return;
          rs.disabled = true;
          const r = await F.api('/guestbook/' + rs.dataset.gbReplysend + '/reply', 'POST', { ownerId: u.id, text });
          rs.disabled = false;
          if (!r.ok) return F.toastErr(r.error);
          F.toast(t('guestbookReplySent'), 'ok');
          return updateList(r.data.guestbook);
        }
        const send = ev.target.closest('[data-gb-send]');
        if (send) {
          if (send.disabled) return;
          const ta = m.querySelector('#gbText');
          const text = ta ? ta.value.trim() : '';
          if (!text) return;
          send.disabled = true;
          const r = await F.api('/guestbook/' + u.id, 'POST', { text });
          send.disabled = false;
          if (!r.ok) return F.toastErr(r.error);
          F.toast(t('guestbookNoteSent'), 'ok');
          return updateList(r.data.guestbook);
        }
      } catch (err) { F.toastErr(typeof err === 'string' ? err : 'BAD'); }
    });
    m.addEventListener('change', (ev) => {
      if (ev.target && ev.target.id === 'gbColorInput') saveColor(ev.target.value);
    });
  };

  function openEditProfile(root, u) {
    const tracks = (F.catalog && F.catalog.tracks) || [];
    let avatar = u.avatar || '', banner = u.banner || '';
    const m = F.modal(
      '<h3>' + F.icon('edit') + ' ' + E(t('editProfile')) + '</h3>' +
      '<label class="field"><span>' + E(t('displayNameLabel')) + '</span><input id="epName" maxlength="24" value="' + E(u.name) + '"></label>' +
      '<label class="field"><span>' + E(t('bio')) + '</span><textarea id="epBio" rows="3" maxlength="300">' + E(u.bio) + '</textarea></label>' +
      '<div class="field"><span>' + E(t('avatarUrl')) + ' (GIF ' + E(t('gifSupported')) + ')</span>' +
      '<div class="upload-row"><label class="btn ghost small file-btn">' + F.icon('camera') + ' ' + E(t('upload')) + '<input type="file" accept="image/*" id="epAvatarFile"></label>' +
      '<input id="epAvatarUrl" placeholder="' + E(t('orUrl')) + '" value="' + E(u.avatar && !u.avatar.startsWith('data:') ? u.avatar : '') + '"></div>' +
      '<div class="upload-preview" id="epAvatarPv">' + F.avatar({ name: u.name, avatar: u.avatar, frame: u.equipped.frame, gender: u.gender }, 64) + '</div></div>' +
      '<div class="field"><span>' + E(t('banner')) + ' (GIF ' + E(t('gifSupported')) + ')</span>' +
      '<div class="upload-row"><label class="btn ghost small file-btn">' + F.icon('image') + ' ' + E(t('upload')) + '<input type="file" accept="image/*" id="epBannerFile"></label>' +
      '<input id="epBannerUrl" placeholder="' + E(t('orUrl')) + '" value="' + E(u.banner && !u.banner.startsWith('data:') ? u.banner : '') + '"></div>' +
      '<div class="upload-preview banner-pv" id="epBannerPv">' + (u.banner ? '<img src="' + E(u.banner) + '">' : '') + '</div></div>' +
      '<label class="field"><span>' + F.icon('music') + ' ' + E(t('music')) + '</span><select id="epMusic"><option value="">' + E(t('noMusic')) + '</option>' +
      tracks.map(tr => '<option value="' + E(tr.id) + '" ' + (u.music === tr.id ? 'selected' : '') + '>' + E(lname(tr.name)) + '</option>').join('') + '</select></label>' +
      '<div class="row end gap"><button class="btn ghost" data-ep="cancel">' + E(t('cancel')) + '</button><button class="btn primary" data-ep="save">' + E(t('save')) + '</button></div>'
    );
    const pvA = m.querySelector('#epAvatarPv'), pvB = m.querySelector('#epBannerPv');
    const redraw = () => {
      pvA.innerHTML = F.avatar({ name: u.name, avatar, frame: u.equipped.frame, gender: u.gender }, 64);
      pvB.innerHTML = banner ? '<img src="' + E(banner) + '">' : '';
    };
    m.querySelector('#epAvatarFile').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { avatar = await F.readImage(f, 512); redraw(); } catch (err) { F.toastErr(err); }
    });
    m.querySelector('#epBannerFile').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { banner = await F.readImage(f, 1200); redraw(); } catch (err) { F.toastErr(err); }
    });
    m.querySelector('#epAvatarUrl').addEventListener('change', (e) => { avatar = e.target.value.trim(); redraw(); });
    m.querySelector('#epBannerUrl').addEventListener('change', (e) => { banner = e.target.value.trim(); redraw(); });
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ep]');
      if (!b) return;
      if (b.dataset.ep === 'cancel') return F.closeModal();
      const body = {
        name: m.querySelector('#epName').value.trim(),
        bio: m.querySelector('#epBio').value,
        avatar, banner,
        music: m.querySelector('#epMusic').value
      };
      const r = await F.api('/profile', 'PATCH', body);
      if (!r.ok) return F.toastErr(r.error);
      F.setMe(r.data.user);
      F.closeModal();
      F.toast(t('saved'), 'ok');
      F.views.profile();
    });
  }

  async function openChangeUsername() {
    const u = F.me;
    const freeLeft = Math.max(0, 2 - (u.usernameFreeUsed || 0));
    const info = freeLeft > 0 ? t('usernameFreeLeft', { n: freeLeft }) : t('usernameCost');
    const m = F.modal(
      '<h3>@ ' + E(t('changeUsername')) + '</h3>' +
      '<div class="badge ' + (freeLeft > 0 ? 'on' : '') + '">' + E(info) + '</div>' +
      '<label class="field"><span>' + E(t('usernameLabel')) + '</span><input id="cuInput" maxlength="16" value="' + E(u.username) + '"></label>' +
      '<p class="muted small">' + E(t('usernameHint')) + '</p>' +
      '<div class="row end gap"><button class="btn ghost" data-cu="cancel">' + E(t('cancel')) + '</button><button class="btn primary" data-cu="save">' + E(t('save')) + '</button></div>'
    );
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-cu]');
      if (!b) return;
      if (b.dataset.cu === 'cancel') return F.closeModal();
      const r = await F.api('/username', 'POST', { username: m.querySelector('#cuInput').value.trim() });
      if (!r.ok) return F.toastErr(r.error);
      F.setMe(r.data.user);
      F.closeModal();
      F.toast(t('saved'), 'ok');
      F.views.profile();
    });
  }

  function openReport(u) {
    const m = F.modal(
      '<h3>' + F.icon('flag') + ' ' + E(t('report')) + ' — ' + E(u.name) + '</h3>' +
      '<label class="field"><span>' + E(t('reportReason')) + '</span><textarea id="rpText" rows="3" maxlength="300"></textarea></label>' +
      '<div class="row end gap"><button class="btn ghost" data-rp="cancel">' + E(t('cancel')) + '</button><button class="btn danger" data-rp="send">' + E(t('report')) + '</button></div>'
    );
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-rp]');
      if (!b) return;
      if (b.dataset.rp === 'cancel') return F.closeModal();
      const reason = m.querySelector('#rpText').value.trim();
      const r = await F.api('/report', 'POST', { userId: u.id, reason, context: 'profile' });
      if (!r.ok) return F.toastErr(r.error);
      F.closeModal();
      F.toast(t('reportSent'), 'ok');
    });
  }

  async function openBestPicker(root) {
    const map = await F.fetchUsers(F.me.friends.map(f => f.userId));
    const bestIds = new Set(F.me.bestFriends.map(b => b.userId));
    const list = F.me.friends.filter(f => !bestIds.has(f.userId));
    const m = F.modal(
      '<h3>' + F.icon('fame') + ' ' + E(t('bestAdd')) + '</h3>' +
      (list.length ? '<div class="cards-list">' + list.map(f => {
        const p = map[f.userId];
        return personCard(p, E(t('friendSince', { n: F.dayCount(f.since) })), '<button class="btn small primary" data-bf="' + E(f.userId) + '">' + E(t('add')) + '</button>');
      }).join('') + '</div>' : '<p class="muted">' + E(t('noFriendsToPick')) + '</p>') +
      '<div class="row end"><button class="btn ghost" data-close>' + E(t('close')) + '</button></div>'
    );
    m.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      const b = e.target.closest('[data-bf]');
      if (!b) return;
      const r = await F.api('/bestfriend', 'POST', { userId: b.dataset.bf, add: true });
      if (!r.ok) return F.toastErr(r.error);
      F.closeModal();
      await F.refreshMe();
      F.views.profile();
    });
  }

  F.openGiftModal = (toUser, opts) => {
    opts = opts || {};
    const gifts = (F.catalog && F.catalog.gifts) || [];
    const m = F.modal(
      '<h3>' + F.icon('gift') + ' ' + E(t('gift')) + ' — ' + E(toUser.name) + '</h3>' +
      '<p class="muted small">' + F.icon('diamond') + ' ' + F.fmt(F.me.diamonds) + '</p>' +
      '<div class="gift-grid">' + gifts.map(g =>
        '<button class="gift-item ' + (F.me.diamonds < g.price ? 'poor' : '') + '" data-gift="' + E(g.id) + '">' +
        '<span class="gi">' + F.icon(g.icon) + '</span><span>' + E(lname(g.name)) + '</span>' +
        '<span class="price">' + F.icon('diamond') + ' ' + g.price + '</span><span class="muted small">+' + g.fame + ' ' + F.icon('fame') + '</span></button>').join('') + '</div>' +
      '<div class="row end"><button class="btn ghost" data-close>' + E(t('close')) + '</button></div>'
    );
    m.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      const b = e.target.closest('[data-gift]');
      if (!b) return;
      const res = await F.api('/gift', 'POST', { to: toUser.id, giftId: b.dataset.gift });
      if (!res.ok) return F.toastErr(res.error);
      F.closeModal();
      if (res.data.user) F.setMe(res.data.user);
      const g = F.giftItem(b.dataset.gift);
      if (g) F.giftAnim(F.miniMe(), g, { name: toUser.name });
      F.toast(t('giftSent'), 'ok');
      if (opts.onDone) opts.onDone(res);
    });
  };

  F.openRingModal = (toUser, onDone) => {
    const rings = (F.me.inventory && F.me.inventory.rings) || [];
    if (!rings.length) {
      const m = F.modal('<h3>' + F.icon('ring') + ' ' + E(t('marry')) + '</h3><p class="muted">' + E(t('noRings')) + '</p>' +
        '<div class="row end gap"><button class="btn ghost" data-close>' + E(t('close')) + '</button><button class="btn primary" data-shop>' + E(t('goShop')) + '</button></div>');
      m.addEventListener('click', (e) => {
        if (e.target.closest('[data-close]')) F.closeModal();
        if (e.target.closest('[data-shop]')) { F.closeModal(); F.showView('shop'); F.shopFilter = 'ring'; }
      });
      return;
    }
    const counts = {};
    rings.forEach(r => { counts[r] = (counts[r] || 0) + 1; });
    const items = Object.keys(counts).map(id => F.item(id)).filter(Boolean);
    const m = F.modal(
      '<h3>' + F.icon('ring') + ' ' + E(t('propose')) + ' — ' + E(toUser.name) + '</h3>' +
      '<div class="ring-list">' + items.map(r =>
        '<button class="ring-item" data-ring="' + E(r.id) + '"><span class="ri">' + F.ringStars(r.id) + '</span>' +
        '<span><b>' + E(lname(r.name)) + '</b><br><span class="muted small">' + E(lname(r.desc)) + (counts[r.id] > 1 ? ' ×' + counts[r.id] : '') + '</span></span></button>').join('') + '</div>' +
      '<div class="row end"><button class="btn ghost" data-close>' + E(t('close')) + '</button></div>'
    );
    m.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      const b = e.target.closest('[data-ring]');
      if (!b) return;
      const res = await F.api('/marry', 'POST', { userId: toUser.id, ringId: b.dataset.ring });
      if (!res.ok) return F.toastErr(res.error);
      F.closeModal();
      F.toast(t('proposalSent'), 'ok');
      await F.refreshMe();
      if (onDone) onDone();
    });
  };

  /* Evlenme teklifi (socket bildirimi) */
  F.showProposal = (p) => {
    const m = F.modal(
      '<h3>' + F.icon('ring') + ' ' + E(t('proposalTitle')) + '</h3>' +
      '<div class="row center gap">' + F.avatar(p.from, 72) + '<span class="big-ring">' + F.ringStars(p.ringId) + '</span></div>' +
      '<p class="center">' + E(t('proposalText', { name: p.from.name, ring: F.ringName(p.ringId) })) + '</p>' +
      '<div class="row center gap"><button class="btn ghost" data-pr="no">' + E(t('rejectMarriage')) + '</button><button class="btn primary" data-pr="yes">' + E(t('acceptMarriage')) + '</button></div>',
      { dismiss: false }
    );
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pr]');
      if (!b) return;
      const res = await F.api('/marriage/respond', 'POST', { proposalId: p.proposalId, accept: b.dataset.pr === 'yes' });
      F.closeModal();
      if (res.ok && res.data.user) F.setMe(res.data.user);
      if (!res.ok) F.toastErr(res.error);
      else if (res.data.accepted) F.toast(t('married', { a: p.from.name, b: F.me.name }), 'ok');
      if (F.view === 'profile') F.views.profile();
    });
  };

  /* ============================ ARKADAŞLAR ============================ */
  F.views.friends = async () => {
    const root = $('#view');
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    const reqIds = F.me.friendReqs.map(r => r.fromId);
    const map = await F.fetchUsers([...F.me.friends.map(f => f.userId), ...reqIds, ...F.me.blocked]);
    F.userNameCache = {};
    Object.values(map).forEach(p => { F.userNameCache[p.id] = p.name; });
    const now = Date.now();
    let h = '<div class="page"><h2>' + F.icon('friends', 'h-ic') + '<span>' + E(t('nav_friends')) + '</span></h2>';

    h += '<section class="card"><h3>' + F.icon('search') + ' ' + E(t('addFriends')) + '</h3>' +
      '<div class="row gap"><input id="frSearch" placeholder="' + E(t('searchUsers')) + '" maxlength="24"><button class="btn primary" id="frSearchBtn">' + E(t('search')) + '</button></div>' +
      '<div id="frResults" class="cards-list"></div></section>';

    const friendOpts = (F.me.friends || []).map(f => {
      const p = map[f.userId] || { id: f.userId, name: F.userNameCache[f.userId] || '?' };
      return '<option value="' + E(f.userId) + '">' + E(p.name || '?') + '</option>';
    }).join('');
    h += '<section class="card"><h3>' + F.icon('edit') + ' ' + E(t('notesTitle')) + '</h3>' +
      '<div class="row gap wrap"><input id="noteText" placeholder="' + E(t('notePlaceholder')) + '" maxlength="120" style="flex:1"><select id="noteTag"><option value="">' + E(t('noteTagNone')) + '</option>' + friendOpts + '</select><button class="btn primary" id="noteSend">' + E(t('noteSend')) + '</button></div>' +
      '<div id="notesList" class="cards-list mt-8"></div></section>';

    if (F.me.friendReqs.length) {
      h += '<section class="card"><h3>' + F.icon('mail') + ' ' + E(t('requests')) + ' <span class="muted small">' + F.me.friendReqs.length + '</span></h3><div class="cards-list">';
      F.me.friendReqs.forEach(r => {
        h += personCard(map[r.fromId], E(F.timeAgo(r.ts)), '<button class="btn small primary" data-fr="accept" data-id="' + E(r.fromId) + '">' + E(t('accept')) + '</button><button class="btn small ghost" data-fr="reject" data-id="' + E(r.fromId) + '">' + E(t('reject')) + '</button>', 'view', r.fromId);
      });
      h += '</div></section>';
    }

    const bestIds = new Set(F.me.bestFriends.map(b => b.userId));
    const friends = [...F.me.friends].sort((a, b) => a.since - b.since);
    h += '<section class="card"><h3>' + F.icon('heart') + ' ' + E(t('friendsList')) + ' <span class="muted small">' + friends.length + '</span></h3><div class="cards-list">';
    if (!friends.length) h += '<p class="muted">' + E(t('noFriends')) + '</p>';
    friends.forEach(f => {
      const p = map[f.userId];
      const days = F.dayCount(f.since, now);
      const act = '<div class="card-actions">' +
        '<button class="btn small ghost" data-fr="message" data-id="' + E(f.userId) + '">' + F.icon('messages') + '</button>' +
        '<button class="btn small ghost" data-fr="best" data-id="' + E(f.userId) + '">' + (bestIds.has(f.userId) ? F.icon('fame') : F.icon('fame', 'off')) + '</button>' +
        '<button class="btn small ghost" data-fr="remove" data-id="' + E(f.userId) + '">' + F.icon('minus') + '</button>' +
        '<button class="btn small ghost" data-fr="block" data-id="' + E(f.userId) + '">' + F.icon('ban') + '</button>' +
        '<button class="btn small ghost" data-fr="report" data-id="' + E(f.userId) + '">' + F.icon('flag') + '</button></div>';
      h += personCard(p, E(t('friendSince', { n: days })) + (bestIds.has(f.userId) ? ' • ' + F.icon('fame') + E(t('bestFriends')) : ''), act, 'view', f.userId);
    });
    h += '</div></section>';

    if ((F.me.blocked || []).length) {
      h += '<section class="card"><h3>' + F.icon('ban') + ' ' + E(t('blockedList')) + '</h3><div class="cards-list">';
      F.me.blocked.forEach(id => {
        h += personCard(map[id], '', '<button class="btn small ghost" data-fr="unblock" data-id="' + E(id) + '">' + E(t('unblock')) + '</button>');
      });
      h += '</div></section>';
    }
    h += '</div>';
    root.innerHTML = h;

    const search = async () => {
      const q = root.querySelector('#frSearch').value.trim();
      const box = root.querySelector('#frResults');
      if (q.length < 2) { box.innerHTML = '<p class="muted small">' + E(t('searchUsers')) + '</p>'; return; }
      box.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
      const r = await F.api('/users/search?q=' + encodeURIComponent(q));
      if (!r.ok) { box.innerHTML = ''; return; }
      if (!r.data.users.length) { box.innerHTML = '<p class="muted">' + E(t('userNotFound')) + '</p>'; return; }
      box.innerHTML = r.data.users.map(p => {
        let btn;
        if (p.isFriend) btn = '<button class="btn small ghost" data-fr="message" data-id="' + E(p.id) + '">' + F.icon('messages') + ' ' + E(t('message')) + '</button>';
        else if (p.incoming) btn = '<button class="btn small primary" data-fr="accept" data-id="' + E(p.id) + '">' + E(t('accept')) + '</button>';
        else if (p.outgoing) btn = '<button class="btn small ghost" disabled>' + E(t('requested')) + '</button>';
        else btn = '<button class="btn small primary" data-fr="add" data-id="' + E(p.id) + '">' + F.icon('plus') + ' ' + E(t('addFriend')) + '</button>';
        return personCard(p, '@' + E(p.username) + (F.isOnline(p) ? ' • <span class="dot on"></span>' : ''), btn, 'view', p.id);
      }).join('');
    };
    root.querySelector('#frSearchBtn').addEventListener('click', search);
    root.querySelector('#frSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });

    const renderNotes = async () => {
      const box = root.querySelector('#notesList');
      if (!box) return;
      const r = await F.api('/notes');
      if (!r.ok) { box.innerHTML = ''; return; }
      const list = r.data.notes || [];
      if (!list.length) { box.innerHTML = '<p class="muted small">' + E(t('noteEmpty')) + '</p>'; return; }
      box.innerHTML = list.map(n => {
        const a = n.author || { id: '', name: '?', frame: 'frame_default' };
        const tag = n.tag ? ' <span class="muted small">→ ' + E(n.tag.name || '?') + '</span>' : '';
        const liked = !!n.likedByMe;
        const del = (a.id === F.me.id) ? '<button class="btn small ghost" data-note-del="' + E(n.id) + '">' + E(t('delete')) + '</button>' : '';
        return '<div class="note-card">' +
          '<div class="row between center gap wrap"><div class="row gap center">' + F.avatar(a, 32) + '<b>' + E(a.name || '?') + '</b>' + tag + '</div><span class="muted small">' + E(F.timeAgo(n.ts)) + '</span></div>' +
          '<p class="note-text">' + F.linkify(n.text || '') + '</p>' +
          '<div class="row gap"><button type="button" class="pill-btn note-like ' + (liked ? 'liked' : '') + '" data-note-like="' + E(n.id) + '">' + (liked ? F.icon('heart') : F.icon('heart', 'off')) + ' <span>' + (n.likes || 0) + '</span></button>' + del + '</div>' +
        '</div>';
      }).join('');
    };
    const sendNote = async () => {
      const inp = root.querySelector('#noteText');
      const tagSel = root.querySelector('#noteTag');
      const text = inp ? inp.value.trim() : '';
      if (!text) return;
      const btn = root.querySelector('#noteSend');
      if (btn) btn.disabled = true;
      const res = await F.api('/notes', 'POST', { text, tag: tagSel ? (tagSel.value || '') : '' });
      if (btn) btn.disabled = false;
      if (!res.ok) return F.toastErr(res.error);
      if (inp) inp.value = '';
      if (tagSel) tagSel.value = '';
      F.toast(t('noteSent'), 'ok');
      renderNotes();
    };
    const noteSendBtn = root.querySelector('#noteSend');
    if (noteSendBtn) noteSendBtn.addEventListener('click', sendNote);
    const noteInput = root.querySelector('#noteText');
    if (noteInput) noteInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendNote(); });
    renderNotes();

    F.viewClick(root, async (e) => {
      const noteLike = e.target.closest('[data-note-like]');
      if (noteLike) {
        const res = await F.api('/notes/' + noteLike.dataset.noteLike + '/like', 'POST');
        if (!res.ok) return F.toastErr(res.error);
        renderNotes();
        return;
      }
      const noteDel = e.target.closest('[data-note-del]');
      if (noteDel) {
        const res = await F.api('/notes/' + noteDel.dataset.noteDel, 'DELETE');
        if (!res.ok) return F.toastErr(res.error);
        renderNotes();
        return;
      }
      const v = e.target.closest('[data-act="view"]');
      if (v && !e.target.closest('[data-fr]')) { F.openUserProfile(v.dataset.id); return; }
      const el = e.target.closest('[data-fr]');
      if (!el) return;
      const act = el.dataset.fr, id = el.dataset.id;
      const p = map[id] || { id, name: (F.userNameCache && F.userNameCache[id]) || (await F.fetchUsers([id]))[id]?.name || '' };
      try {
        if (act === 'add' || act === 'accept' || act === 'reject') {
          const r = act === 'add'
            ? await F.api('/friends/request', 'POST', { userId: id })
            : await F.api('/friends/respond', 'POST', { fromId: id, accept: act === 'accept' });
          if (!r.ok) return F.toastErr(r.error);
          await F.refreshMe();
          F.toast(t('saved'), 'ok');
          F.views.friends();
          return;
        }
        if (act === 'message') {
          const r = await F.api('/conversations', 'POST', { type: 'dm', userId: id });
          if (!r.ok) return F.toastErr(r.error);
          F.activeConv = r.data.conversation.id;
          F.showView('messages', { keepConv: true });
          return;
        }
        if (act === 'best') {
          const has = F.me.bestFriends.some(b => b.userId === id);
          const r = await F.api('/bestfriend', 'POST', { userId: id, add: !has });
          if (!r.ok) return F.toastErr(r.error);
          if (r.data.user) F.setMe(r.data.user);
          F.views.friends();
          return;
        }
        if (act === 'remove') {
          if (!(await F.confirm(t('removeFriend'), t('removeFriendConfirm', { name: p.name || '' }), t('remove'), true))) return;
          const r = await F.api('/friends/remove', 'POST', { userId: id });
          if (!r.ok) return F.toastErr(r.error);
          await F.refreshMe();
          F.views.friends();
          return;
        }
        if (act === 'block') {
          if (!(await F.confirm(t('block'), t('blockConfirm', { name: p.name || '' }), t('block'), true))) return;
          const r = await F.api('/block', 'POST', { userId: id });
          if (!r.ok) return F.toastErr(r.error);
          await F.refreshMe();
          F.views.friends();
          return;
        }
        if (act === 'unblock') {
          const r = await F.api('/unblock', 'POST', { userId: id });
          if (!r.ok) return F.toastErr(r.error);
          await F.refreshMe();
          F.views.friends();
          return;
        }
        if (act === 'report') { openReport({ id, name: p.name || '' }); return; }
      } catch (err) { F.toastErr(typeof err === 'string' ? err : 'BAD'); }
    });
  };

  /* ============================ MESAJLAR ============================ */
  F.views.messages = async () => {
    const root = $('#view');
    if (F.activeConv) { await renderChat(root); return; }
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    const r = await F.api('/conversations');
    if (!r.ok) { root.innerHTML = '<div class="empty">' + E(F.err(r.error)) + '</div>'; return; }
    const convs = r.data.conversations || [];
    F.unread = convs.reduce((s, c) => s + (c.unread || 0), 0);
    F.updateBadges();

    let h = '<div class="page"><div class="row between wrap"><h2>' + F.icon('messages', 'h-ic') + '<span>' + E(t('conversations')) + '</span></h2>' +
      '<div class="row gap"><button class="btn ghost small" id="newChatBtn">' + F.icon('plus') + ' ' + E(t('newChat')) + '</button>' +
      '<button class="btn ghost small" id="newGroupBtn">' + F.icon('friends') + ' ' + E(t('newGroup')) + '</button></div></div>';
    if (!convs.length) h += '<div class="card empty">' + E(t('noConversations')) + '</div>';
    h += '<div class="conv-list">';
    convs.forEach(c => {
      const other = c.type === 'dm' ? c.members.find(id => id !== F.me.id) : null;
      h += '<div class="card conv-item" data-conv="' + E(c.id) + '">' +
        (c.type === 'group'
          ? '<div class="group-av">' + (c.avatar ? '<img src="' + E(c.avatar) + '">' : F.icon('friends')) + '</div>'
          : F.avatar({ name: '?', avatar: '' }, 48)) +
        '<div class="conv-main"><div class="row between"><b>' + E(c.type === 'group' ? c.name : (c.last ? '' : '…')) + '</b>' +
        (c.last ? '<span class="muted small">' + E(F.timeAgo(c.last.ts)) + '</span>' : '') + '</div>' +
        '<div class="row between"><span class="muted small conv-preview">' + (c.last ? E(c.last.text) : E(t('startChat'))) + '</span>' +
        (c.unread ? '<span class="unread">' + c.unread + '</span>' : '') + '</div></div></div>';
    });
    h += '</div></div>';
    root.innerHTML = h;

    // DM isimlerini doldur
    const dmIds = convs.filter(c => c.type === 'dm').map(c => c.members.find(id => id !== F.me.id));
    if (dmIds.length) {
      const map = await F.fetchUsers(dmIds);
      convs.forEach(c => {
        if (c.type !== 'dm') return;
        const oid = c.members.find(id => id !== F.me.id);
        const p = map[oid] || { id: oid, name: '?', frame: 'frame_default' };
        const item = root.querySelector('.conv-item[data-conv="' + c.id + '"]');
        if (!item) return;
        item.querySelector('.av')?.replaceWith(htmlToEl(F.avatar(p, 48)));
        const b = item.querySelector('.conv-main b');
        if (b) b.textContent = p.name || '?';
        item.dataset.peer = oid;
      });
    }
    root.querySelectorAll('.conv-item').forEach(el => el.addEventListener('click', () => { F.activeConv = el.dataset.conv; F.views.messages(); }));
    root.querySelector('#newChatBtn').addEventListener('click', openNewChat);
    root.querySelector('#newGroupBtn').addEventListener('click', openNewGroup);
  };

  function htmlToEl(html) {
    const d = document.createElement('div');
    d.innerHTML = html.trim();
    return d.firstChild;
  }

  async function openNewChat() {
    const map = await F.fetchUsers(F.me.friends.map(f => f.userId));
    const m = F.modal('<h3>' + F.icon('messages') + ' ' + E(t('newChat')) + '</h3>' +
      ((F.me.friends || []).length ? '<div class="cards-list">' + F.me.friends.map(f =>
        personCard(map[f.userId], '@' + E((map[f.userId] || {}).username || ''), '<button class="btn small primary" data-nc="' + E(f.userId) + '">' + E(t('message')) + '</button>')).join('') + '</div>'
        : '<p class="muted">' + E(t('pickFriendFirst')) + '</p>') +
      '<div class="row end"><button class="btn ghost" data-close>' + E(t('close')) + '</button></div>');
    m.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      const b = e.target.closest('[data-nc]');
      if (!b) return;
      const r = await F.api('/conversations', 'POST', { type: 'dm', userId: b.dataset.nc });
      if (!r.ok) return F.toastErr(r.error);
      F.closeModal();
      F.activeConv = r.data.conversation.id;
      F.views.messages();
    });
  }

  async function openNewGroup() {
    const map = await F.fetchUsers(F.me.friends.map(f => f.userId));
    const friends = F.me.friends || [];
    const m = F.modal('<h3>' + F.icon('friends') + ' ' + E(t('newGroup')) + '</h3>' +
      '<label class="field"><span>' + E(t('groupName')) + '</span><input id="ngName" maxlength="40"></label>' +
      '<div class="muted small">' + E(t('chooseMembers')) + '</div>' +
      (friends.length ? '<div class="check-list">' + friends.map(f => {
        const p = map[f.userId] || { name: '?' };
        return '<label class="check-row"><input type="checkbox" value="' + E(f.userId) + '">' + F.avatar(p, 32) + '<span>' + E(p.name) + '</span></label>';
      }).join('') + '</div>' : '<p class="muted">' + E(t('pickFriendFirst')) + '</p>') +
      '<div class="row end gap"><button class="btn ghost" data-close>' + E(t('cancel')) + '</button><button class="btn primary" id="ngCreate">' + E(t('createGroup')) + '</button></div>',
      { cls: 'modal-tall' });
    m.addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      if (!e.target.closest('#ngCreate')) return;
      const name = m.querySelector('#ngName').value.trim();
      const ids = F.$$('input[type=checkbox]:checked', m).map(x => x.value);
      const r = await F.api('/conversations', 'POST', { type: 'group', name, memberIds: ids });
      if (!r.ok) return F.toastErr(r.error);
      F.closeModal();
      F.activeConv = r.data.conversation.id;
      F.views.messages();
    });
  }

  async function renderChat(root) {
    const convId = F.activeConv;
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    const r = await F.api('/conversations/' + convId);
    if (!r.ok) { F.activeConv = null; F.views.messages(); return; }
    const c = r.data.conversation;
    F.activeConvData = c;
    const info = {};
    (c.memberInfo || []).forEach(m => { info[m.id] = m; });
    const flags = {};
    (c.memberFlags || []).forEach(f => { flags[f.id] = f; });
    const isGroup = c.type === 'group';
    const peer = isGroup ? null : info[c.members.find(id => id !== F.me.id)];
    const title = isGroup ? c.name : (peer ? peer.name : '?');
    const avatar = isGroup
      ? (c.avatar ? '<div class="group-av big"><img src="' + E(c.avatar) + '"></div>' : '<div class="group-av big">' + F.icon('friends') + '</div>')
      : F.avatar(peer || { name: '?' }, 46);

    let h = '<div class="chat-page"><div class="card chat-head">' +
      '<button class="btn ghost small" id="chatBack">←</button>' +
      (isGroup ? avatar : '<span class="chat-peer" data-peer="' + E(peer ? peer.id : '') + '" style="cursor:pointer">' + avatar + '</span>') +
      '<div class="chat-title"><b>' + (isGroup ? E(title) : '<span class="chat-peer" data-peer="' + E(peer ? peer.id : '') + '" style="cursor:pointer">' + E(title) + '</span>') + '</b>' + (isGroup ? '<span class="muted small">' + E(t('groupMembers', { n: c.members.length })) + '</span>' : '<span class="muted small">' + E(peer ? (F.isOnline(peer) ? '<span class="dot on"></span>' + t('online') : '') : '') + '</span>') + '</div>' +
      (isGroup ? '<button class="icon-btn" id="editGroupBtn" title="' + E(t('editGroup')) + '">' + F.icon('edit') + '</button>' : '') +
      '</div><div class="card chat-body"><div id="chatMsgs" class="chat-msgs"></div>' +
      '<div class="chat-input"><input id="chatInput" maxlength="2000" placeholder="' + E(t('typeMessage')) + '"><button class="btn primary" id="chatSend">' + E(t('send')) + '</button></div></div></div>';
    root.innerHTML = h;

    const draw = () => {
      const box = root.querySelector('#chatMsgs');
      if (!box) return;
      const mode = docMode;
      let mh = '';
      let lastOwnId = null;
      (c.messages || []).forEach(m => {
        const own = m.from === F.me.id;
        if (own) lastOwnId = m.id;
        const sender = info[m.from];
        let seenHtml = '';
        if (own) {
          const others = c.memberFlags.filter(f => f.id !== F.me.id && f.readReceipts !== false);
          const seen = others.length > 0 && others.every(f => m.readBy.includes(f.id));
          if (F.me && F.me.settings && F.me.settings.readReceipts === false) {
            seenHtml = '<span class="seen">' + E(t('sent')) + '</span>';
          } else {
            seenHtml = '<span class="seen ' + (seen ? 'ok' : '') + '">' + E(seen ? t('seen') : t('sent')) + '</span>';
          }
        }
        mh += '<div class="msg ' + (own ? 'own' : '') + '" data-mid="' + E(m.id) + '">' +
          (!own && isGroup ? F.avatar(sender || { name: '?' }, 28) : '') +
          '<div class="bubble">' + (!own && isGroup ? '<div class="msg-from">' + E(sender ? sender.name : '?') + '</div>' : '') +
          '<div class="msg-text">' + E(m.text).replace(/\n/g, '<br>') + '</div>' +
          '<div class="msg-meta"><span>' + E(new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) + '</span>' + seenHtml + '</div></div></div>';
      });
      box.innerHTML = mh;
      box.scrollTop = box.scrollHeight;
    };
    var docMode = true;
    draw();
    F.chatRedraw = { convId, draw: () => { c.messages = F.activeConvData?.messages || c.messages; draw(); } };

    const send = async () => {
      const inp = root.querySelector('#chatInput');
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      const res = await F.api('/conversations/' + convId + '/message', 'POST', { text });
      if (!res.ok) { F.toastErr(res.error); return; }
      if (res.data.user) F.setMe(res.data.user);
      await refreshChat(convId);
    };
    root.querySelector('#chatSend').addEventListener('click', send);
    root.querySelector('#chatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    root.querySelector('#chatBack').addEventListener('click', () => { F.activeConv = null; F.chatRedraw = null; F.views.messages(); });
    root.querySelectorAll('.chat-peer').forEach(el => el.addEventListener('click', () => {
      const pid = el.dataset.peer;
      if (!pid) return;
      F.closeModal();
      F.openUserProfile(pid);
    }));
    const eg = root.querySelector('#editGroupBtn');
    if (eg) eg.addEventListener('click', () => openEditGroup(c));
  }

  async function refreshChat(convId) {
    if (F.activeConv !== convId || F.view !== 'messages') return;
    const r = await F.api('/conversations/' + convId);
    if (!r.ok) return;
    F.activeConvData = r.data.conversation;
    if (F.chatRedraw && F.chatRedraw.convId === convId) F.chatRedraw.draw();
  }

  // Mesajları periyodik yenile
  setInterval(() => {
    if (document.hidden) return;
    if (F.view === 'messages' && F.activeConv && F.activeConvData) {
      const c = F.activeConvData;
      const unseen = (c.messages || []).some(m => m.from !== F.me.id && !(m.readBy || []).includes(F.me.id));
      if (unseen) refreshChat(F.activeConv);
    }
  }, 2500);
  F.refreshChat = refreshChat;

  async function openEditGroup(c) {
    let avatar = c.avatar || '';
    const m = F.modal(
      '<h3>' + F.icon('edit') + ' ' + E(t('editGroup')) + '</h3>' +
      '<label class="field"><span>' + E(t('groupName')) + '</span><input id="egName" maxlength="40" value="' + E(c.name) + '"></label>' +
      '<div class="field"><span>' + E(t('changePhoto')) + '</span>' +
      '<div class="upload-row"><label class="btn ghost small file-btn">' + F.icon('camera') + ' ' + E(t('upload')) + '<input type="file" accept="image/*" id="egFile"></label>' +
      '<input id="egUrl" placeholder="' + E(t('orUrl')) + '" value="' + E(c.avatar && !c.avatar.startsWith('data:') ? c.avatar : '') + '"></div>' +
      '<div class="upload-preview" id="egPv">' + (c.avatar ? '<img src="' + E(c.avatar) + '">' : '') + '</div></div>' +
      '<div class="row between gap"><button class="btn danger small" data-eg="leave">' + E(t('leaveGroup')) + '</button>' +
      '<span><button class="btn ghost" data-close>' + E(t('cancel')) + '</button> <button class="btn primary" data-eg="save">' + E(t('save')) + '</button></span></div>'
    );
    const pv = m.querySelector('#egPv');
    const redraw = () => { pv.innerHTML = avatar ? '<img src="' + E(avatar) + '">' : ''; };
    m.querySelector('#egFile').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { avatar = await F.readImage(f, 512); redraw(); } catch (err) { F.toastErr(err); }
    });
    m.querySelector('#egUrl').addEventListener('change', (e) => { avatar = e.target.value.trim(); redraw(); });
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-eg]');
      if (e.target.closest('[data-close]')) return F.closeModal();
      if (!b) return;
      if (b.dataset.eg === 'leave') {
        const r = await F.api('/conversations/' + c.id + '/leave', 'POST');
        if (!r.ok) return F.toastErr(r.error);
        F.closeModal(); F.activeConv = null; F.activeConvData = null; F.views.messages();
        return;
      }
      const r = await F.api('/conversations/' + c.id, 'PATCH', { name: m.querySelector('#egName').value.trim(), avatar });
      if (!r.ok) return F.toastErr(r.error);
      F.closeModal();
      F.views.messages();
    });
  }

  /* ============================ LİDERLİK ============================ */
  F.views.leaderboard = async () => {
    const root = $('#view');
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    const r = await F.api('/leaderboard');
    if (!r.ok) { root.innerHTML = '<div class="empty">' + E(F.err(r.error)) + '</div>'; return; }
    const d = r.data;
    const tab = F.lbTab || 'fame';
    const tabs = [['fame', 'fame', t('lbFame')], ['likes', 'heart', t('lbLikes')], ['sheriff', 'gun', t('lbSheriff')], ['killer', 'knife', t('lbKiller')], ['hero', 'shield', t('lbHero')], ['innocent', 'innocent', t('lbInnocent')], ['level', 'star', t('lbLevel')], ['marriages', 'ring', t('lbMarriages')], ['bestFriends', 'heart', t('lbBestFriends')], ['clubs', 'clubs', t('lbClubs')]];
    let h = '<div class="page"><h2>' + F.icon('leaderboard', 'h-ic') + '<span>' + E(t('nav_leaderboard')) + '</span></h2><div class="tabs">' +
      tabs.map(([k, ic, label]) => '<button class="tab ' + (tab === k ? 'active' : '') + '" data-lb="' + k + '">' + F.icon(ic) + ' ' + E(label) + '</button>').join('') + '</div>';
    h += '<div class="card lb-card">';
    const singleTabs = ['fame', 'likes', 'sheriff', 'killer', 'hero', 'innocent', 'level'];
    if (tab === 'clubs') {
      const list = d.clubs || [];
      if (!list.length) h += '<p class="muted center">' + E(t('noData')) + '</p>';
      list.forEach((c, i) => {
        h += '<div class="lb-row" data-act="open-club" data-id="' + E(c.id) + '"><div class="lb-rank ' + (i < 3 ? 'r' + (i + 1) : '') + '">' + (i + 1) + '</div>' +
          F.clubAvatar({ name: c.name, avatar: c.avatar }, 40) + '<div class="lb-name"><b>' + E(c.name) + '</b><span class="muted small">' + E(t('clubMembersShort', { n: c.memberCount })) + '</span></div>' +
          '<div class="lb-val">' + F.icon('gun') + ' ' + F.fmt(c.totalWins) + '</div></div>';
      });
    } else if (singleTabs.includes(tab)) {
      const list = d[tab] || [];
      if (!list.length) h += '<p class="muted center">' + E(t('noData')) + '</p>';
      list.forEach((u, i) => {
        let icon = '';
        if (tab === 'fame') icon = F.icon('fame') + ' ';
        else if (tab === 'likes') icon = F.icon('heart') + ' ';
        else if (tab === 'sheriff') icon = F.icon('gun') + ' ';
        else if (tab === 'killer') icon = F.icon('knife') + ' ';
        else if (tab === 'hero') icon = F.icon('shield') + ' ';
        else if (tab === 'innocent') icon = '';
        h += '<div class="lb-row" data-act="view" data-id="' + E(u.id) + '"><div class="lb-rank ' + (i < 3 ? 'r' + (i + 1) : '') + '">' + (i + 1) + '</div>' +
          F.avatar(u, 40) + '<div class="lb-name"><b>' + E(u.name) + '</b><span class="muted small">@' + E(u.username) + ' • ' + E(t('level')) + ' ' + u.level + '</span></div>' +
          '<div class="lb-val">' + (tab === 'level' ? (E(t('level')) + ' ' + F.fmt(u.value)) : (icon + F.fmt(u.value))) + '</div></div>';
      });
    } else {
      const list = d[tab] || [];
      if (!list.length) h += '<p class="muted center">' + E(t('noData')) + '</p>';
      list.forEach((x, i) => {
        h += '<div class="lb-row pair"><div class="lb-rank ' + (i < 3 ? 'r' + (i + 1) : '') + '">' + (i + 1) + '</div>' +
          '<div class="lb-pair">' +
          '<span class="lb-person" data-act="view" data-id="' + E(x.a.id) + '">' + F.avatar(x.a, 34) + '<b>' + E(x.a.name) + '</b></span>' +
          '<span class="lb-mid">' + (tab === 'marriages' ? F.icon('ring') : F.icon('heart')) + '</span>' +
          '<span class="lb-person" data-act="view" data-id="' + E(x.b.id) + '">' + F.avatar(x.b, 34) + '<b>' + E(x.b.name) + '</b></span>' +
          '</div><div class="lb-val">' + E(F.days(x.value)) + '</div></div>';
      });
    }
    h += '</div></div>';
    root.innerHTML = h;
    F.viewClick(root, (e) => {
      const tEl = e.target.closest('[data-lb]');
      if (tEl) { F.lbTab = tEl.dataset.lb; F.views.leaderboard(); return; }
      const v = e.target.closest('[data-act="view"]');
      if (v) F.openUserProfile(v.dataset.id);
      const oc = e.target.closest('[data-act="open-club"]');
      if (oc) { F.openClub(oc.dataset.id); return; }
    });
  };

  /* ============================ AYARLAR ============================ */
  F.views.settings = () => {
    const root = $('#view');
    const u = F.me;
    const lang = F.lang;
    root.innerHTML = '<div class="page"><h2>' + F.icon('settings', 'h-ic') + '<span>' + E(t('settingsTitle')) + '</span></h2>' +
      '<section class="card"><h3>' + E(t('language')) + '</h3><div class="seg">' +
      '<button class="' + (lang === 'tr' ? 'active' : '') + '" data-setlang="tr">' + E(t('turkish')) + '</button>' +
      '<button class="' + (lang === 'en' ? 'active' : '') + '" data-setlang="en">' + E(t('english')) + '</button></div></section>' +
      '<section class="card"><h3>' + E(t('birthday')) + '</h3>' +
      '<div class="bday-row">' +
      '<select id="setBdayD"><option value="">' + E(t('birthdayDay')) + '</option>' + Array.from({ length: 31 }, (_, i) => '<option value="' + (i + 1) + '"' + (u.birthday && u.birthday.day === i + 1 ? ' selected' : '') + '>' + (i + 1) + '</option>').join('') + '</select>' +
      '<select id="setBdayM"><option value="">' + E(t('birthdayMonth')) + '</option>' + Array.from({ length: 12 }, (_, i) => '<option value="' + (i + 1) + '"' + (u.birthday && u.birthday.month === i + 1 ? ' selected' : '') + '>' + E(t('month_' + (i + 1))) + '</option>').join('') + '</select>' +
      '<button class="btn primary small" id="setBdaySave">' + E(t('save')) + '</button></div></section>' +
      '<section class="card"><h3>' + E(t('account')) + ' / ' + E(t('settingsTitle')) + '</h3>' +
      '<label class="switch-row"><div><b>' + E(t('readReceipts')) + '</b></div>' +
      '<input type="checkbox" id="setReceipts" ' + (u.settings.readReceipts ? 'checked' : '') + '></label>' +
      '<label class="switch-row"><div><b>' + E(t('showOnline')) + '</b></div>' +
      '<input type="checkbox" id="setOnline" ' + (u.settings.showOnline ? 'checked' : '') + '></label>' +
      '<p class="muted small">' + E(t('lastSeen', { time: F.timeAgo(u.lastSeen) })) + '</p></section>' +
      '<section class="card"><h3>' + E(t('profileBgTitle')) + '</h3>' +
      '<div class="pb-preview" id="pbPreview"></div>' +
      '<div class="pb-colors" id="pbColors"></div>' +
      '<div class="upload-row"><label class="btn ghost small file-btn">' + E(t('upload')) + '<input type="file" accept="image/*,video/*" id="pbFile"></label>' +
      '<input id="pbUrl" placeholder="' + E(t('orUrl')) + '" value=""></div>' +
      '<div class="row end gap"><button class="btn ghost small" id="pbClear">' + E(t('clear')) + '</button><button class="btn primary small" id="pbSave">' + E(t('save')) + '</button></div></section>' +
      '<section class="card"><h3>' + E(t('suggestions')) + '</h3>' +
      '<textarea id="sugText" rows="3" maxlength="1000" placeholder="' + E(t('suggestionPlaceholder')) + '"></textarea>' +
      '<div class="row end"><button class="btn primary" id="sugSend">' + E(t('sendSuggestion')) + '</button></div></section>' +
      '<section class="card"><h3>' + F.icon('profile') + ' ' + E(t('account')) + '</h3>' +
      '<div class="kv"><span>' + E(t('usernameLabel')) + '</span><b>@' + E(u.username) + '</b></div>' +
      '<div class="kv"><span>' + E(t('genderLabel')) + '</span><b>' + (u.gender === 'e' ? E(t('boy')) : E(t('girl'))) + '</b></div>' +
      '<div class="kv"><span>' + E(t('memberSince')) + '</span><b>' + E(new Date(u.createdAt).toLocaleDateString()) + '</b></div>' +
      '<div class="row end"><button class="btn danger" id="logoutBtn">' + E(t('logout')) + '</button></div></section></div>';

    F.viewClick(root, async (e) => {
      const lb = e.target.closest('[data-setlang]');
      if (lb) {
        const lang2 = lb.dataset.setlang;
        const r = await F.api('/settings', 'PATCH', { lang: lang2 });
        if (!r.ok) return F.toastErr(r.error);
        if (r.data.user) F.setMe(r.data.user);
        F.setLang(lang2);
        return;
      }
      if (e.target.closest('#sugSend')) {
        const ta = root.querySelector('#sugText');
        const r = await F.api('/suggestion', 'POST', { text: ta.value.trim() });
        if (!r.ok) return F.toastErr(r.error);
        ta.value = '';
        F.toast(t('suggestionSent'), 'ok');
        return;
      }
      if (e.target.closest('#setBdaySave')) {
        const bdM = Number(root.querySelector('#setBdayM').value || 0);
        const bdD = Number(root.querySelector('#setBdayD').value || 0);
        if (!bdM || !bdD) return F.toastErr('BAD_BIRTHDAY');
        const dim = new Date(2024, bdM, 0).getDate();
        if (bdD > dim) return F.toastErr('BAD_BIRTHDAY');
        const r = await F.api('/settings', 'PATCH', { birthday: { month: bdM, day: bdD } });
        if (!r.ok) return F.toastErr(r.error);
        if (r.data.user) F.setMe(r.data.user);
        F.toast(t('saved'), 'ok');
        return;
      }
      if (e.target.closest('#logoutBtn')) {
        if (await F.confirm(t('logout'), t('logout') + '?', t('logout'), true)) F.logout();
      }
    });
    root.querySelector('#setReceipts').addEventListener('change', async (e) => {
      const r = await F.api('/settings', 'PATCH', { readReceipts: e.target.checked });
      if (r.ok && r.data.user) {
        F.setMe(r.data.user);
        if (F.view === 'messages' && F.activeConv) F.refreshChat && F.refreshChat(F.activeConv);
      }
      F.toast(t('saved'), 'ok');
    });
    root.querySelector('#setOnline').addEventListener('change', async (e) => {
      const r = await F.api('/settings', 'PATCH', { showOnline: e.target.checked });
      if (r.ok && r.data.user) {
        F.setMe(r.data.user);
        if (F.view === 'profile') F.views.profile();
      }
      F.toast(t('saved'), 'ok');
    });

    // Profil arka planı özelleştirme
    let pb = F.me.profileBg || null;
    const colorsEl = root.querySelector('#pbColors');
    const previewEl = root.querySelector('#pbPreview');
    const renderPbPreview = () => {
      if (!previewEl) return;
      if (!pb) { previewEl.innerHTML = '<div class="pb-prev-default"></div>'; return; }
      if (pb.kind === 'image') previewEl.innerHTML = '<img src="' + E(pb.value) + '">';
      else if (pb.kind === 'video') previewEl.innerHTML = '<video src="' + E(pb.value) + '" autoplay muted loop playsinline></video>';
      else if (pb.kind === 'color') previewEl.innerHTML = '<div class="pb-prev-color" style="background:' + E(F.colorHex(pb.value)) + '"></div>';
    };
    if (colorsEl) {
      colorsEl.innerHTML = (F.COLORS || []).map(c => '<button class="pb-color ' + (pb && pb.kind === 'color' && pb.value === c.id ? 'active' : '') + '" data-pbcolor="' + E(c.id) + '" style="background:' + E(c.color) + '" title="' + E(c.id) + '"></button>').join('');
      colorsEl.querySelectorAll('[data-pbcolor]').forEach(b => b.addEventListener('click', () => {
        pb = { kind: 'color', value: b.dataset.pbcolor };
        colorsEl.querySelectorAll('[data-pbcolor]').forEach(x => x.classList.toggle('active', x === b));
        renderPbPreview();
      }));
    }
    renderPbPreview();
    const fileInput = root.querySelector('#pbFile');
    if (fileInput) fileInput.addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      try {
        const data = await F.readMedia(f, 1200);
        pb = { kind: /^video\//.test(f.type) ? 'video' : 'image', value: data };
        renderPbPreview();
      } catch (err) { F.toastErr(err); }
    });
    const urlInput = root.querySelector('#pbUrl');
    const saveBtn = root.querySelector('#pbSave');
    if (saveBtn) saveBtn.addEventListener('click', async () => {
      if (urlInput && urlInput.value.trim()) {
        const v = urlInput.value.trim();
        pb = { kind: /\.(mp4|webm)(\?|$)/i.test(v) ? 'video' : 'image', value: v };
      }
      const r = await F.api('/profile', 'PATCH', { profileBg: pb });
      if (!r.ok) return F.toastErr(r.error);
      if (r.data.user) F.setMe(r.data.user);
      F.toast(t('saved'), 'ok');
      if (F.view === 'profile') F.views.profile();
    });
    const clearBtn = root.querySelector('#pbClear');
    if (clearBtn) clearBtn.addEventListener('click', async () => {
      pb = null;
      const r = await F.api('/profile', 'PATCH', { profileBg: null });
      if (r.ok && r.data.user) F.setMe(r.data.user);
      renderPbPreview();
      if (colorsEl) colorsEl.querySelectorAll('[data-pbcolor]').forEach(x => x.classList.remove('active'));
      F.toast(t('saved'), 'ok');
    });
  };
})();
