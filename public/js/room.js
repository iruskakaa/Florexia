/* Florexia - lobi, oda ekranı (bahçe), oda sohbeti, davet, hediye, müzik */
(function () {
  const F = window.F;
  const E = F.esc;
  const $ = F.$;

  /* ============================ LOBİ ============================ */
  F.views.lobby = async () => {
    const root = $('#view');
    const friendIds = (F.me.friends || []).map(f => f.userId);
    const [map, storyRes] = await Promise.all([F.fetchUsers(friendIds), F.api('/stories')]);
    const storyGroups = (storyRes.ok && storyRes.data && storyRes.data.stories) || [];
    const online = friendIds.filter(id => F.presence.has(id));
    let h = '<div class="page lobby-page">' +
      '<div class="card hero"><div><h2>' + F.icon('sparkle') + ' ' + E(t('welcomeUser', { name: F.me.name })) + '</h2><p class="muted">' + E(t('tagline')) + '</p></div>' +
      '<div class="hero-btns"><button class="btn primary big" id="lbCreate">' + F.icon('house') + ' ' + E(t('createRoom')) + '</button>' +
      '<button class="btn big" id="lbQuick">' + F.icon('door') + ' ' + E(t('joinRoom')) + '</button></div>' +
      '<div class="code-row"><input id="lbCode" maxlength="4" placeholder="' + E(t('codePlaceholder')) + '"><button class="btn ghost" id="lbCodeBtn">' + E(t('joinByCode')) + '</button></div></div>';

    // 24 saatlik hikayeler: herkes görür, beğenilir, süresi dolunca kaybolur.
    h += '<section class="card stories-card"><div class="stories-head"><h3>' + F.icon('sparkle') + ' ' + E(t('storiesTitle')) + '</h3>' +
      '<button class="btn primary small" id="storyAdd">' + F.icon('plus') + ' ' + E(t('addStory')) + '</button></div>';
    if (!storyGroups.length) h += '<p class="muted small stories-empty">' + E(t('noStories')) + '</p>';
    else {
      h += '<div class="stories-row">' + storyGroups.map((g, i) =>
        '<button class="story-item" data-sgi="' + i + '">' +
        '<span class="story-ring ' + (g.userId === F.me.id ? 'mine' : '') + '"><span class="story-ring-in">' + F.avatar(g.user, 52) + '</span></span>' +
        '<span class="story-name">' + E(g.userId === F.me.id ? t('myStoryLabel') : g.user.name) + '</span>' +
        '<span class="story-time">' + E(F.timeAgo(g.ts)) + '</span></button>').join('') + '</div>';
    }
    h += '</section>';

    h += '<section class="card"><h3><span class="dot on"></span>' + E(t('onlineFriends')) + ' <span class="muted small">' + online.length + '</span></h3>';
    if (!online.length) h += '<p class="muted">' + E(t('noFriendsOnline')) + '</p>';
    else {
      h += '<div class="cards-list">';
      online.forEach(id => {
        const p = map[id] || { id, name: '?', frame: 'frame_default' };
        const rc = (F.presenceRooms || {})[id];
        h += '<div class="pcard" data-act="view" data-id="' + E(id) + '">' + F.avatar(p, 44) + '<div class="pcard-main"><b>' + E(p.name) + '</b><span class="muted small">@' + E(p.username || '') + (rc ? ' • ' + F.icon('house') + ' ' + E(t('activeFriends')) : '') + '</span></div>' +
          (rc ? '<button class="btn small primary" data-joinroom="' + E(rc) + '">' + E(t('joinTheirRoom')) + '</button>' : '') + '</div>';
      });
      h += '</div>';
    }
    h += '</section></div>';
    root.innerHTML = h;

    root.querySelector('#lbCreate').addEventListener('click', () => { if (F.socket) F.socket.emit('room:create'); else F.toastErr('NET'); });
    root.querySelector('#lbQuick').addEventListener('click', () => { if (F.socket) F.socket.emit('room:quick'); else F.toastErr('NET'); });
    const codeGo = () => {
      const code = root.querySelector('#lbCode').value.trim().toUpperCase();
      if (code.length < 4) return F.toastErr('NO_ROOM');
      if (F.socket) F.socket.emit('room:code', { code });
    };
    root.querySelector('#lbCodeBtn').addEventListener('click', codeGo);
    root.querySelector('#lbCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') codeGo(); });
    root.querySelectorAll('[data-joinroom]').forEach(b => b.addEventListener('click', () => { if (F.socket) F.socket.emit('room:code', { code: b.dataset.joinroom }); }));
    const storyAdd = root.querySelector('#storyAdd');
    if (storyAdd) storyAdd.addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*,video/*';
      inp.onchange = async () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        try {
          const media = await F.readMedia(f, 1400);
          const r = await F.api('/stories', 'POST', { media });
          if (!r.ok) return F.toastErr(r.error);
          F.toast(t('storyAdded'), 'ok');
          F.views.lobby();
        } catch (err) { F.toastErr(typeof err === 'string' ? err : 'BAD_IMAGE'); }
      };
      inp.click();
    });
    root.querySelectorAll('[data-sgi]').forEach(b => b.addEventListener('click', () => {
      openStoryViewer(storyGroups, Number(b.dataset.sgi), 0);
    }));
    F.viewClick(root, (e) => {
      if (e.target.closest('[data-joinroom]')) return;
      const v = e.target.closest('[data-act="view"]');
      if (v) F.openUserProfile(v.dataset.id);
    });
  };

  /* ---------- 24 saatlik hikaye görüntüleyici ---------- */
  function openStoryViewer(groups, gIdx, sIdx) {
    if (!Array.isArray(groups) || !groups.length) return;
    const g = groups[gIdx];
    if (!g) return;
    const list = g.stories || [];
    if (!list.length) return;
    sIdx = Math.max(0, Math.min(list.length - 1, sIdx));
    const st = list[sIdx];
    const u = g.user || { id: g.userId, name: '?', frame: 'frame_default' };
    const isVideo = /^data:video|\.(mp4|webm)(\?|$)/i.test(st.media || '');
    const media = isVideo
      ? '<video src="' + E(st.media) + '" controls autoplay playsinline></video>'
      : '<img src="' + E(st.media) + '" alt="">';
    const mine = st.userId === F.me.id;
    const m = F.modal(
      '<div class="story-view">' +
      '<div class="story-top"><div class="story-user">' + F.avatar(u, 36) +
      '<div><b>' + E(u.name || '?') + '</b><span class="muted small">' + E(F.timeAgo(st.ts)) + ' • ' + (sIdx + 1) + '/' + list.length + '</span></div></div>' +
      '<div class="story-top-btns">' + (mine ? '<button class="icon-btn" data-sdel="1" title="' + E(t('delete')) + '">' + F.icon('trash') + '</button>' : '') +
      '<button class="icon-btn" data-sclose="1" title="' + E(t('close')) + '">' + F.icon('cross') + '</button></div></div>' +
      '<div class="story-media">' + media + '</div>' +
      '<div class="story-bar"><button class="pill-btn ' + (st.likedByMe ? 'liked' : '') + '" data-slike="1">' + (st.likedByMe ? F.icon('heart') : F.icon('heart', 'off')) + ' <span>' + E(st.likes || 0) + '</span></button>' +
      '<button class="pill-btn" data-sprev="1"' + (gIdx === 0 && sIdx === 0 ? ' disabled' : '') + '>‹</button>' +
      '<button class="pill-btn" data-snext="1"' + (gIdx === groups.length - 1 && sIdx === list.length - 1 ? ' disabled' : '') + '>›</button></div>' +
      '</div>', { cls: 'story-modal' });
    const back = document.querySelector('#modalRoot .modal-backdrop');
    if (back) {
      let sx = null;
      back.addEventListener('touchstart', (e) => { sx = e.touches && e.touches.length ? e.touches[0].clientX : null; }, { passive: true });
      back.addEventListener('touchend', (e) => {
        if (sx == null) return;
        const dx = (e.changedTouches && e.changedTouches.length ? e.changedTouches[0].clientX : sx) - sx;
        sx = null;
        if (Math.abs(dx) < 45) return;
        if (dx < 0) goStory(1); else goStory(-1);
      }, { passive: true });
    }
    function goStory(dir) {
      if (dir > 0) {
        if (sIdx < list.length - 1) return openStoryViewer(groups, gIdx, sIdx + 1);
        if (gIdx < groups.length - 1) return openStoryViewer(groups, gIdx + 1, 0);
      } else {
        if (sIdx > 0) return openStoryViewer(groups, gIdx, sIdx - 1);
        if (gIdx > 0) return openStoryViewer(groups, gIdx - 1, (groups[gIdx - 1].stories || []).length - 1);
      }
    }
    m.addEventListener('click', async (e) => {
      if (e.target.closest('[data-sclose]')) return F.closeModal();
      if (e.target.closest('[data-sprev]')) return goStory(-1);
      if (e.target.closest('[data-snext]')) return goStory(1);
      if (e.target.closest('[data-sdel]')) {
        if (!(await F.confirm(t('delete'), t('confirmDeleteStory'), t('delete'), true))) return;
        const r = await F.api('/stories/' + st.id, 'DELETE');
        if (!r.ok) return F.toastErr(r.error);
        F.closeModal();
        F.views.lobby();
        return;
      }
      if (e.target.closest('[data-slike]')) {
        const r = await F.api('/stories/' + st.id + '/like', 'POST');
        if (!r.ok) return F.toastErr(r.error);
        st.likedByMe = !!r.data.liked;
        st.likes = r.data.likes || 0;
        const btn = m.querySelector('[data-slike]');
        if (btn) {
          btn.classList.toggle('liked', st.likedByMe);
          btn.innerHTML = (st.likedByMe ? F.icon('heart') : F.icon('heart', 'off')) + ' <span>' + E(st.likes) + '</span>';
        }
      }
    });
  }

  F.openStoryViewer = openStoryViewer;

  /* ============================ ODA ============================ */
  const scr = () => document.getElementById('roomScreen');

  function showRoom(room) {
    F.currentRoom = room;
    const el = scr();
    if (el.classList.contains('hidden')) {
      el.classList.remove('hidden');
      document.body.classList.add('in-room');
    }
    renderRoom();
  }

  function leaveRoomUI() {
    F._profileFromRoom = false;
    F.currentRoom = null;
    F.role = null;
    const el = scr();
    if (F.hideGarden) F.hideGarden();
    el.classList.add('hidden');
    el.innerHTML = '';
    delete el.dataset.code;
    document.body.classList.remove('in-room');
    if (F.hideGameScreen) F.hideGameScreen();
    F.showView('lobby');
  }

  function onRoom(room) {
    if (!room) return;
    F.currentRoom = room;
    if (F._profileFromRoom) return;
    showRoom(room);
    if (!room.playing && F.hideGameScreen) F.hideGameScreen();
  }

  function slotCard(room, slot, player) {
    const isHost = room.hostId === (player && player.id);
    const iAmHost = room.hostId === F.me.id;
    const locked = room.locked.includes(slot);
    if (!player) {
      return '<div class="slot empty ' + (locked ? 'locked' : '') + '" data-slot="' + slot + '">' +
        '<div class="slot-inner"><div class="slot-empty-ic">' + F.icon(locked ? 'lock' : 'sprout') + '</div>' +
        '<span class="muted small">' + E(locked ? t('lockedSlot') : t('emptySlot')) + '</span>' +
        (iAmHost ? '<button class="btn tiny ghost" data-lock="' + slot + '" data-locked="' + (locked ? '1' : '0') + '">' + (locked ? F.icon('unlock') + ' ' + E(t('unlockSlot')) : F.icon('lock') + ' ' + E(t('lockSlot'))) + '</button>' : '') +
        '</div></div>';
    }
    const partner = (player.marriages || []).find(m => room.players.some(p => p.id === m.partnerId));
    return '<div class="slot filled ' + (player.id === F.me.id ? 'me' : '') + '">' +
      '<div class="slot-inner">' +
      '<div class="slot-av" data-pinfo="' + E(player.id) + '">' + F.avatar(player, 58) + (isHost ? '<span class="crown" title="Host">' + F.icon('crown') + '</span>' : '') + '</div>' +
      '<div class="slot-name" data-pinfo="' + E(player.id) + '">' + E(player.name) + (player.id === F.me.id ? ' <span class="muted small">(' + E(t('you')) + ')</span>' : '') + '</div>' +
      '<div class="slot-sub"><span class="badge lv tiny">Lv ' + player.level + '</span>' + (partner ? ' <span class="badge tiny ring">' + F.ringStars(partner.ringId) + '</span>' : '') + '</div>' +
      '<div class="slot-acts">' +
      '<button class="btn tiny ghost" data-gift="' + E(player.id) + '" title="' + E(t('gift')) + '">' + F.icon('gift') + '</button>' +
      (iAmHost && !isHost ? '<button class="btn tiny ghost" data-makehost="' + E(player.id) + '" title="' + E(t('makeHost')) + '">' + F.icon('crown') + '</button>' : '') +
      (iAmHost && !isHost ? '<button class="btn tiny ghost danger" data-kick="' + E(player.id) + '" title="' + E(t('kick')) + '">' + F.icon('cross') + '</button>' : '') +
      '</div></div></div>';
  }

  function buildGardenRoom(el, room) {
    el.innerHTML = '<div class="garden-wrap">' +
      '<canvas id="gardenCanvas"></canvas>' +
      '<div class="rg-hud">' +
      '<header class="room-top" id="rgTop"></header>' +
      '<div class="rg-players" id="rgPlayers"></div>' +
      '<div class="rg-bottom">' +
      '<div class="rg-left"><div class="joystick" id="gardenJoy" aria-label="Joystick"><span class="joy-arrow up">▲</span><span class="joy-arrow down">▼</span><span class="joy-arrow left">◀</span><span class="joy-arrow right">▶</span><div class="joy-knob" id="gardenKnob"></div></div></div>' +
      '<div class="rg-right">' +
      '<div class="room-status" id="roomStatus"></div>' +
      '<div class="room-chat"><div class="rchat-msgs" id="roomChat"></div>' +
      '<div class="chat-input"><input id="roomChatInput" maxlength="200" placeholder="' + E(t('chatPlaceholder')) + '"><button class="btn small primary" id="roomChatSend">' + E(t('send')) + '</button></div></div>' +
      '</div></div>' +
      '</div></div>';
    const inp = el.querySelector('#roomChatInput');
    const send = () => {
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      if (F.socket) F.socket.emit('room:chat', { text });
      inp.blur();
    };
    el.querySelector('#roomChatSend').addEventListener('click', send);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
  }

  function updateRoom(room) {
    const el = scr();
    if (!el || !room) return;
    const iAmHost = room.hostId === F.me.id;

    const top = el.querySelector('#rgTop');
    if (top) {
      top.innerHTML = '<div class="room-code">' + F.icon('house') + ' <span class="muted small">' + E(t('roomCode')) + '</span> <b>' + E(room.code) + '</b><button class="icon-btn" id="rcCopy" title="' + E(t('copy')) + '">' + F.icon('copy') + '</button></div>' +
        '<div class="room-top-actions">' +
        '<button class="btn small ghost" id="rcInvite">' + F.icon('plus') + ' ' + E(t('inviteFriends')) + '</button>' +
        '<button class="btn small danger" id="rcLeave">' + F.icon('door') + ' ' + E(t('leaveRoom')) + '</button>' +
        '</div>';
      top.querySelector('#rcCopy').addEventListener('click', () => F.copy(room.code));
      top.querySelector('#rcLeave').addEventListener('click', () => { if (F.socket) F.socket.emit('room:leave'); });
      const inv = top.querySelector('#rcInvite');
      if (inv) inv.addEventListener('click', openInviteModal);
    }

    const strip = el.querySelector('#rgPlayers');
    if (strip) {
      // Sol sütun: 1-5, sağ sütun: 6-10. Boş yerler de numarasıyla görünür.
      const total = Math.min(10, room.max || 10);
      const half = Math.ceil(total / 2);
      const seat = (s) => {
        const p = room.players.find(x => x.slot === s) || null;
        const locked = room.locked.includes(s);
        const num = '<span class="rg-seat-num">' + (s + 1) + '</span>';
        if (!p) {
          const label = locked ? t('lockedSlot') : t('emptySlot');
          const lockAttrs = iAmHost ? ' data-lock="' + s + '" data-locked="' + (locked ? '1' : '0') + '" role="button"' : '';
          return '<div class="rg-seat empty ' + (locked ? 'locked' : '') + '" data-seat="' + s + '" title="' + E(label + ' • ' + (s + 1)) + '"' + lockAttrs + '>' +
            '<span class="rg-seat-av">' + num + F.icon(locked ? 'lock' : 'sprout') + '</span>' +
            '<span class="rg-seat-name">' + E(label) + '</span></div>';
        }
        const isHost = room.hostId === p.id;
        return '<button type="button" class="rg-seat filled ' + (p.id === F.me.id ? 'me' : '') + '" data-pinfo="' + E(p.id) + '" title="' + E(p.name) + '">' +
          '<span class="rg-seat-av">' + num + F.avatar(p, 46) +
          (isHost ? '<span class="rg-seat-crown">' + F.icon('crown') + '</span>' : '') + '</span>' +
          '<span class="rg-seat-name">' + E(p.name) + '</span></button>';
      };
      let lh = '', rh = '';
      for (let s = 0; s < total; s++) { if (s < half) lh += seat(s); else rh += seat(s); }
      strip.innerHTML = '<div class="rg-col left">' + lh + '</div><div class="rg-col right">' + rh + '</div>';
      strip.querySelectorAll('[data-pinfo]').forEach(b => bindSeat(b, b.dataset.pinfo));
      strip.querySelectorAll('[data-lock]').forEach(b => b.addEventListener('click', () => {
        if (F.socket) F.socket.emit('room:lock', { slot: Number(b.dataset.lock), locked: b.dataset.locked !== '1' });
      }));
    }

    const st = el.querySelector('#roomStatus');
    if (st) {
      const votes = Array.isArray(room.startVotes) ? room.startVotes : [];
      const myVoted = votes.includes(F.me.id);
      const voteCount = votes.length;
      st.innerHTML = room.playing
        ? '<span class="badge on">' + F.icon('heart') + ' ' + E(t('alive', { n: room.players.length })) + '</span>'
        : (room.players.length < 2
          ? '<span class="muted small">' + F.icon('hourglass') + ' ' + E(t('need3')) + '</span>'
          : '<button class="btn primary big" id="rcStart" ' + (myVoted ? 'disabled' : '') + '>' + F.icon('play') + ' ' + E(t('startGame')) + '</button>' +
            '<span class="muted small">' + E(t('players')) + ': ' + room.players.length + '/' + room.max + ' • ' + voteCount + '/2</span>');
      const start = st.querySelector('#rcStart');
      if (start) start.addEventListener('click', () => { if (F.socket) F.socket.emit('room:start'); });
    }

    const box = el.querySelector('#roomChat');
    if (box) {
      const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
      box.innerHTML = room.chat.map(m => '<div class="rmsg ' + (m.from === F.me.id ? 'own' : '') + '"><b>' + E(m.name) + '</b> ' + E(m.text) + '</div>').join('');
      if (atBottom) box.scrollTop = box.scrollHeight;
    }
    const inp = el.querySelector('#roomChatInput');
    if (inp && inp.placeholder !== t('chatPlaceholder')) inp.placeholder = t('chatPlaceholder');
    const sendBtn = el.querySelector('#roomChatSend');
    if (sendBtn) sendBtn.textContent = t('send');

    if (F.updateGardenRoom) F.updateGardenRoom(room);
  }

  // Koltukta profili açar: oda ekranı gizlenir, "Odaya dön" ile geri gelinir.
  function openProfileFromRoom(pid) {
    const p = F.currentRoom && F.currentRoom.players.find(x => x.id === pid);
    if (!p) return;
    F.closeModal();
    const el = scr();
    if (el) el.classList.add('hidden');
    document.body.classList.remove('in-room');
    if (F.hideGarden) F.hideGarden();
    F._profileFromRoom = true;
    F.openUserProfile(pid);
  }

  // Koltuk: kısa basınca profil, uzun basınca (hediye/at/host) oyuncu menüsü.
  function bindSeat(btn, pid) {
    let timer = 0, longFired = false;
    const cancel = () => { clearTimeout(timer); timer = 0; };
    btn.addEventListener('pointerdown', () => {
      longFired = false;
      cancel();
      timer = setTimeout(() => { timer = 0; longFired = true; openPlayerModal(pid); }, 550);
    });
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      cancel();
      if (longFired) { longFired = false; return; }
      openProfileFromRoom(pid);
    });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function renderRoom() {
    const room = F.currentRoom;
    const el = scr();
    if (!room || el.classList.contains('hidden')) return;
    if (!el.querySelector('#gardenCanvas') || el.dataset.code !== room.code) {
      el.dataset.code = room.code;
      buildGardenRoom(el, room);
    }
    updateRoom(room);
  }

  async function openInviteModal() {
    const room = F.currentRoom;
    if (!room) return;
    const map = await F.fetchUsers((F.me.friends || []).map(f => f.userId));
    const inRoom = new Set(room.players.map(p => p.id));
    const list = (F.me.friends || []).filter(f => F.presence.has(f.userId) && !inRoom.has(f.userId));
    const m = F.modal('<h3>' + F.icon('plus') + ' ' + E(t('inviteFriendsTitle')) + '</h3>' +
      (list.length ? '<div class="cards-list">' + list.map(f => {
        const p = map[f.userId] || { id: f.userId, name: '?', frame: 'frame_default' };
        return '<div class="pcard">' + F.avatar(p, 40) + '<div class="pcard-main"><b>' + E(p.name) + '</b></div><button class="btn small primary" data-inv="' + E(f.userId) + '">' + E(t('inviteFriends')) + '</button></div>';
      }).join('') + '</div>' : '<p class="muted">' + E(t('noFriendsToInvite')) + '</p>') +
      '<div class="row end"><button class="btn ghost" data-close>' + E(t('close')) + '</button></div>');
    m.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      const b = e.target.closest('[data-inv]');
      if (!b) return;
      if (F.socket) F.socket.emit('room:invite', { userId: b.dataset.inv });
      F.closeModal();
    });
  }

  function openRoomGift(toId) {
    const room = F.currentRoom;
    const target = room && room.players.find(p => p.id === toId);
    if (!target) return;
    const gifts = (F.catalog && F.catalog.gifts) || [];
    const m = F.modal('<h3>' + F.icon('gift') + ' ' + E(t('giftTo', { name: target.name })) + '</h3>' +
      '<p class="muted small">' + F.icon('diamond') + ' ' + F.fmt(F.me.diamonds) + '</p>' +
      '<div class="gift-grid">' + gifts.map(g => '<button class="gift-item ' + (F.me.diamonds < g.price ? 'poor' : '') + '" data-rgift="' + E(g.id) + '"><span class="gi">' + F.giftIcon(g) + '</span><span>' + E(lname(g.name)) + '</span><span class="price">' + F.icon('diamond') + ' ' + g.price + '</span><span class="muted small">+' + g.fame + ' ' + F.icon('fame') + '</span></button>').join('') + '</div>' +
      '<div class="row end"><button class="btn ghost" data-close>' + E(t('close')) + '</button></div>');
    m.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      const b = e.target.closest('[data-rgift]');
      if (!b) return;
      F.closeModal();
      if (F.socket) F.socket.emit('room:gift', { giftId: b.dataset.rgift, toUserId: toId });
    });
  }

  async function openPlayerModal(pid) {
    const room = F.currentRoom;
    if (!room) return;
    const p = room.players.find(x => x.id === pid);
    if (!p) return;
    const iAmHost = room.hostId === F.me.id;
    const isHost = room.hostId === p.id;
    const map = await F.fetchUsers((p.marriages || []).map(m => m.partnerId));
    const marr = (p.marriages || []).map(m => {
      const partner = map[m.partnerId];
      const days = Math.floor((Date.now() - m.since) / 86400000) + 1;
      return '<div class="kv"><span>' + F.ringStars(m.ringId) + ' ' + E(t('marriedTo')) + '</span><b>' + E(partner ? partner.name : '?') + ' • ' + E(F.days(days)) + '</b></div>';
    }).join('');
    const m = F.modal('<div class="row center gap">' + F.avatar(p, 84) + '<div><h3>' + E(p.name) + (isHost ? ' ' + F.icon('crown') : '') + '</h3><span class="muted small">@' + E(p.username) + ' • ' + E(t('level')) + ' ' + p.level + '</span></div></div>' +
      (marr || '<p class="muted small">' + E(t('noMarriageOther')) + '</p>') +
      '<div class="row center gap wrap">' +
      (p.id !== F.me.id ? '<button class="btn primary small" data-pact="gift">' + F.icon('gift') + ' ' + E(t('gift')) + '</button>' : '') +
      '<button class="btn ghost small" data-pact="profile">' + F.icon('profile') + ' ' + E(t('viewProfile')) + '</button>' +
      (iAmHost && !isHost ? '<button class="btn ghost small" data-pact="host">' + F.icon('crown') + ' ' + E(t('makeHost')) + '</button>' : '') +
      (iAmHost && !isHost ? '<button class="btn danger small" data-pact="kick">' + F.icon('cross') + ' ' + E(t('kick')) + '</button>' : '') +
      '</div><div class="row end"><button class="btn ghost" data-close>' + E(t('close')) + '</button></div>');
    m.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) return F.closeModal();
      const b = e.target.closest('[data-pact]');
      if (!b) return;
      const act = b.dataset.pact;
      F.closeModal();
      if (act === 'gift') openRoomGift(p.id);
      if (act === 'host' && F.socket) F.socket.emit('room:host', { userId: p.id });
      if (act === 'kick' && F.socket) F.socket.emit('room:kick', { userId: p.id });
      if (act === 'profile') { openProfileFromRoom(p.id); return; }
    });
  }

  /* ============================ SOKETLER ============================ */
  F.initRoomSockets = () => {
    const s = F.socket;
    if (!s || s._roomBound) return;
    s._roomBound = true;
    s.on('room', onRoom);
    if (F.initGardenSockets) F.initGardenSockets();
    s.on('leftRoom', () => {
      F._profileFromRoom = false;
      const pid = F._openProfileAfterLeave;
      F._openProfileAfterLeave = null;
      F.currentRoom = null;
      F.role = null;
      const el = scr();
      if (F.hideGarden) F.hideGarden();
      el.classList.add('hidden');
      el.innerHTML = '';
      delete el.dataset.code;
      document.body.classList.remove('in-room');
      if (F.hideGameScreen) F.hideGameScreen();
      if (pid) { F.openUserProfile(pid); }
      else { F.toast(t('leftRoomToast')); F.showView('lobby'); }
    });
    s.on('kicked', () => { leaveRoomUI(); F.toast(t('kickedFromRoom'), 'error'); });
    s.on('giftanim', (d) => F.giftAnim(d.from, d.gift, d.to));
    s.on('role', (d) => { F.role = d.role; F.onRole && F.onRole(d.role); });
    s.on('toast', (d) => {
      if (d.error) F.toastErr(d.error);
      else if (d.ok) F.toast(t('err_' + d.ok), 'ok');
    });
  };

  F.leaveProfileToRoom = () => {
    F._profileFromRoom = false;
    F.profileUserId = null;
    if (F.hideGarden) F.hideGarden();
    F.view = 'lobby';
    if (F.renderChrome) F.renderChrome();
    const view = document.getElementById('view');
    if (view) view.scrollTop = 0;
    try { if (F.views && F.views.lobby) F.views.lobby(); } catch (e) { console.error(e); }
    const el = scr();
    if (el) el.classList.remove('hidden');
    document.body.classList.add('in-room');
    if (F.currentRoom && F.showRoom) F.showRoom(F.currentRoom);
  };

  F.showRoom = showRoom;
})();
