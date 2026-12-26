/* Florexia - anonim itiraflar */
(function () {
  const F = window.F;
  const E = F.esc;
  const $ = F.$;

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
    h += '<div class="cards-list">' + list.map(c =>
      '<div class="card conf-card"><div class="row between center wrap gap"><span class="badge lv">' + F.icon('confession') + ' ' + E(t('confessionAnon')) + '</span>' +
      '<span class="muted small">' + E(F.fmtDate(c.ts, true)) + '</span></div>' +
      '<p class="conf-text">' + E(c.text) + '</p></div>').join('') + '</div></div>';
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
  };
})();
