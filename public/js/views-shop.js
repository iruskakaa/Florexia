/* Florexia - mağaza, gardırop, görevler */
(function () {
  const F = window.F;
  const E = F.esc;
  const $ = F.$;

  F.catOf = (id) => id.startsWith('frame_') ? 'frame' : id.startsWith('hat_') ? 'hat' : id.startsWith('shoe_') ? 'shoe' : id.startsWith('ring_') ? 'ring' : id.startsWith('gift_') ? 'gift' : id.startsWith('upgrade_') ? 'upgrade' : 'other';

  function avPreview(frameId) {
    const m = F.me;
    return F.avatar({ name: m.name, avatar: F.previewAvatarSrc(m.avatar), frame: frameId || (m.equipped && m.equipped.frame), gender: m.gender }, 64);
  }
  /* Büyük avatarın küçük kopyası hazır olunca kartlardaki önizlemeleri güncelle */
  function hydratePreviews(root) {
    const a = (F.me && F.me.avatar) || '';
    if (a.length <= F.BIG_AVATAR || (F.thumbFor === a && F.thumb)) return;
    F.makeAvatarThumb(a, (url) => {
      if (!document.body.contains(root)) return;
      root.querySelectorAll('.shop-item .si-visual .av-core').forEach(c => {
        let im = c.querySelector('img');
        if (!im) { c.innerHTML = ''; im = document.createElement('img'); c.appendChild(im); }
        im.alt = '';
        im.src = url;
      });
    });
  }
  /* Şapka önizlemesi: küçük karakter başı, şapka kafaya oturmuş halde */
  function hatPreview(hatId) {
    try {
      const cv = document.createElement('canvas'); cv.width = 96; cv.height = 104;
      const c = cv.getContext('2d');
      F.drawChar(c, { x: 48, y: 100, body: '#9c1730', head: '#f6cfa8', hat: hatId, t: 0, height: 92 });
      return '<img class="hat-pv" src="' + cv.toDataURL() + '" alt="">';
    } catch (e) { return '<div class="gi-big">' + F.icon('sparkle') + '</div>'; }
  }
  function itemVisual(it) {
    const cat = F.catOf(it.id);
    if (cat === 'frame') return avPreview(it.id);
    if (cat === 'gift') return '<div class="gi-big">' + F.icon(it.icon || 'gift') + '</div>';
    if (cat === 'ring') return '<div class="gi-big ring-big">' + F.ringStars(it.id) + '</div>';
    if (cat === 'hat') return hatPreview(it.id);
    if (cat === 'shoe') {
      /* Satır içi SVG: görsel isteği/önbellek sorunu olmadan her telefonda görünür */
      if (F.SHOE_SVG && F.SHOE_SVG[it.id]) return F.SHOE_SVG[it.id];
      return '<img class="shoe-pv" width="72" height="72" src="/img/shoes/' + E(it.id) + '.svg?v=3" alt="">';
    }
    if (cat === 'color') return '<div class="skin-dot" style="background:' + E(it.color) + '"></div>';
    if (cat === 'skin') return '<div class="skin-dot" style="background:' + E(it.color) + '"></div>';
    return '<div class="gi-big">' + F.icon('sparkle') + '</div>';
  }
  function isOwned(it) {
    const cat = F.catOf(it.id);
    const inv = F.me.inventory || {};
    if (cat === 'frame') return (inv.frames || []).includes(it.id);
    if (cat === 'hat') return (inv.hats || []).includes(it.id);
    if (cat === 'shoe') return (inv.shoes || []).includes(it.id);
    return false;
  }

  /* ============================ MAĞAZA ============================ */
  F.views.shop = async () => {
    if (!F.catalog || !F.catalog.shop) await F.ensureCatalog();
    const root = $('#view');
    const filter = ['all', 'frame', 'hat', 'shoe', 'ring'].includes(F.shopFilter) ? F.shopFilter : 'all';
    const cats = [['all', 'catAll'], ['frame', 'catFrame'], ['hat', 'catHats'], ['shoe', 'catShoes'], ['ring', 'catRing']];
    let items = F.catalog.shop.filter(it => ['frame', 'hat', 'shoe', 'ring'].includes(F.catOf(it.id)) && !it.questOnly);
    if (filter !== 'all') items = items.filter(it => F.catOf(it.id) === filter);

    let h = '<div class="page"><div class="row between wrap"><h2>' + F.icon('shop', 'h-ic') + '<span>' + E(t('shopTitle')) + '</span></h2><span class="badge lv">' + F.icon('diamond') + ' ' + F.fmt(F.me.diamonds) + '</span></div>' +
      '<div class="tabs">' + cats.map(([k, key]) => '<button class="tab ' + (filter === k ? 'active' : '') + '" data-shopcat="' + k + '">' + E(t(key)) + '</button>').join('') + '</div>';

    h += '<div class="shop-grid">';
    items.forEach(it => {
      const cat = F.catOf(it.id);
      const nm = it.name ? lname(it.name) : '';
      let foot = '';
      if (it.questOnly) foot = '<span class="muted small">' + F.icon('leaderboard') + ' ' + E(t('questOnly')) + '</span>';
      else if (cat === 'ring') {
        const count = ((F.me.inventory.rings || []).filter(x => x === it.id)).length;
        foot = '<div class="row gap center"><span class="price">' + F.icon('diamond') + ' ' + F.fmt(it.price) + '</span>' + (count ? '<span class="badge on">×' + count + '</span>' : '') + '</div>' +
          '<button class="btn small primary" data-buy="' + E(it.id) + '">' + E(t('buy')) + '</button>';
      } else if (isOwned(it)) {
        foot = '<span class="badge on">' + F.icon('check') + ' ' + E(t('owned')) + '</span>';
      } else {
        foot = '<span class="price">' + F.icon('diamond') + ' ' + F.fmt(it.price) + '</span><button class="btn small primary" data-buy="' + E(it.id) + '">' + E(t('buy')) + '</button>';
      }
      h += '<div class="shop-item ' + (isOwned(it) ? 'owned' : '') + '">' +
        '<div class="si-visual">' + itemVisual(it) + '</div>' +
        (nm ? '<div class="si-name">' + E(nm) + '</div>' : '') +
        (it.desc ? '<div class="muted small">' + E(lname(it.desc)) + '</div>' : '') +
        '<div class="si-foot">' + foot + '</div></div>';
    });
    if (!items.length) h += '<p class="muted center">' + E(t('none')) + '</p>';
    h += '</div></div>';
    root.innerHTML = h;
    hydratePreviews(root);

    root.querySelectorAll('[data-shopcat]').forEach(b => b.addEventListener('click', () => { F.shopFilter = b.dataset.shopcat; F.views.shop(); }));
    root.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.buy;
      const r = await F.api('/shop/buy', 'POST', { itemId: id });
      if (!r.ok) return F.toastErr(r.error);
      if (r.data.user) F.setMe(r.data.user);
      F.toast(t('buySuccess'), 'ok');
      F.views.shop();
    }));
  };

  /* ============================ GARDIROP ============================ */
  F.views.wardrobe = async () => {
    if (!F.catalog || !F.catalog.shop) await F.ensureCatalog();
    const root = $('#view');
    const cats = [['colors', 'catColors', 'color'], ['frames', 'catFrames', 'frame'], ['hats', 'catHats', 'hat'], ['shoes', 'catShoes', 'shoe']];
    const cat = cats.some(c => c[0] === F.wardrobeCat) ? F.wardrobeCat : 'colors';
    const cur = cats.find(c => c[0] === cat) || cats[0];
    const slot = cur[2];
    const eq = F.me.equipped || {};

    let items;
    if (slot === 'skin') {
      items = (F.catalog.skins || []).map(s => ({ id: s.id, name: s.name, color: s.color }));
    } else if (slot === 'color') {
      items = (F.catalog.colors || F.COLORS.map(c => ({ id: c.id, color: c.color, name: { tr: c.id, en: c.id } })));
    } else if (slot === 'hat') {
      items = (F.catalog.hats || []).filter(hh => (F.me.inventory.hats || []).includes(hh.id)).map(hh => ({ id: hh.id, name: hh.name }));
    } else if (slot === 'shoe') {
      items = [{ id: 'shoe_none' }].concat(
        (F.catalog.shoes || []).filter(sh => sh.id !== 'shoe_none' && (F.me.inventory.shoes || []).includes(sh.id))
      );
    } else {
      items = [{ id: 'frame_default', name: { tr: 'Çerçevesiz', en: 'No Frame' } }].concat(
        (F.catalog.frames || []).filter(it => (F.me.inventory.frames || []).includes(it.id))
      );
    }

    let h = '<div class="page"><div class="row between wrap"><h2>' + F.icon('wardrobe', 'h-ic') + '<span>' + E(t('wardrobeTitle')) + '</span></h2><span class="badge lv">' + F.icon('diamond') + ' ' + F.fmt(F.me.diamonds) + '</span></div>' +
      '<div class="tabs">' + cats.map(([k, key]) => '<button class="tab ' + (cat === k ? 'active' : '') + '" data-wcat="' + k + '">' + E(t(key)) + '</button>').join('') + '</div>';
    h += '<div class="shop-grid">';
    items.forEach(it => {
      const equipped = eq[slot] === it.id;
      const nm = it.name ? lname(it.name) : '';
      const visual = slot === 'frame' ? avPreview(it.id) : itemVisual(it);
      let foot;
      if (equipped) foot = '<span class="badge on">' + F.icon('check') + ' ' + E(t('equipped')) + '</span>';
      else foot = '<button class="btn small primary" data-equip="' + E(it.id) + '" data-slot="' + E(slot) + '">' + E(t('equip')) + '</button>';
      h += '<div class="shop-item ' + (equipped ? 'owned equipped' : 'owned') + '">' +
        '<div class="si-visual">' + visual + '</div>' +
        (nm ? '<div class="si-name">' + E(nm) + '</div>' : '') +
        '<div class="si-foot">' + foot + '</div></div>';
    });
    if (!items.length) h += '<p class="muted center">' + E(t('wardrobeEmpty')) + '</p>';
    h += '</div></div>';
    root.innerHTML = h;
    hydratePreviews(root);

    root.querySelectorAll('[data-wcat]').forEach(b => b.addEventListener('click', () => { F.wardrobeCat = b.dataset.wcat; F.views.wardrobe(); }));
    root.querySelectorAll('[data-equip]').forEach(b => b.addEventListener('click', async () => {
      const r = await F.api('/equip', 'POST', { slot: b.dataset.slot, itemId: b.dataset.equip });
      if (!r.ok) return F.toastErr(r.error);
      if (r.data.user) F.setMe(r.data.user);
      F.toast(t('equippedNow'), 'ok');
      F.renderChrome();
      F.views.wardrobe();
    }));
  };

  /* ============================ GÖREVLER ============================ */
  F.views.quests = async () => {
    if (!F.catalog || !F.catalog.quests) await F.ensureCatalog();
    const root = $('#view');
    const defs = {};
    (F.catalog.quests || []).forEach(q => { defs[q.id] = q; });
    let h = '<div class="page"><h2>' + F.icon('quests', 'h-ic') + '<span>' + E(t('questsTitle')) + '</span></h2><div class="cards-list">';
    (F.me.quests || []).forEach(q => {
      const def = defs[q.id];
      if (!def) return;
      const pct = Math.min(100, Math.round((q.progress / def.target) * 100));
      let reward = '';
      if (def.reward.diamonds) reward += '<span class="badge lv">' + F.icon('diamond') + ' ' + E(t('rewardDiamonds', { n: def.reward.diamonds })) + '</span> ';
      if (def.reward.frame) {
        reward += '<span class="badge lv">' + F.icon('image') + ' ' + E(t('rewardFrame')) + '</span> ';
      }
      h += '<div class="card quest ' + (q.done ? 'done' : '') + '">' +
        '<div class="row between wrap"><b>' + E(lname(def.text)) + '</b>' + reward + '</div>' +
        '<div class="progress"><div class="progress-bar" style="width:' + pct + '%"></div></div>' +
        '<div class="row between"><span class="muted small">' + q.progress + ' / ' + def.target + '</span>' +
        (q.done
          ? '<button class="btn small primary" data-claim="' + E(q.id) + '">' + F.icon('gift') + ' ' + E(t('claim')) + '</button>'
          : '<span class="muted small">' + F.icon('hourglass') + ' ' + E(t('inProgress')) + '</span>') +
        '</div></div>';
    });
    const ms = (F.catalog.quests || []).filter(q => q.milestone);
    if (ms.length) {
      const wins = { win_sheriff: F.me.sheriffWins || 0, win_killer: F.me.killerWins || 0 };
      h += '</div><h2 class="mt-16">' + F.icon('crown', 'h-ic') + '<span>' + E(t('milestoneTitle')) + '</span></h2><div class="cards-list">';
      ms.forEach(def => {
        const cur = Math.min(def.target, wins[def.type] || 0);
        const pct = Math.min(100, Math.round((cur / def.target) * 100));
        const fid = def.reward && def.reward.frame;
        const owned = fid && (F.me.inventory.frames || []).includes(fid);
        h += '<div class="card quest ' + (owned ? 'done' : '') + '">' +
          '<div class="row between wrap"><b>' + E(lname(def.text)) + '</b><span class="badge lv">' + F.icon('image') + ' ' + E(t('rewardFrame')) + '</span></div>' +
          '<div class="progress"><div class="progress-bar" style="width:' + pct + '%"></div></div>' +
          '<div class="row between"><span class="muted small">' + F.fmt(cur) + ' / ' + F.fmt(def.target) + '</span>' +
          (owned ? '<span class="badge on">' + F.icon('check') + ' ' + E(t('milestoneEarned')) + '</span>' : '<span class="muted small">' + F.icon('hourglass') + ' ' + E(t('inProgress')) + '</span>') +
          '</div></div>';
      });
    }
    h += '</div><div class="card mt-16"><b>' + E(t('levelRewardsTitle')) + '</b><p class="muted small">' + E(t('levelRewardsNote')) + '</p></div></div>';
    root.innerHTML = h;
    root.querySelectorAll('[data-claim]').forEach(b => b.addEventListener('click', async () => {
      const r = await F.api('/quests/claim', 'POST', { questId: b.dataset.claim });
      if (!r.ok) return F.toastErr(r.error);
      if (r.data.user) F.setMe(r.data.user);
      F.toast(t('claimed'), 'ok');
      F.views.quests();
    }));
  };
})();
