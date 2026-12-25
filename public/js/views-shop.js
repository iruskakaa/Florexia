/* Florexia - mağaza, gardırop, görevler */
(function () {
  const F = window.F;
  const E = F.esc;
  const $ = F.$;

  F.catOf = (id) => id.startsWith('frame_') ? 'frame' : id.startsWith('hair_') ? 'hair' : id.startsWith('shoes_') ? 'shoes' : id.startsWith('weapon_') ? 'weapon' : id.startsWith('knife_') ? 'knife' : id.startsWith('ring_') ? 'ring' : id.startsWith('gift_') ? 'gift' : id.startsWith('upgrade_') ? 'upgrade' : 'other';
  const catIcon = { hair: 'sparkle', shoes: 'sparkle', weapon: 'gun', knife: 'knife', ring: 'ring', upgrade: 'heart', frame: 'image' };

  function avPreview(frameId) {
    const m = F.me;
    return F.avatar({ name: m.name, avatar: m.avatar, frame: frameId || (m.equipped && m.equipped.frame), gender: m.gender }, 64);
  }
  function itemVisual(it) {
    const cat = F.catOf(it.id);
    if (cat === 'frame') return avPreview(it.id);
    if (cat === 'gift') return '<div class="gi-big">' + F.icon(it.icon || 'gift') + '</div>';
    if (cat === 'ring') return '<div class="gi-big ring-big">' + F.ringStars(it.id) + '</div>';
    return '<div class="gi-big">' + F.icon(catIcon[cat] || 'sparkle') + '</div>';
  }
  function isOwned(it) {
    const cat = F.catOf(it.id);
    const inv = F.me.inventory || {};
    if (cat === 'frame') return (inv.frames || []).includes(it.id);
    if (cat === 'hair') return (inv.hairs || []).includes(it.id);
    if (cat === 'shoes') return (inv.shoes || []).includes(it.id);
    if (cat === 'weapon') return (inv.weapons || []).includes(it.id);
    if (cat === 'knife') return (inv.knives || []).includes(it.id);
    if (cat === 'upgrade') return !!F.me.extraMarriageSlot;
    return false;
  }

  /* ============================ MAĞAZA ============================ */
  F.views.shop = async () => {
    if (!F.catalog || !F.catalog.shop) await F.ensureCatalog();
    const root = $('#view');
    const filter = F.shopFilter || 'all';
    const cats = [['all', 'catAll'], ['frame', 'catFrame'], ['hair', 'catHair'], ['shoes', 'catShoes'], ['weapon', 'catWeapon'], ['knife', 'catKnife'], ['ring', 'catRing'], ['gift', 'catGift'], ['upgrade', 'catUpgrade']];
    let items = F.catalog.shop.filter(it => it.id.startsWith('ring_') || it.price > 0 || it.questOnly);
    if (filter === 'all') items = items.filter(it => F.catOf(it.id) !== 'gift');
    else items = items.filter(it => F.catOf(it.id) === filter);

    let h = '<div class="page"><div class="row between wrap"><h2>' + F.icon('shop', 'h-ic') + '<span>' + E(t('shopTitle')) + '</span></h2><span class="badge lv">' + F.icon('diamond') + ' ' + F.fmt(F.me.diamonds) + '</span></div>' +
      '<div class="tabs">' + cats.map(([k, key]) => '<button class="tab ' + (filter === k ? 'active' : '') + '" data-shopcat="' + k + '">' + E(t(key)) + '</button>').join('') + '</div>';
    if (filter === 'ring') h += '<p class="muted small">' + F.icon('ring') + ' ' + E(t('ringsNote')) + '</p>';
    if (filter === 'gift') h += '<p class="muted small">' + F.icon('gift') + ' ' + E(t('giftsNote')) + '</p>';
    if (filter === 'upgrade') h += '<p class="muted small">' + F.icon('heart') + ' ' + E(t('slotLocked')) + ' — 100 ' + F.icon('diamond') + '</p>';

    h += '<div class="shop-grid">';
    items.forEach(it => {
      const cat = F.catOf(it.id);
      let foot = '';
      if (it.questOnly) foot = '<span class="muted small">' + F.icon('leaderboard') + ' ' + E(t('questOnly')) + '</span>';
      else if (cat === 'gift') foot = '<span class="price">' + F.icon('diamond') + ' ' + it.price + '</span><span class="muted small">+' + it.fame + ' ' + F.icon('fame') + '</span>';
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
        '<div class="si-name">' + E(lname(it.name)) + '</div>' +
        (it.desc ? '<div class="muted small">' + E(lname(it.desc)) + '</div>' : '') +
        '<div class="si-foot">' + foot + '</div></div>';
    });
    if (!items.length) h += '<p class="muted center">' + E(t('none')) + '</p>';
    h += '</div></div>';
    root.innerHTML = h;

    root.querySelectorAll('[data-shopcat]').forEach(b => b.addEventListener('click', () => { F.shopFilter = b.dataset.shopcat; F.views.shop(); }));
    root.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', async () => {
      const id = b.dataset.buy;
      const r = await F.api('/shop/buy', 'POST', { itemId: id });
      if (!r.ok) return F.toastErr(r.error);
      if (r.data.user) F.setMe(r.data.user);
      F.toast(F.catOf(id) === 'upgrade' ? t('unlockSuccess') : t('buySuccess'), 'ok');
      F.views.shop();
    }));
  };

  /* ============================ GARDIROP ============================ */
  F.views.wardrobe = async () => {
    if (!F.catalog || !F.catalog.shop) await F.ensureCatalog();
    const root = $('#view');
    const cat = F.wardrobeCat || 'frames';
    const cats = [['frames', 'catFrames', 'frame'], ['hair', 'catHair', 'hair'], ['shoes', 'catShoes', 'shoes'], ['skins', 'catSkins', 'skin'], ['weapons', 'catWeapons', 'weapon'], ['knives', 'catKnives', 'knife']];
    const cur = cats.find(c => c[0] === cat) || cats[0];
    const slot = cur[2];
    const eq = F.me.equipped || {};

    let items;
    if (slot === 'skin') {
      items = (F.catalog.skins || []).map(s => ({ id: s.id, name: s.name, free: true, color: s.color }));
    } else {
      items = F.catalog.shop.filter(it => F.catOf(it.id) === slot);
    }

    let h = '<div class="page"><div class="row between wrap"><h2>' + F.icon('wardrobe', 'h-ic') + '<span>' + E(t('wardrobeTitle')) + '</span></h2><span class="badge lv">' + F.icon('diamond') + ' ' + F.fmt(F.me.diamonds) + '</span></div>' +
      '<div class="tabs">' + cats.map(([k, key]) => '<button class="tab ' + (cat === k ? 'active' : '') + '" data-wcat="' + k + '">' + E(t(key)) + '</button>').join('') + '</div>';
    if (slot === 'skin') h += '<p class="muted small">' + E(t('skinsFree')) + '</p>';
    h += '<div class="shop-grid">';
    items.forEach(it => {
      const owned = it.free || isOwned(it);
      const equipped = eq[slot] === it.id;
      let visual;
      if (slot === 'skin') visual = '<div class="skin-dot" style="background:' + E(it.color) + '"></div>';
      else if (slot === 'frame') visual = avPreview(it.id);
      else visual = itemVisual(it);
      let foot;
      if (equipped) foot = '<span class="badge on">' + F.icon('check') + ' ' + E(t('equipped')) + '</span>';
      else if (owned) foot = '<button class="btn small primary" data-equip="' + E(it.id) + '" data-slot="' + E(slot) + '">' + E(t('equip')) + '</button>';
      else foot = '<span class="muted small">' + F.icon('lock') + ' ' + E(t('notOwned')) + '</span><span class="muted small">' + F.icon('diamond') + ' ' + F.fmt(it.price) + '</span>';
      h += '<div class="shop-item ' + (equipped ? 'owned equipped' : '') + '">' +
        '<div class="si-visual">' + visual + '</div>' +
        '<div class="si-name">' + E(lname(it.name)) + '</div>' +
        '<div class="si-foot">' + foot + '</div></div>';
    });
    h += '</div></div>';
    root.innerHTML = h;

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
    let h = '<div class="page"><h2>' + F.icon('quests', 'h-ic') + '<span>' + E(t('questsTitle')) + '</span></h2><p class="muted small">' + E(t('questsHint')) + '</p><div class="cards-list">';
    (F.me.quests || []).forEach(q => {
      const def = defs[q.id];
      if (!def) return;
      const pct = Math.min(100, Math.round((q.progress / def.target) * 100));
      let reward = '';
      if (def.reward.diamonds) reward += '<span class="badge lv">' + F.icon('diamond') + ' ' + E(t('rewardDiamonds', { n: def.reward.diamonds })) + '</span> ';
      if (def.reward.frame) {
        const fr = F.item(def.reward.frame);
        reward += '<span class="badge lv">' + F.icon('image') + ' ' + E(t('rewardFrame', { name: fr ? lname(fr.name) : def.reward.frame })) + '</span> ';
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
    h += '</div></div>';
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
