// Тест для родителей. Два режима:
//  1) /parent — отдельный тест родителя: вступление → вопросы → результат → приглашение ребёнку пройти тест;
//  2) /parent?pair=TOKEN — ребёнок позвал родителя: вступление → вопросы → ответ уходит в пару → экран сравнения.
// В режиме 2 вопросы идут по тому же дереву, что у ребёнка (ADAPTIVE), тексты — ADAPTIVE.PARENT.forParent(): так ответы сравнимы.
// Режим 1 — свой тест «Что вы видите в ребёнке» (parent-psy.js + parent-psy-ui.js): наблюдаемое поведение, готовность, семья.
const T3 = (ru, en, uz) => tx({ ru, en, uz });
const app = document.getElementById('app');
const PU = k => tx(ADAPTIVE.PARENT.UI[k]);
const AD_SKIP = ADAPTIVE.SKIP || '@skip';
const AD_BASE = 14;   // обычная длина пути; верхняя граница — ADAPTIVE.MAX_LEN

const params = new URLSearchParams(location.search);
const TOKEN = /^[0-9a-f]{32}$/.test(params.get('pair') || '') ? params.get('pair') : '';
const BAD_TOKEN = !!params.get('pair') && !TOKEN;

let ad = [];            // ответы по порядку: [{ id, v }], у multi v — массив
let node = null;        // текущий вопрос (детский узел; для показа — forParent(node))
let sel;                // выбор на вопросе
let timer = null;
let view = 'intro';     // intro | quiz | result | compare | waiting | error | psy | psyres (свой тест родителя)
let pairData = null;    // ответ GET /api/pair/:token
let lastSummary = null; // итог родителя

const answered = () => node && (node.type === 'multi' ? Array.isArray(sel) && sel.length > 0 : sel !== undefined && sel !== null);
const setTitle = () => { document.title = 'Noventis — ' + T3('для родителей', 'for parents', 'ota-onalar uchun'); };

// ---------- вступление ----------
function renderIntro() {
  view = 'intro'; node = null;
  const pair = !!TOKEN;
  const solo = {
    kicker: T3('Для родителей · 5–7 минут', 'For parents · 5–7 minutes', 'Ota-onalar uchun · 5–7 daqiqa'),
    title: T3('Что вы видите в ребёнке', 'What you see in your child', 'Farzandingizda nimani koʻrasiz'),
    text: T3('Вопросы не про то, кем ребёнок хочет стать, а про то, что вы замечаете в повседневной жизни: что ребёнок делает сам, как справляется с трудностями, что важно вашей семье. В конце — интересы ребёнка, готовность учиться вдали от дома, страны по вашему бюджету и советы.', 'The questions are not about what your child wants to become, but about what you notice in everyday life: what your child does on their own, how they handle difficulties, what matters to your family. At the end — your child’s interests, readiness to study away from home, countries within your budget and advice.', 'Savollar farzandingiz kim boʻlishni xohlashi haqida emas, balki kundalik hayotda nimani sezishingiz haqida: farzandingiz nimani oʻzi qiladi, qiyinchiliklarni qanday yengadi, oilangiz uchun nima muhim. Oxirida — farzandingiz qiziqishlari, uydan uzoqda oʻqishga tayyorligi, byudjetingizga mos davlatlar va maslahatlar.'),
    note: T3('В основе — модель интересов Холланда и идеи теории самодетерминации. Это ориентир для разговора, а не диагностика. Если чего-то не замечали — так и отвечайте «Не знаю», это тоже полезный результат. Ответы никуда не отправляются.', 'Based on Holland’s model of interests and ideas from self-determination theory. It is a guide for conversation, not a diagnosis. If you haven’t noticed something, just answer “I don’t know” — that’s a useful result too. Answers are not sent anywhere.', 'Asosida — Hollandning qiziqishlar modeli va oʻz-oʻzini belgilash nazariyasi gʻoyalari. Bu tashxis emas, suhbat uchun yoʻl-yoʻriq. Biror narsani sezmagan boʻlsangiz, «Bilmayman» deb javob bering — bu ham foydali natija. Javoblar hech qayerga yuborilmaydi.'),
  };
  app.innerHTML = `<div class="intro">
      <span class="kicker">${pair ? T3('Для родителей', 'For parents', 'Ota-onalar uchun') + ' · ' + t('minutes') : solo.kicker}</span>
      <h1>${pair ? PU('pairIntroTitle') : solo.title}</h1>
      <p>${pair ? PU('pairIntro') : solo.text}</p>
      <p class="note">${pair ? PU('pairPrivacy') : solo.note}</p>
      <button class="btn btn-gold btn-lg" id="go">${PU('start')} <span class="arrow">→</span></button>
    </div>`;
  // пара — детское дерево (ответы сравнимы); без пары — свой тест родителя
  document.getElementById('go').onclick = () => { if (!pair) return psyStart(); ad = []; show(ADAPTIVE.nextQuestion(ad), undefined, 1); };
  gsap.from('.intro > *', { y: 40, opacity: 0, stagger: .1, duration: 1.1, ease: 'expo.out' });
}

