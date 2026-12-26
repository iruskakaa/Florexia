/* Florexia - anonim itiraflar (beğeni + anonim yanıtlar) */
(function () {
  const F = window.F;
  const E = F.esc;
  const $ = F.$;

  function repliesHTML(replies) {
    replies = Array.isArray(replies) ? replies : [];
    if (!replies.length) return '';
    return '<div class="conf-replies">' + replies.map(r =>
      '<div class="conf-reply"><div class="conf-reply-head"><span class="badge lv">' + F.icon('confession') + ' ' + E(t('confessionAnon')) + '</span>' +
      '<span class="muted small">' + E(F.fmtDate(r.ts, true)) + '</span></div>' +
      '<div class="conf-reply-text">' + E(r.text) + '</div></div>'
    ).join('') + '</div>';
  }

  function cardHTML(c) {
    const likes = c.likes || 0;
    const liked = !!c.likedByMe;
    const replies = Array.isArray(c.replies) ? c.replies : [];
    return '<div class="card conf-card" data-conf="' + E(c.id) + '">' +
      '<div class="row between center wrap gap"><span class="badge lv">' + F.icon('confession') + ' ' + E(t('confessionAnon')) + '</span>' +
      '<span class="muted small">' + E(F.fmtDate(c.ts, true)) + '</span></div>' +
      '<p class="conf-text">' + E(c.text) + '</p>' +
      '<div class="conf-actions">' +
      '<button type="button" class="pill-btn conf-like ' + (liked ? 'liked' : '') + '" data-conf-like="' + E(c.id) + '">' + (liked ? F.icon('heart') : F.icon('heart', 'off')) + ' <span class="conf-like-n">' + likes + '</span></button>' +
      '<button type="button" class="pill-btn" data-conf-reply-toggle="' + E(c.id) + '">' + F.icon('messages') + ' ' + E(t('confessionReply')) + '</button>' +
      '</div>' +
      '<div class="conf-replies-wrap" data-conf-replies="' + E(c.id) + '">' + repliesHTML(replies) + '</div>' +
      '<div class="conf-reply-box hidden" data-conf-replybox="' + E(c.id) + '">' +
      '<input class="conf-reply-input" maxlength="200" placeholder="' + E(t('confessionReplyPlaceholder')) + '">' +
      '<button type="button" class="btn small primary" data-conf-reply-send="' + E(c.id) + '">' + E(t('send')) + '</button>' +
      '</div></div>';
  }

  F.views.confessions = async () => {
    const root = $('#view');
    root.innerHTML = '<div class="loading">' + E(t('loading')) + '</div>';
    const r = await F.api('/confessions');
    if (!r.ok) { root.innerHTML = '<div class="empty">' + E(F.err(r.error)) + '</div>'; return; }
    const list = r.data.confessions || [];
    let h = '<div class="page"><h2>' + F.icon('confession', 'h-ic') + '<span>' + E(t('confessionsTitle')) + '</span></h2>' +
      '<p class="muted small">' + E(t('confessionsSub')) + '</p>' +
      '<div class="card conf-form"><textarea id="confText" rows="3" maxlength="280" placeholder="' + E(t('confessionPlaceholder')) + '"></textarea>' +
      '<div class="row between center gap mt-8"><span class="badge lv">' + F.icon('confession') + ' ' + E(t('confessionAnon')) + '</span>' +
      '<button class="btn primary small" id="confSend">' + F.icon('edit') + ' ' + E(t('confessionSend')) + '</button></div></div>';
    if (!list.length) h += '<div class="card"><p class="muted center">' + E(t('confessionEmpty')) + '</p></div>';
    h += '<div class="cards-list">' + list.map(cardHTML).join('') + '</div></div>';
    root.innerHTML = h;
    const ta = root.querySelector('#confText'), btn = root.querySelector('#confSend');
    if (btn) btn.addEventListener('click', async () => {
      const text = ta.value.trim();
      if (text.length < 5) return F.toastErr('CONF_SHORT');
      btn.disabled = true;
      const res = await F.api('/confessions', 'POST', { text });
      btn.disabled = false;
      if (!res.ok) return F.toastErr(res.error);
      F.toast(t('confessionSent'), 'ok');
      F.views.confessions();
    });

    F.viewClick(root, async (e) => {
      try {
        const likeBtn = e.target.closest('[data-conf-like]');
        if (likeBtn) {
          const id = likeBtn.dataset.confLike;
          const res = await F.api('/confessions/' + id + '/like', 'POST');
          if (!res.ok) return F.toastErr(res.error);
          const c = res.data.confession || {};
          likeBtn.classList.toggle('liked', !!res.data.liked);
          likeBtn.innerHTML = (res.data.liked ? F.icon('heart') : F.icon('heart', 'off')) + ' <span class="conf-like-n">' + (res.data.likes != null ? res.data.likes : (c.likes || 0)) + '</span>';
          return;
        }
        const tg = e.target.closest('[data-conf-reply-toggle]');
        if (tg) {
          const box = root.querySelector('[data-conf-replybox="' + tg.dataset.confReplyToggle + '"]');
          if (box) {
            box.classList.toggle('hidden');
            if (!box.classList.contains('hidden')) { const inp = box.querySelector('input'); if (inp) inp.focus(); }
          }
          return;
        }
        const send = e.target.closest('[data-conf-reply-send]');
        if (send) {
          if (send.disabled) return;
          const id = send.dataset.confReplySend;
          const box = root.querySelector('[data-conf-replybox="' + id + '"]');
          const inp = box && box.querySelector('input');
          const text = inp ? inp.value.trim() : '';
          if (!text) return;
          send.disabled = true;
          const res = await F.api('/confessions/' + id + '/reply', 'POST', { text });
          send.disabled = false;
          if (!res.ok) return F.toastErr(res.error);
          const c = res.data.confession || {};
          const wrap = root.querySelector('[data-conf-replies="' + id + '"]');
          if (wrap) wrap.innerHTML = repliesHTML(c.replies);
          if (box) { box.classList.add('hidden'); if (inp) inp.value = ''; }
          F.toast(t('saved'), 'ok');
          return;
        }
      } catch (err) { F.toastErr(typeof err === 'string' ? err : 'BAD'); }
    });
  };
})();
