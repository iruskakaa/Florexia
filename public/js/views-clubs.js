/* Florexia - kulüpler ve gazete görünümleri */
(function () {
  const F = window.F;
  const E = F.esc;
  const $ = F.$;
  F.clubId = null;

  F.openClub = (id) => {
    F.clubId = id;
    if (F.view === 'clubs') F.views.clubs(); else F.showView('clubs');
  };

  function roleBadge(role) {
    if (role === 'owner') return '<span class="badge lv">' + E(t('clubRoleOwner')) + '</span>';
    if (role === 'admin') return '<span class="badge ring">' + E(t('clubRoleAdmin')) + '</span>';
    return '<span class="badge">' + E(t('clubRoleMember')) + '</span>';
  }
  function roleName(role) {
    return role === 'owner' ? t('clubRoleOwner') : role === 'admin' ? t('clubRoleAdmin') : t('clubRoleMember');
  }

  /* ---------- Kulüp kur / düzenle ---------- */
  function openClubForm(club, onDone) {
    let avatar = (club && club.avatar) || '';
    const m = F.modal(
      '<h3>' + F.icon('clubs') + ' ' + E(t(club ? 'clubEdit' : 'clubCreate')) + '</h3>' +
      '<div class="field"><span>' + E(t('clubPhoto')) + '</span>' +
      '<div class="upload-row"><label class="btn ghost small file-btn">' + F.icon('camera') + ' ' + E(t('upload')) + '<input type="file" accept="image/*" id="cfFile"></label>' +
      '<input id="cfUrl" placeholder="' + E(t('orUrl')) + '" value="' + E(avatar && !avatar.startsWith('data:') ? avatar : '') + '"></div>' +
      '<div class="upload-preview" id="cfPv">' + F.clubAvatar({ name: (club && club.name) || '?', avatar }, 72) + '</div></div>' +
      '<label class="field"><span>' + E(t('clubName')) + '</span><input id="cfName" maxlength="30" value="' + E((club && club.name) || '') + '"></label>' +
      '<label class="field"><span>' + E(t('clubBio')) + '</span><textarea id="cfBio" rows="3" maxlength="300">' + E((club && club.bio) || '') + '</textarea></label>' +
      '<div class="row end gap"><button class="btn ghost" data-cf="cancel">' + E(t('cancel')) + '</button><button class="btn primary" data-cf="save">' + E(t('save')) + '</button></div>'
    );
    const nameEl = m.querySelector('#cfName');
    const redraw = () => { m.querySelector('#cfPv').innerHTML = F.clubAvatar({ name: nameEl.value.trim() || '?', avatar }, 72); };
    m.querySelector('#cfFile').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { avatar = await F.readImage(f, 512); redraw(); } catch (err) { F.toastErr(err); }
    });
    m.querySelector('#cfUrl').addEventListener('change', (e) => { avatar = e.target.value.trim(); redraw(); });
    nameEl.addEventListener('input', redraw);
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-cf]'); if (!b) return;
      if (b.dataset.cf === 'cancel') return F.closeModal();
      const body = { name: nameEl.value.trim(), bio: m.querySelector('#cfBio').value.trim(), avatar };
      const r = club
        ? await F.api('/clubs/' + encodeURIComponent(club.id), 'PATCH', body)
        : await F.api('/clubs', 'POST', body);
      if (!r.ok) return F.toastErr(r.error);
      F.closeModal();
      F.toast(t('saved'), 'ok');
      if (!club && r.data.club) {
        F.clubId = r.data.club.id;
        if (F.view === 'clubs') F.views.clubs(); else F.showView('clubs');
      } else if (onDone) onDone(r.data);
    });
  }

  /* ---------- Kulüp listesi ---------- */
  F.clubSearch = F.clubSearch || '';
  F.views.clubs = async () => {
    const root = $('#view');
    if (F.clubId) return renderClub(root, F.clubId);
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    const r = await F.api('/clubs');
    if (!r.ok) { root.innerHTML = '<div class="empty">' + E(F.err(r.error)) + '</div>'; return; }
    const allClubs = r.data.clubs || [];
    const q = String(F.clubSearch || '').trim().toLowerCase();
    const clubs = q ? allClubs.filter(c => String(c.name || '').toLowerCase().includes(q) || String(c.bio || '').toLowerCase().includes(q)) : allClubs;
    let h = '<div class="page"><div class="row between wrap gap"><h2>' + F.icon('clubs', 'h-ic') + '<span>' + E(t('clubsTitle')) + '</span></h2>' +
      '<button class="btn primary small" data-clubact="create">' + F.icon('plus') + ' ' + E(t('clubCreate')) + '</button></div>' +
      '<div class="row gap" style="margin:8px 0"><input id="clubSearchInput" type="search" placeholder="' + E(t('searchClubs') || 'Kulüp ara...') + '" value="' + E(F.clubSearch || '') + '" style="flex:1;min-width:160px"><button class="btn ghost small" data-clubact="clear-search">' + E(t('clear') || 'Temizle') + '</button></div>';
    if (!clubs.length) h += '<div class="card"><p class="muted center">' + E(t('noClubs')) + '</p></div>';
    h += '<div class="club-grid">' + clubs.map(c =>
      '<div class="club-card" data-clubact="open" data-id="' + E(c.id) + '">' +
      '<div class="club-top">' + F.clubAvatar(c, 56) +
      '<div class="club-main"><b>' + E(c.name) + '</b><span class="muted small">' + E(t('clubMembersShort', { n: c.memberCount })) + ' / ' + c.max + '</span></div>' +
      (c.role ? '<span class="badge ' + (c.role === 'owner' ? 'lv' : c.role === 'admin' ? 'ring' : 'on') + '">' + E(roleName(c.role)) + '</span>' : '') +
      '</div>' + (c.bio ? '<p class="muted small club-bio">' + E(c.bio) + '</p>' : '') + '</div>').join('') + '</div></div>';
    root.innerHTML = h;
    const inp = root.querySelector('#clubSearchInput');
    if (inp) {
      const filterDom = () => {
        const q = String(inp.value || '').trim().toLowerCase();
        root.querySelectorAll('.club-card').forEach(card => {
          const name = (card.textContent || '').toLowerCase();
          card.style.display = (!q || name.includes(q)) ? '' : 'none';
        });
      };
      inp.addEventListener('input', () => { F.clubSearch = inp.value; filterDom(); });
      inp.addEventListener('change', () => { F.clubSearch = inp.value; F.views.clubs(); });
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { F.clubSearch = inp.value; F.views.clubs(); } });
      filterDom();
    }
    F.viewClick(root, (e) => {
      const el = e.target.closest('[data-clubact]'); if (!el) return;
      if (el.dataset.clubact === 'create') openClubForm(null);
      else if (el.dataset.clubact === 'open') F.openClub(el.dataset.id);
      else if (el.dataset.clubact === 'clear-search') { F.clubSearch = ''; F.views.clubs(); }
    });
  };

  /* ---------- Kulüp detayı ---------- */
  async function renderClub(root, id) {
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    const r = await F.api('/clubs/' + encodeURIComponent(id));
    if (!r.ok) {
      F.clubId = null;
      root.innerHTML = '<div class="empty">' + E(F.err(r.error)) + '</div><div class="row center"><button class="btn ghost" data-clubact="back">‹ ' + E(t('clubsBack')) + '</button></div>';
      F.viewClick(root, (e) => { if (e.target.closest('[data-clubact="back"]')) { F.clubId = null; F.views.clubs(); } });
      return;
    }
    const c = r.data.club, members = r.data.members || [];
    const myRole = c.role || '';
    const isOwner = myRole === 'owner', isAdmin = isOwner || myRole === 'admin';
    let h = '<div class="page"><div class="row between wrap gap"><button class="btn ghost small" data-clubact="back">‹ ' + E(t('clubsBack')) + '</button>' +
      (isAdmin ? '<button class="btn ghost small" data-clubact="edit">' + F.icon('edit') + ' ' + E(t('edit')) + '</button>' : '') + '</div>' +
      '<div class="card club-head"><div class="club-hero">' + F.clubAvatar(c, 96) +
      '<div class="club-main"><h3>' + E(c.name) + '</h3><div class="row wrap gap"><span class="badge lv">' + F.icon('friends') + ' ' + c.memberCount + ' / ' + c.max + '</span>' +
      (myRole ? roleBadge(myRole) : '') + '</div></div></div>' +
      '<p class="club-bio">' + (c.bio ? E(c.bio) : '<span class="muted">' + E(t('noClubBio')) + '</span>') + '</p>' +
      '<div class="row wrap gap">' +
      (!myRole
        ? '<button class="btn primary" data-clubact="join"' + (c.memberCount >= c.max ? ' disabled' : '') + '>' + F.icon('plus') + ' ' + E(t('clubJoin')) + '</button>'
        : (isOwner ? '' : '<button class="btn ghost" data-clubact="leave">' + E(t('clubLeave')) + '</button>')) +
      (isOwner ? '<button class="btn danger small" data-clubact="delete">' + F.icon('trash') + ' ' + E(t('clubDelete')) + '</button>' : '') +
      '</div></div>' +
      '<div class="card"><h3>' + F.icon('friends') + ' ' + E(t('clubMembers')) + ' <span class="muted small">' + c.memberCount + ' / ' + c.max + '</span></h3><div class="cards-list">';
    members.forEach(mem => {
      let actions = '';
      if (isAdmin && mem.role !== 'owner' && mem.id !== F.me.id) {
        if (isOwner) {
          actions += '<button class="btn tiny ' + (mem.role === 'admin' ? 'ghost' : 'primary') + '" data-clubact="' + (mem.role === 'admin' ? 'unadmin' : 'admin') + '" data-id="' + E(mem.id) + '">' +
            E(mem.role === 'admin' ? t('clubUnadmin') : t('clubMakeAdmin')) + '</button> ';
        }
        if (mem.role !== 'admin' || isOwner) {
          actions += '<button class="btn tiny ghost danger" data-clubact="kick" data-id="' + E(mem.id) + '">' + E(t('clubKick')) + '</button>';
        }
      }
      h += '<div class="pcard"><span data-clubact="view" data-id="' + E(mem.id) + '" style="display:inline-flex;cursor:pointer">' + F.avatar(mem, 40) + '</span>' +
        '<div class="pcard-main" data-clubact="view" data-id="' + E(mem.id) + '" style="cursor:pointer"><b>' + E(mem.name) + '</b><span class="muted small">@' + E(mem.username) + '</span></div>' +
        roleBadge(mem.role) + actions + '</div>';
    });
    h += '</div></div></div>';
    root.innerHTML = h;
    F.viewClick(root, async (e) => {
      const el = e.target.closest('[data-clubact]'); if (!el) return;
      const act = el.dataset.clubact, uid = el.dataset.id;
      try {
        if (act === 'back') { F.clubId = null; F.views.clubs(); return; }
        if (act === 'view') { if (uid && uid !== F.me.id) F.openUserProfile(uid); return; }
        if (act === 'edit') { openClubForm(c, () => F.views.clubs()); return; }
        if (act === 'join') {
          const res = await F.api('/clubs/' + encodeURIComponent(id) + '/join', 'POST');
          if (!res.ok) return F.toastErr(res.error);
          F.toast(t('clubJoined'), 'ok');
          F.views.clubs();
          return;
        }
        if (act === 'leave') {
          if (!(await F.confirm(t('clubLeave'), t('clubLeaveConfirm'), t('clubLeave'), true))) return;
          const res = await F.api('/clubs/' + encodeURIComponent(id) + '/leave', 'POST');
          if (!res.ok) return F.toastErr(res.error);
          F.toast(t('saved'), 'ok');
          F.views.clubs();
          return;
        }
        if (act === 'delete') {
          if (!(await F.confirm(t('clubDelete'), t('clubDeleteConfirm', { name: c.name }), t('clubDelete'), true))) return;
          const res = await F.api('/clubs/' + encodeURIComponent(id), 'DELETE');
          if (!res.ok) return F.toastErr(res.error);
          F.clubId = null;
          F.toast(t('saved'), 'ok');
          F.views.clubs();
          return;
        }
        if (act === 'admin' || act === 'unadmin') {
          const res = await F.api('/clubs/' + encodeURIComponent(id) + '/admin', 'POST', { userId: uid, admin: act === 'admin' });
          if (!res.ok) return F.toastErr(res.error);
          F.toast(t('saved'), 'ok');
          F.views.clubs();
          return;
        }
        if (act === 'kick') {
          if (!(await F.confirm(t('clubKick'), t('clubKickConfirm'), t('clubKick'), true))) return;
          const res = await F.api('/clubs/' + encodeURIComponent(id) + '/kick', 'POST', { userId: uid });
          if (!res.ok) return F.toastErr(res.error);
          F.toast(t('saved'), 'ok');
          F.views.clubs();
          return;
        }
      } catch (err) { F.toastErr(typeof err === 'string' ? err : 'BAD'); }
    });
  }

  /* ---------- Gazete ---------- */
  F.views.newspaper = async () => {
    const root = $('#view');
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    const r = await F.api('/newspaper');
    if (!r.ok) { root.innerHTML = '<div class="empty">' + E(F.err(r.error)) + '</div>'; return; }
    const d = r.data, posts = d.posts || [], bdays = d.birthdays || [];
    const range = F.fmtDate(d.weekStart) + ' – ' + F.fmtDate((d.weekEnd || 0) - 1);
    let h = '<div class="page"><div class="paper"><header class="paper-head">' +
      '<div class="paper-top">' + E(t('newspaperKicker')) + '</div>' +
      '<h1 class="paper-title">' + E(t('newspaperTitle')) + '</h1>' +
      '<div class="paper-sub">' + E(range) + '</div></header>';
    if (bdays.length) {
      h += '<section class="paper-bdays"><h2 class="paper-bday-title">' + F.icon('heart') + ' ' + E(t('newspaperBirthdays')) + '</h2><div class="paper-bday-list">';
      bdays.forEach(u => {
        const bd = u.birthday || {};
        const when = u.daysUntil === 0 ? t('birthdayToday') : t('birthdayIn', { n: u.daysUntil });
        h += '<div class="paper-bday" data-paper-user="' + E(u.id) + '">' + F.avatar(u, 42) +
          '<div class="pcard-main"><b>' + E(u.name) + '</b><span class="muted small">' + E(bd.day + ' ' + t('month_' + bd.month)) + '</span></div>' +
          '<span class="paper-bday-when' + (u.daysUntil === 0 ? ' today' : '') + '">' + E(when) + '</span></div>';
      });
      h += '</div></section>';
    }
    const bwins = d.badgeWinners || [];
    if (bwins.length) {
      const bmap = {};
      ((F.catalog && F.catalog.badges) || []).forEach(b => { bmap[b.id] = b; });
      h += '<section class="paper-bdays paper-winners"><h2 class="paper-bday-title">' + F.icon('crown') + ' ' + E(t('newspaperBadges')) + '</h2><div class="paper-bday-list">';
      bwins.forEach(w => {
        (w.winners || []).forEach(x => {
          const bd = bmap[x.badgeId];
          const bname = bd ? lname(bd.name) : x.badgeId;
          h += '<div class="paper-bday" data-paper-user="' + E(x.id) + '">' + F.avatar(x, 42) +
            '<div class="pcard-main"><b>' + E(bname) + '</b><span class="muted small">' + E(x.name) + ' • ' + E(t('votesCount', { n: x.votes })) + ' • ' + E(F.fmtDate(w.periodEnd)) + '</span></div></div>';
        });
      });
      h += '</div></section>';
    }
    const voting = d.voting || {};
    let vh = '';
    [['drama', 'votingDrama', 'fire'], ['it', 'votingIt', 'sparkle']].forEach(([type, key, ic]) => {
      const v = voting[type];
      if (!v) return;
      vh += '<div class="paper-vote-block"><h3 class="paper-bday-title" style="font-size:19px">' + F.icon(ic) + ' ' + E(t(key)) + '</h3>';
      if (!v.open) {
        vh += '<p class="paper-vote-note">' + E(t('votingNotOpen', { date: F.fmtDate(v.opensAt) })) + '</p>';
      } else if (v.votedFor) {
        vh += '<p class="paper-vote-note">' + E(t('votedFor')) + ': ' + E(v.votedForName || '') + '</p>';
      } else {
        vh += '<p class="paper-vote-note">' + E(t('votingOpenUntil', { date: F.fmtDate(v.closesAt) })) + '</p><div class="paper-vote-grid">';
        (v.candidates || []).forEach(c => {
          vh += '<div class="paper-vote-card">' + F.avatar(c, 46) + '<b>' + E(c.name) + '</b>' +
            '<button class="btn small primary" data-vote-type="' + E(type) + '" data-vote-id="' + E(c.id) + '">' + E(t('votingPick')) + '</button></div>';
        });
        vh += '</div>';
        if (!(v.candidates || []).length) vh += '<p class="paper-vote-note">' + E(t('none')) + '</p>';
      }
      vh += '</div>';
    });
    if (vh) {
      h += '<section class="paper-bdays paper-voting"><h2 class="paper-bday-title">' + F.icon('crown') + ' ' + E(t('votingTitle')) + '</h2>' + vh + '</section>';
    }
    if (!posts.length) {
      h += '<div class="paper-empty">' + E(t('newspaperEmpty')) + '</div>';
    } else {
      h += '<div class="paper-list">';
      posts.forEach((p, i) => {
        const a = p.author;
        const isVideo = /^data:video|\.(mp4|webm)(\?|$)/i.test(p.media || '');
        const media = isVideo ? '<video src="' + E(p.media) + '" controls playsinline></video>' : '<img src="' + E(p.media) + '" alt="">';
        h += '<article class="paper-post"><div class="paper-rank">' + (i + 1) + '</div>' +
          '<div class="paper-post-head" data-paper-user="' + E(a.id) + '">' + F.avatar(a, 38) +
          '<div class="pcard-main"><b>' + E(a.name) + '</b><span class="muted small">@' + E(a.username) + ' • ' + E(F.fmtDate(p.ts, true)) + '</span></div>' +
          '<span class="paper-likes">' + F.icon('heart') + ' ' + F.fmt(p.likes) + '</span></div>' +
          '<div class="paper-media">' + media + '</div>' +
          (p.caption ? '<p class="paper-cap">' + F.linkify(p.caption) + '</p>' : '') + '</article>';
      });
      h += '</div>';
    }
    h += '</div></div>';
    root.innerHTML = h;
    F.viewClick(root, async (e) => {
      const vb = e.target.closest('[data-vote-type]');
      if (vb) {
        const r = await F.api('/badges/vote', 'POST', { type: vb.dataset.voteType, targetId: vb.dataset.voteId });
        if (!r.ok) return F.toastErr(r.error);
        F.toast(t('voted'), 'ok');
        F.views.newspaper();
        return;
      }
      const el = e.target.closest('[data-paper-user]');
      if (el && el.dataset.paperUser) F.openUserProfile(el.dataset.paperUser);
    });
  };
})();