// ---------- вопросы ----------
function show(n, s, dir) {
  const draw = () => { node = n; sel = s; view = 'quiz'; renderQuestion(); scrollTo(0, 0); };
  if (!dir || !app.children.length) return draw();
  gsap.to(app.children, { opacity: 0, y: dir > 0 ? -20 : 20, duration: .25, ease: 'power2.in', onComplete: draw });
}

function renderQuestion() {
  const v = ADAPTIVE.PARENT.forParent(node), multi = node.type === 'multi';
  const n = ad.filter(a => a.v !== AD_SKIP).length + 1;
  const total = n <= AD_BASE ? AD_BASE : Math.max(ADAPTIVE.MAX_LEN, n);
  const cur = multi ? (sel || []) : [sel];
  const opts = v.options.concat(v.extra ? [v.extra] : []);
  const hint = [v.hint ? tx(v.hint) : '', node.max && node.id !== 'start' ? T3(`Можно выбрать до ${node.max}`, `You can pick up to ${node.max}`, `${node.max} tagacha tanlash mumkin`) : ''].filter(Boolean).join(' · ');
  app.innerHTML = `
    <div class="progress-row"><span class="sect">${T3('Для родителей', 'For parents', 'Ota-onalar uchun')}</span><span>${t('q_of')} ${n} / ${total}</span></div>
    <div class="progress"><span style="width:${Math.min(100, ((n - 1) / total) * 100)}%"></span></div>
    <div class="q-card">
      <h2>${tx(v.q)}</h2>
      <p class="hint">${hint}</p>
      <div class="options">${opts.map(o => `<button class="opt ${multi ? 'multi' : ''} ${cur.includes(o.v) ? 'on' : ''}" data-v="${escapeHtml(o.v)}">${tx(o.t)}${node.max ? '<span class="opt-n"></span>' : ''}</button>`).join('')}</div>
      ${node.skippable === true ? `<button type="button" class="chip-btn skip-link" id="skip">${T3('Не знаю, пропустить', 'I don’t know, skip', 'Bilmayman, oʻtkazib yuborish')}</button>` : ''}
    </div>
    <div class="q-nav">
      <button class="btn btn-ghost" id="back">← ${t('back')}</button>
      <button class="btn btn-gold" id="next" ${answered() ? '' : 'disabled'}>${node.next === '@end' ? t('finish') : t('next')} <span class="arrow">→</span></button>
    </div>`;
  marks();
  requestAnimationFrame(() => { const bar = app.querySelector('.progress span'); if (bar) bar.style.width = `${Math.min(100, (n / total) * 100)}%`; });
  document.getElementById('skip')?.addEventListener('click', skip);
  app.querySelectorAll('.opt').forEach(b => { b.onclick = () => pick(b.dataset.v); });
  document.getElementById('back').onclick = back;
  document.getElementById('next').onclick = next;
  gsap.fromTo('.q-card h2, .q-card .hint', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .06, ease: 'expo.out' });
  gsap.fromTo('.opt', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .7, stagger: .025, ease: 'expo.out', delay: .1 });
}

