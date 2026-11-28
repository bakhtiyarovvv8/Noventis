// Пара «ребёнок ↔ родитель»: создать пару, ссылка, статус, экран сравнения. Общий модуль для test.js (ребёнок) и parent.js (родитель).
// Нужны: common.js (tx, api, toast, escapeHtml), adaptive-tree.js (ADAPTIVE), data.js (FIELDS). adaptive-parent.js подгружается по требованию (PairKit.ensure()).
// Сервер: POST /api/pair, GET /api/pair/:token, POST /api/pair/:token/parent (см. server.js). Токен ребёнка хранится в localStorage 'kj_pair'.
const PairKit = (() => {
  const T3 = (ru, en, uz) => tx({ ru, en, uz });
  const KEY = 'kj_pair';
  const UI = k => tx(ADAPTIVE.PARENT.UI[k]);

  // подгружаем родительские тексты только там, где они нужны (детскому тесту они до результата не нужны)
  let loading = null;
  function ensure() {
    if (window.ADAPTIVE && ADAPTIVE.PARENT) return Promise.resolve();
    if (!loading) loading = new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = '/js/adaptive-parent.js';
      s.onload = ok; s.onerror = () => { loading = null; fail(new Error('parent_js')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  // ---------- токен ребёнка ----------
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && /^[0-9a-f]{32}$/.test(v.token || '') ? v : null; } catch { return null; } };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* приватный режим — просто не запомним */ } };
  const clear = () => { try { localStorage.removeItem(KEY); } catch {} };
  // подпись результата: чтобы новый тест не показывал пару от старого
  function sig(summary) {
    const s = JSON.stringify([summary.path || [], summary.answers || {}]);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h >>> 0);
  }
  const url = token => location.origin + '/parent?pair=' + token;

  // ---------- API ----------
  async function create(summary) {
    const r = await api('/api/pair', { method: 'POST', body: { answers: summary.answers || {}, summary } });
    if (!r.ok) return { error: r.status === 429 ? 'too_many' : 'server' };
    save({ token: r.data.token, sig: sig(summary), at: Date.now() });
    return { token: r.data.token };
  }
  async function fetchPair(token) {
    const r = await api('/api/pair/' + encodeURIComponent(token));
    return r.ok ? { data: r.data } : { error: r.status === 404 ? 'not_found' : r.status === 429 ? 'too_many' : 'server' };
  }
  async function sendParent(token, summary) {
    const r = await api('/api/pair/' + encodeURIComponent(token) + '/parent', { method: 'POST', body: { answers: summary.answers || {}, summary } });
    if (r.ok) return { ok: true };
    return { error: r.status === 409 ? 'already_answered' : r.status === 404 ? 'not_found' : r.status === 429 ? 'too_many' : 'server' };
  }

  // ---------- ссылка: скопировать / поделиться ----------
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* старые браузеры */ }
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
  async function copyLink(link) {
    const ok = await copy(link);
    toast(ok ? UI('linkCopied') : T3('Не удалось скопировать — выдели ссылку и скопируй вручную', 'Could not copy — select the link and copy it by hand', 'Nusxalab boʻlmadi — havolani belgilab, qoʻlda nusxalang'));
  }
  async function shareLink(link, text) {
    if (navigator.share) { try { await navigator.share({ title: 'Noventis', text, url: link }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    return copyLink(link);
  }
  const shareText = () => T3('Помоги мне с выбором направления: пройди короткий тест и ответь на вопросы обо мне.', 'Help me choose a field of study: take a short test and answer a few questions about me.', 'Yoʻnalish tanlashda menga yordam bering: qisqa testdan oʻting va men haqimda savollarga javob bering.');

  // Блок со ссылкой (ребёнок): поле со ссылкой + «Поделиться» + «Скопировать»
  function linkBoxHtml(token) {
    return `<div class="pc-link"><input class="input" readonly value="${escapeHtml(url(token))}" data-pair-link aria-label="${escapeHtml(T3('Ссылка для родителя', 'Link for a parent', 'Ota-ona uchun havola'))}">
      <div class="pc-link-btns">${navigator.share ? `<button type="button" class="btn btn-gold" data-pair-share>${T3('Поделиться', 'Share', 'Ulashish')} ↗</button>` : ''}
      <button type="button" class="btn ${navigator.share ? 'btn-ghost' : 'btn-gold'}" data-pair-copy>${T3('Скопировать ссылку', 'Copy link', 'Havolani nusxalash')}</button></div></div>`;
  }
  // Подключить кнопки внутри контейнера
  function wire(box, token) {
    const link = url(token);
    box.querySelector('[data-pair-copy]')?.addEventListener('click', () => copyLink(link));
    box.querySelector('[data-pair-share]')?.addEventListener('click', () => shareLink(link, shareText()));
    box.querySelector('[data-pair-link]')?.addEventListener('focus', e => e.target.select());
  }

  // ---------- сравнение ----------
  const hasField = id => Object.hasOwn(FIELDS, id);
  const clampPct = v => Math.min(100, Math.max(0, Math.round(Number(v) || 0)));
  const FIELD_NAME = id => (hasField(id) ? tx(FIELDS[id].name) : id);
  const chip = (id, cls = '') => `<span class="chip ${cls}">${escapeHtml(FIELD_NAME(id))}</span>`;
  const norm = v => [].concat(v === undefined ? [] : v).map(String).sort().join('|');

  // Процент совпадения (формула наша, простая): 70% — сколько направлений из топ-3 совпало, 30% — совпало ли главное направление
  function compare(child, parent) {
    const cs = child.summary || {}, ps = parent.summary || {};
    const ct = (cs.top || []).map(f => f.id).filter(hasField), pt = (ps.top || []).map(f => f.id).filter(hasField);
    const same = ct.filter(id => pt.includes(id));
    const topSame = !!ct.length && ct[0] === pt[0];
    const pct = Math.round(same.length / Math.max(ct.length, 1) * 70 + (topSame ? 30 : 0));
    // вопросы, на которые отвечали оба и ответы разные (тест подстраивается, поэтому набор вопросов у пары может отличаться)
    const ca = child.answers && Object.keys(child.answers).length ? child.answers : cs.answers || {};
    const pa = parent.answers && Object.keys(parent.answers).length ? parent.answers : ps.answers || {};
    const diffs = [];
    for (const id of Object.keys(ca)) {
      const node = ADAPTIVE.NODES[id];
      if (!(id in pa) || !node || node.dynamic || !node.options) continue;
      if (norm(ca[id]) === norm(pa[id])) continue;
      const all = node.options.concat(node.extra ? [node.extra] : []);
      const text = (v, isParent) => [].concat(v).map(x => { const o = all.find(o => o.v === x); return o ? tx(isParent ? ADAPTIVE.PARENT.optionText(node, o) : o.t) : ''; }).filter(Boolean).join(', ');
      const c = text(ca[id], false), p = text(pa[id], true);
      if (!c || !p) continue;
      diffs.push({ id, q: tx(ADAPTIVE.PARENT.forParent(node).q), c, p });
    }
    return { ct, pt, same, topSame, pct, onlyC: ct.filter(id => !pt.includes(id)), onlyP: pt.filter(id => !ct.includes(id)), diffs: diffs.slice(0, 8), cs, ps };
  }

  function sideCard(label, sub, summary) {
    const rows = (summary.top || []).filter(f => hasField(f.id)).map((f, i) => `<div class="pc-row"><span>${i + 1}. ${escapeHtml(FIELD_NAME(f.id))}</span><i><span style="width:${clampPct(f.pct)}%"></span></i><b>${clampPct(f.pct)}%</b></div>`).join('');
    return `<article class="card pc-side"><span class="kicker">${label}</span><h4 class="rank" style="margin:10px 0 14px">${sub}</h4>${rows}</article>`;
  }

  // Экран сравнения: data — ответ GET /api/pair/:token (parent не null)
  function compareHtml(data) {
    const r = compare(data.child, data.parent);
    const out = [];
    out.push(`<div class="result-head"><span class="kicker">Noventis</span><h1>${UI('compareTitle')}</h1></div>`);
    out.push(`<article class="card pc-pct"><b>${r.pct}%</b><div><h3>${UI('matchPct').replace('{n}', r.pct)}</h3><div class="meter"><div class="bar"><span data-w="${r.pct}"></span></div></div>${r.topSame ? `<p class="note" style="margin:10px 0 0">${UI('topSame')}</p>` : ''}</div></article>`);
    out.push(`<div class="pc-cols">${sideCard(UI('childLabel'), UI('childTop'), r.cs)}${sideCard(UI('parentLabel'), UI('parentTop'), r.ps)}</div>`);
    if (r.same.length) {
      out.push(`<article class="card pc-same"><h4 class="rank" style="margin:0 0 12px">${UI('matchTitle')}</h4><div class="profile-chips">${r.same.map(id => chip(id, 'gold')).join('')}</div><p class="note">${UI('matchText')}</p></article>`);
    }
    if (r.onlyC.length || r.onlyP.length) {
      out.push(`<article class="card pc-diff"><h4 class="rank" style="margin:0 0 12px">${UI('diffTitle')}</h4>
        <div class="pc-cols pc-cols-in"><div><small>${UI('childLabel')}</small><div class="profile-chips">${r.onlyC.map(id => chip(id)).join('') || '—'}</div></div>
        <div><small>${UI('parentLabel')}</small><div class="profile-chips">${r.onlyP.map(id => chip(id)).join('') || '—'}</div></div></div>
        <p class="note">${UI('diffText')}</p></article>`);
    }
    if (!r.same.length) out.push(`<div class="alert">${UI('noMatch')}</div>`);
    const f = r.ct[0] || r.pt[0];
    out.push(`<article class="card"><h4 class="rank" style="margin:0 0 10px">${UI('discussTitle')}</h4><p>${UI('discussText')}</p>
      ${f ? `<div class="more-row" style="justify-content:flex-start"><a class="btn btn-gold" href="/start?field=${encodeURIComponent(f)}${(r.same.length ? r.same : r.ct).filter(x => x !== f).slice(0, 2).length ? '&alt=' + (r.same.length ? r.same : r.ct).filter(x => x !== f).slice(0, 2).join(',') : ''}">${T3('Посмотреть вузы вместе', 'Look at universities together', 'Oliygohlarni birga koʻrish')} →</a></div>` : ''}</article>`);
    if (r.diffs.length) {
      out.push(`<article class="card"><h4 class="rank" style="margin:0 0 6px">${UI('answersDiffTitle')}</h4><p class="note" style="margin-top:0">${UI('answersDiffNote')}</p>
        ${r.diffs.map(d => `<div class="pc-q"><b>${escapeHtml(d.q)}</b><div class="pc-q-a"><span><small>${UI('childAnswer')}</small>${escapeHtml(d.c)}</span><span><small>${UI('parentAnswer')}</small>${escapeHtml(d.p)}</span></div></div>`).join('')}</article>`);
    }
    return out.join('');
  }

  // анимация полосок после вставки html
  function animate(root) {
    requestAnimationFrame(() => setTimeout(() => (root || document).querySelectorAll('.pc-pct .bar span, .pc-row i span').forEach(b => { if (b.dataset.w) b.style.width = b.dataset.w + '%'; }), 200));
  }

  return { ensure, load, save, clear, sig, url, create, fetchPair, sendParent, copyLink, shareLink, shareText, linkBoxHtml, wire, compare, compareHtml, animate, T3 };
})();