function marks() {
  if (!node || !node.max) return;
  const cur = sel || [];
  app.querySelectorAll('.opt').forEach(b => {
    const m = b.querySelector('.opt-n'), i = cur.indexOf(b.dataset.v);
    if (m) m.textContent = i >= 0 && cur.length > 1 ? String(i + 1) : '';
  });
}

function pick(v) {
  const nd = node;
  if (nd.type === 'multi') {
    const arr = [...(sel || [])], i = arr.indexOf(v);
    if (i < 0 && nd.max && arr.length >= nd.max) {
      return toast(T3(`Можно выбрать не больше ${nd.max}. Сними один из выбранных`, `You can pick up to ${nd.max}. Unselect one first`, `${nd.max} tadan koʻp tanlab boʻlmaydi. Avval bittasini olib tashlang`));
    }
    i >= 0 ? arr.splice(i, 1) : arr.push(v);
    sel = arr;
  } else {
    sel = v;
    clearTimeout(timer);
    timer = setTimeout(() => { if (node === nd) next(); }, 320);
  }
  const cur = nd.type === 'multi' ? sel : [sel];
  app.querySelectorAll('.opt').forEach(b => b.classList.toggle('on', cur.includes(b.dataset.v)));
  marks();
  document.getElementById('next').disabled = !answered();
}

function next() {
  clearTimeout(timer);
  if (view !== 'quiz' || !node || !answered()) return;
  ad.push({ id: node.id, v: sel });
  const nx = ADAPTIVE.nextQuestion(ad);
  if (!nx) return finish();
  show(nx, undefined, 1);
}
function skip() {
  clearTimeout(timer);
  if (view !== 'quiz' || !node || node.skippable !== true) return;
  ad.push({ id: node.id, v: AD_SKIP });
  const nx = ADAPTIVE.nextQuestion(ad);
  if (!nx) return finish();
  show(nx, undefined, 1);
}
function back() {
  clearTimeout(timer);
  if (!ad.length) return renderIntro();
  const last = ad.pop();
  show(ADAPTIVE.nextQuestion(ad), last.v === AD_SKIP ? undefined : last.v, -1);
}
document.addEventListener('keydown', e => {
  if (view !== 'quiz' || !node) return;
  if (e.key === 'Enter') next();
  if (e.key === 'ArrowLeft') back();
});

// ---------- конец теста ----------
async function finish() {
  view = 'result'; node = null;
  app.innerHTML = `<div class="loader"><div class="orbit"></div><p>${t('analyzing')}</p></div>`;
  lastSummary = ADAPTIVE.result(ad);
  const wait = new Promise(r => setTimeout(r, 1200));
  if (!TOKEN) { await wait; return renderSolo(); }
  // пара: отправляем ответ родителя, потом показываем сравнение
  const r = await PairKit.sendParent(TOKEN, lastSummary);
  await wait;
  if (r.ok || r.error === 'already_answered') return openPair(true);
  if (r.error === 'not_found') return renderError('not_found');
  renderError(r.error, true);
}

function fieldCard(f, rank, withWhy) {
  const F = FIELDS[f.id];
  const why = withWhy ? ADAPTIVE.PARENT.why(f.id, ad) : [];
  return `<article class="card field-card">
    <div class="top"><div class="glyph">${escapeHtml(F.glyph)}</div><div><div class="rank">${rank === 1 ? '#1' : T3('Запасное', 'Backup', 'Zaxira') + ' #' + rank}</div><h3>${tx(F.name)}</h3></div></div>
    <div class="meter"><div class="bar"><span data-w="${f.pct}"></span></div><b>${f.pct}%</b></div>
    <p class="desc">${tx(F.desc)}</p>
    ${why.length ? `<div class="why"><h4>${T3('Почему это может подойти', 'Why it may fit', 'Nega mos kelishi mumkin')}</h4><div class="profile-chips">${why.map(x => `<span class="chip gold">${escapeHtml(tx(x.t))}</span>`).join('')}</div></div>` : ''}
  </article>`;
}

// СТАРЫЙ одиночный режим (родитель по детскому дереву): с 2026-11-29 не вызывается — без пары запускается свой тест (psyStart). Код оставлен.
function renderSolo() {
  view = 'result';
  const top = lastSummary.top.filter(f => FIELDS[f.id]);
  const text = T3('Пройди тест на Noventis: короткие вопросы помогут выбрать направление и вузы.', 'Take the Noventis test: short questions help you choose a field and universities.', 'Noventis testidan oʻting: qisqa savollar yoʻnalish va oliygohlarni tanlashga yordam beradi.');
  app.innerHTML = `<div class="result-head"><span class="kicker">${T3('Для родителей', 'For parents', 'Ota-onalar uchun')}</span><h1>${PU('soloResultTitle')}</h1></div>
    ${top.map((f, i) => fieldCard(f, i + 1, i === 0)).join('')}
    <p class="note">${PU('soloResultNote')}</p>
    <article class="card pc-invite"><h4 class="rank" style="margin:0 0 10px">${PU('soloInviteChild')}</h4><p>${PU('soloInviteText')}</p>
      <div class="pc-link"><input class="input" readonly value="${escapeHtml(location.origin + '/test')}" data-pair-link aria-label="${escapeHtml(T3('Ссылка на тест', 'Test link', 'Test havolasi'))}">
        <div class="pc-link-btns">${navigator.share ? `<button type="button" class="btn btn-gold" data-pair-share>${T3('Поделиться', 'Share', 'Ulashish')} ↗</button>` : ''}
        <button type="button" class="btn ${navigator.share ? 'btn-ghost' : 'btn-gold'}" data-pair-copy>${T3('Скопировать ссылку', 'Copy link', 'Havolani nusxalash')}</button></div></div></article>
    <div class="result-actions"><a class="btn btn-gold" href="/start?field=${top[0].id}${top.length > 1 ? '&alt=' + top.slice(1).map(f => f.id).join(',') : ''}">${T3('Посмотреть вузы по этим направлениям', 'See universities for these fields', 'Bu yoʻnalishlar boʻyicha oliygohlarni koʻrish')} →</a>
      <a class="btn btn-ghost" href="/parent">${t('retake')}</a></div>`;
  const box = app.querySelector('.pc-invite');
  box.querySelector('[data-pair-copy]').onclick = () => PairKit.copyLink(location.origin + '/test');
  const sh = box.querySelector('[data-pair-share]'); if (sh) sh.onclick = () => PairKit.shareLink(location.origin + '/test', text);
  box.querySelector('[data-pair-link]').onfocus = e => e.target.select();
  gsap.from('.result-head > *, .card', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out' });
  PairKit.animate(app);
  document.querySelectorAll('.field-card .meter .bar span').forEach(b => { requestAnimationFrame(() => setTimeout(() => { b.style.width = b.dataset.w + '%'; }, 200)); });
}

// ---------- пара ----------
function renderError(code, retry) {
  view = 'error'; node = null;
  const msg = code === 'not_found'
    ? T3('Ссылка не найдена или устарела (ссылки живут 90 дней). Попросите ребёнка отправить новую или пройдите отдельный тест.', 'The link was not found or has expired (links last 90 days). Ask your child to send a new one, or take the standalone test.', 'Havola topilmadi yoki muddati tugagan (havolalar 90 kun amal qiladi). Farzandingizdan yangisini yuborishni soʻrang yoki alohida testdan oʻting.')
    : code === 'too_many' ? t('err_too_many') : t('err_server');
  app.innerHTML = `<div class="intro"><span class="kicker">Noventis</span><h1>${T3('Не получилось открыть', 'Could not open it', 'Ochib boʻlmadi')}</h1><p>${msg}</p>
    <div class="result-actions" style="justify-content:center">${retry ? `<button class="btn btn-gold" id="retry">${T3('Повторить', 'Try again', 'Qayta urinish')}</button>` : ''}<a class="btn ${retry ? 'btn-ghost' : 'btn-gold'}" href="/parent">${PU('soloTitle')}</a></div></div>`;
  document.getElementById('retry')?.addEventListener('click', () => { if (lastSummary && TOKEN) finish2(); });
}
// повторная отправка ответа родителя после сбоя сети
async function finish2() {
  app.innerHTML = `<div class="loader"><div class="orbit"></div><p>${t('analyzing')}</p></div>`;
  const r = await PairKit.sendParent(TOKEN, lastSummary);
  if (r.ok || r.error === 'already_answered') return openPair(true);
  renderError(r.error === 'not_found' ? 'not_found' : r.error, r.error !== 'not_found');
}

// моя ссылка (ребёнок открыл свою же ссылку на своём устройстве) → «ждём родителя», а не вступление для родителя
const isMyPair = () => { const p = PairKit.load(); return !!p && p.token === TOKEN; };

async function openPair(afterAnswer) {
  view = 'result';
  app.innerHTML = `<div class="loader"><div class="orbit"></div><p>${t('analyzing')}</p></div>`;
  const r = await PairKit.fetchPair(TOKEN);
  if (r.error) return renderError(r.error, r.error !== 'not_found');
  pairData = r.data;
  if (pairData.parent) return renderCompare();
  if (!afterAnswer && isMyPair()) return renderWaiting();
  renderIntro();
}

function renderCompare() {
  view = 'compare';
  app.innerHTML = PairKit.compareHtml(pairData) + `<div class="result-actions"><a class="btn btn-ghost" href="/test">${T3('Тест для ребёнка', 'Test for the child', 'Farzand uchun test')}</a><a class="btn btn-ghost" href="/parent">${PU('soloTitle')}</a></div>`;
  gsap.from('.result-head > *, .card', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out' });
  PairKit.animate(app);
}

function renderWaiting() {
  view = 'waiting';
  app.innerHTML = `<div class="intro"><span class="kicker">Noventis</span><h1>${PU('pairInviteTitle')}</h1><p>${PU('pairWaiting')}</p>
    <div style="max-width:560px;margin:0 auto;text-align:left">${PairKit.linkBoxHtml(TOKEN)}</div>
    <div class="result-actions" style="justify-content:center"><button class="btn btn-ghost" id="refresh">${T3('Проверить ответ', 'Check for an answer', 'Javobni tekshirish')}</button><a class="btn btn-ghost" href="/test">${T3('К моему тесту', 'To my test', 'Mening testimga')}</a></div></div>`;
  PairKit.wire(app, TOKEN);
  document.getElementById('refresh').onclick = () => openPair(false);
}

// ---------- запуск ----------
document.addEventListener('langchange', () => {
  setTitle();
  if (view === 'intro') return renderIntro();
  if (view === 'quiz' && node) return renderQuestion();
  if (view === 'compare') return renderCompare();
  if (view === 'waiting') return renderWaiting();
  if (view === 'result' && lastSummary && !TOKEN) return renderSolo();
  if (view === 'psy') return psyShow(0);
  if (view === 'psyres' && psyRes) return renderPsyResult();
});
document.addEventListener('DOMContentLoaded', () => {
  setTitle();
  loadMe().catch(() => {});
  if (BAD_TOKEN) return renderError('not_found');
  if (TOKEN) return openPair(false);
  renderIntro();
});
