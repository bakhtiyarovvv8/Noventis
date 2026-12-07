// Кабинет: всё своё в одном месте — попытки тестов, сохранённые расчёты, план, ближайшие события, избранные вузы
const app = document.getElementById('app');
const T3 = (ru, en, uz) => tx({ ru, en, uz });
let RESULTS = [], CALCS = [], EVENTS = [], PLAN = null, LEADS = [], MAPS = [], ROADMAP_PRICE = null;

const when = s => new Date(s.replace(' ', 'T') + 'Z').toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' });
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const section = (id, title, body, more = '') => `<section class="cab-sec" id="${id}"><div class="cab-head"><span class="kicker">${title}</span>${more}</div>${body}</section>`;

function resultTitle(r) {
  const s = r.summary;
  if (r.category === 'prep') return FIELDS[s.field] ? tx(FIELDS[s.field].name) : '';
  return (s.fields || []).slice(0, 3).map(f => FIELDS[f.id] ? `${tx(FIELDS[f.id].name)} ${f.pct}%` : '').filter(Boolean).join(' · ');
}

// «К вузам» у результата адаптивного теста (в нём есть summary.top)
function startLink(r) {
  const s = r.summary || {};
  // у старых результатов нет summary.top — берём направления из summary.fields
  const src = Array.isArray(s.top) && s.top.length ? s.top : Array.isArray(s.fields) ? s.fields : [];
  const top = src.filter(f => FIELDS[f.id]).slice(0, 3);
  if (!top.length) return '';
  const alt = top.slice(1).map(f => f.id).join(',');
  return `<a class="btn btn-ghost" href="/start?field=${top[0].id}${alt ? '&alt=' + alt : ''}">${T3('К вузам', 'To universities', 'Oliygohlarga')} →</a>`;
}

// Тесты: по каждому из трёх — все попытки, новые сверху, с номером попытки
function testsBlock() {
  return Object.entries(CATEGORIES).filter(([k]) => !isHidden(k)).map(([k, c]) => {
    const mine = RESULTS.filter(r => r.category === k);
    return `<article class="card cab-test">
      <div class="cab-test-head"><img src="${c.bg || c.img}" alt=""><div><b>${catTitle(k)}</b><span>${t('rt_count')}: ${mine.length}</span></div>
        <a class="btn ${mine.length ? 'btn-ghost' : 'btn-gold'}" href="/test?cat=${k}">${mine.length ? t('home_again') : t('start_track')} →</a></div>
      ${mine.length ? `<div class="res-list">${mine.map((r, i) => `<div class="res-item" data-id="${r.id}">
          <div class="glyph">${mine.length - i}</div>
          <div class="meta"><b>${t('attempt')} ${mine.length - i} · ${when(r.created_at)}</b><span>${resultTitle(r)}</span></div>
          <div class="actions"><a class="btn btn-gold" href="/test?result=${r.id}">${t('open')}</a>${startLink(r)}<button class="btn btn-ghost del-res">${t('delete')}</button></div>
        </div>`).join('')}</div>` : ''}
    </article>`;
  }).join('');
}

// Сохранённые расчёты калькуляторов
function calcTitle(c) {
  const d = c.data;
  if (c.kind === 'chances') {
    const f = d.field && FIELDS[d.field] ? tx(FIELDS[d.field].name) : T3('любое направление', 'any field', 'istalgan yönaliş');
    return { head: `${t('ch_title')} · ${f}`, sub: `${t('ch_safe')} ${d.safe} · ${t('ch_match')} ${d.match} · ${t('ch_reach')} ${d.reach}${d.ielts ? ' · IELTS ' + d.ielts : ''}` };
  }
  const place = [d.uni ? nm(d.uni) : '', placeName(d.cc)].filter(Boolean).join(' · ');
  const range = (a, b) => Math.round(a) === Math.round(b) ? money(a) : `${money(a)} – ${money(b)}`;
  return { head: `${t('co_title')} · ${place}`, sub: `${t('co_year')}: ${range(d.yearMin, d.yearMax)} · ${t('co_total')} (${d.years}): ${range(d.totalMin, d.totalMax)}` };
}
function calcsBlock() {
  if (!CALCS.length) return `<div class="empty">${T3('Здесь появятся расчёты, которые ты сохранишь в калькуляторах шансов и стоимости.', 'Calculations you save in the chances and cost calculators will appear here.', 'Imkoniyat va narx kalkulyatorlarida saqlagan hisoblaringiz şu yerda paydo böladi.')}
    <div class="more-row more-wrap"><a class="btn btn-ghost" href="/chances">${t('ch_title')}</a><a class="btn btn-ghost" href="/cost">${t('co_title')}</a></div></div>`;
  return `<div class="res-list">${CALCS.map(c => {
    const x = calcTitle(c);
    return `<div class="res-item" data-calc="${c.id}"><div class="glyph">${c.kind === 'cost' ? '$' : '◎'}</div>
      <div class="meta"><b>${escapeHtml(x.head)}</b><span>${when(c.created_at)} · ${x.sub}</span></div>
      <div class="actions"><button class="btn btn-gold open-calc">${t('open')}</button><button class="btn btn-ghost del-calc">${t('delete')}</button></div></div>`;
  }).join('')}</div>`;
}

// Заявки на курсы
const LEAD_STATUS = {
  new: () => T3('Принята', 'Received', 'Qabul qilindi'),
  sent: () => T3('Передана в центр', 'Sent to the centre', 'Markazga yuborildi'),
  done: () => T3('Обработана', 'Completed', 'Bajarildi'),
  rejected: () => T3('Отклонена', 'Rejected', 'Rad etildi'),
};
// Название курса/центра на языке сайта по id из каталога; русское из базы — запасной вариант
function leadName(list, id, fallback) {
  const it = window.START && START[list].find(x => x.id === id);
  const t = it && (it.title || it.name);
  return t ? tx(t) : (fallback || '');
}
function leadsBlock() {
  if (!LEADS.length) return `<div class="empty">${T3('Заявок пока нет. Выбери курс на странице «С чего начать».', 'No requests yet. Pick a course on the “Where to start” page.', 'Hozirça arizalar yöq. «Nimadan boşlaş» sahifasida kursni tanlang.')}
    <div class="more-row"><a class="btn btn-gold" href="/start">${T3('С чего начать', 'Where to start', 'Nimadan boşlaş')} →</a></div></div>`;
  return `<div class="res-list">${LEADS.map(l => `<div class="res-item"><div class="glyph">✉</div>
    <div class="meta"><b>${escapeHtml(leadName('COURSES', l.course_id, l.course_title))}</b><span>${escapeHtml(leadName('CENTERS', l.center_id, l.center_name))} ·${when(l.created_at)}</span></div>
    <div class="actions"><span class="chip gold">${(LEAD_STATUS[l.status] || (() => escapeHtml(l.status || '')))()}</span></div></div>`).join('')}</div>`;
}

// Дорожные карты (платные): список и кнопка «Новая карта»
function mapsBlock() {
  const price = ROADMAP_PRICE ? '$' + ROADMAP_PRICE.usd : '$5';
  const btn = `<div class="more-row cab-maps-new" style="justify-content:flex-start"><a class="btn btn-gold" href="/roadmap">${T3('Новая карта', 'New map', 'Yangi xarita')} — ${price}</a></div>`;
  if (!MAPS.length) return `<div class="empty">${T3('Карт пока нет. Дорожная карта — личный план поступления: требования, гранты, что подтянуть, этапы по неделям.', 'No maps yet. A roadmap is a personal admission plan: requirements, grants, what to improve, week-by-week stages.', 'Hozirça xaritalar yöq. Yöl xaritasi — şaxsiy qabul rejasi: talablar, grantlar, nimani yaxşilaş, haftalik bosqiçlar.')}
    ${btn}</div>`;
  return `<div class="res-list">${MAPS.map(m => {
    const cs = (m.countries || []).filter(c => typeof c === 'string').map(c => placeName(c)).join(', ');
    const title = [m.field && FIELDS[m.field] ? tx(FIELDS[m.field].name) : '', m.degree === 'master' ? T3('Магистратура', 'Master’s', 'Magistratura') : m.degree === 'bachelor' ? T3('Бакалавриат', 'Bachelor’s', 'Bakalavriat') : ''].filter(Boolean).join(' · ') || T3('Дорожная карта', 'Roadmap', 'Yöl xaritasi');
    return `<div class="res-item"><div class="glyph">№${m.id}</div>
      <div class="meta"><b>${escapeHtml(title)}</b><span>${escapeHtml([cs, when(m.created_at), m.refunded ? T3('возврат', 'refunded', 'qaytarilgan') : ''].filter(Boolean).join(' · '))}</span></div>
      <div class="actions"><a class="btn btn-gold" href="/roadmap?map=${Number(m.id)}">${t('open')}</a></div></div>`;
  }).join('')}</div>${btn}`;
}

function planBlock() {
  if (!PLAN) return `<div class="empty">${T3('Плана пока нет. Выбери вуз, направление и дедлайн — сайт разложит подготовку по неделям.', 'No plan yet. Pick a university, field and deadline — we’ll spread your prep over the weeks.', 'Hozirça reja yöq. Oliygoh, yönaliş va muddatni tanlang — sayt tayyorgarlikni haftalarga taqsimlaydi.')}
    <div class="more-row"><a class="btn btn-gold" href="/plan">${T3('Составить план', 'Build my plan', 'Reja tuziş')} →</a></div></div>`;
  const total = PLAN.weeks.reduce((n, w) => n + w.tasks.length, 0);
  const done = PLAN.weeks.reduce((n, w) => n + w.tasks.filter(x => x.done).length, 0);
  const pct = total ? Math.round(done / total * 100) : 0;
  const u = PLAN.uni ? findUni(PLAN.uni[0], PLAN.uni[1]) : null;
  return `<article class="card"><div class="cab-plan">
    <div><b>${escapeHtml([u ? nm(u[0]) : '', PLAN.field && FIELDS[PLAN.field] ? tx(FIELDS[PLAN.field].name) : ''].filter(Boolean).join(' · ') || t('pl_title'))}</b>
      <span>${T3('Дедлайн', 'Deadline', 'Muddat')}: ${day(PLAN.deadline).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })} · ${t('pl_done')}: ${pct}% (${done}/${total})</span></div>
    <a class="btn btn-gold" href="/plan">${t('open')} →</a></div>
    <div class="meter" style="margin:16px 0 0"><div class="bar"><span style="width:${pct}%"></span></div></div></article>`;
}

function eventsBlock() {
  const now = new Date(new Date().toDateString());
  const next = EVENTS.filter(e => day(e.date) >= now).slice(0, 3);
  if (!next.length) return `<div class="empty">${t('dl_none_mine')}</div>`;
  return `<div class="uni-list">${next.map(e => {
    const n = Math.round((day(e.date) - now) / 864e5);
    return `<div class="uni dl ${n <= 30 ? 'soon' : ''}"><div class="dl-left"><b>${n || t('dl_today')}</b>${n ? `<span>${t('dl_days')}</span>` : ''}</div>
      <div class="meta"><b>${escapeHtml(e.title)}</b><span>${day(e.date).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}</span></div></div>`;
  }).join('')}</div>`;
}

// Избранное — только вузы с ♡, без общего списка вузов
function favBlock() {
  const favs = [...FAVS.values()];
  if (!favs.length) return `<div class="empty">${t('fav_empty')}</div>`;
  return `<div class="uni-list">${favs.map(f => {
    const u = findUni(f.name, /^[A-Z]{2}$/.test(f.place) ? f.place : null);
    const q = u ? `name=${encodeURIComponent(u[0])}&cc=${u[1]}` : '';
    return `<div class="uni"><div class="meta"><b>${escapeHtml(nm(f.name))}</b><span>${escapeHtml(placeName(u ? u[1] : f.place))}${u ? ' · ' + money(uniTuition(u)) + ' ' + T3('в год', 'per year', 'yiliga') : ''}</span></div>
      ${u ? `<a class="site" href="/cost?${q}">${T3('Стоимость', 'Cost', 'Narx')}</a><a class="site" href="/chances?${q}">${T3('Шансы', 'Chances', 'Imkoniyat')}</a>` : f.web ? `<a class="site" href="${escapeHtml(f.web)}" target="_blank" rel="noopener noreferrer">${t('cat_site')} ↗</a>` : ''}
      ${heart(f.name, f.place, f.web)}</div>`;
  }).join('')}</div>`;
}

// ---------- способы входа, пароль, удаление аккаунта ----------
const PROV_NAME = { password: () => T3('Пароль', 'Password', 'Parol'), google: () => 'Google', apple: () => 'Apple' };
const ACC_ERR = {
  password_short: () => t('err_password_short'),
  bad_credentials: () => T3('Неверный текущий пароль.', 'Wrong current password.', 'Joriy parol notöğri.'),
  too_many: () => t('err_too_many'),
  last_method: () => T3('Это единственный способ входа — отвязать его нельзя.', 'This is your only sign-in method — it cannot be unlinked.', 'Bu yagona kiriş usuli — uni uzib bölmaydi.'),
  not_found: () => T3('Этот способ входа уже отвязан.', 'This sign-in method is already unlinked.', 'Bu kiriş usuli allaqaçon uzilgan.'),
  confirm_required: () => T3('Нужно подтверждение.', 'Confirmation is required.', 'Tasdiqlaş kerak.'),
};
const accErr = e => (ACC_ERR[e] || (() => t('err_server')))();
const DEL_WORD = () => tx({ ru: 'УДАЛИТЬ', en: 'DELETE', uz: 'ÖÇIRIŞ' });
// слово подтверждения: регистр не важен, апострофы (' ` ’ ‘ ʼ) считаем за ʻ; принимаем слово на любом из трёх языков
const normWord = s => String(s).trim().toLocaleUpperCase().replace(/['`’‘ʼ]/g, 'ʻ');
const DEL_OK = ['УДАЛИТЬ', 'DELETE', 'ÖÇIRIŞ', 'OʻCHIRISH'].map(normWord);   // узбекское слово — в новом и старом алфавите

// своё окно с полями (без alert/confirm). fields: [{ name, label, type, auto }], check(values) → текст ошибки или '' до отправки,
// submit(values) → { ok, error? }; возвращает true, если submit прошёл
function formDialog({ title, text, fields = [], label, danger, check, submit }) {
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'modal-back';
    const box = document.createElement('div');
    box.className = 'modal'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    const h3 = document.createElement('h3'); h3.textContent = title; box.append(h3);
    if (text) { const p = document.createElement('p'); p.className = 'modal-text'; p.innerHTML = text; box.append(p); }
    const inputs = {};
    fields.forEach(f => {
      const w = document.createElement('div'); w.className = 'modal-field';
      const l = document.createElement('label'); l.textContent = f.label;
      const i = document.createElement('input'); i.className = 'input'; i.type = f.type || 'text'; i.autocomplete = f.auto || 'off'; i.maxLength = 200;
      l.append(i); w.append(l); box.append(w); inputs[f.name] = i;
    });
    const err = document.createElement('div'); err.className = 'form-error'; box.append(err);
    const row = document.createElement('div'); row.className = 'row';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'btn btn-ghost'; cancel.textContent = T3('Отмена', 'Cancel', 'Bekor qiliş');
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'btn ' + (danger ? 'btn-danger' : 'btn-gold'); ok.textContent = label;
    row.append(cancel, ok); box.append(row); back.append(box);
    const close = v => { back.remove(); removeEventListener('keydown', onKey); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') close(false); };
    const go = async () => {
      const vals = {}; for (const k in inputs) vals[k] = inputs[k].value;
      const bad = check ? check(vals) : '';
      if (bad) { err.textContent = bad; return; }
      ok.disabled = true; err.textContent = '';
      let r;
      try { r = await submit(vals); } catch { r = { ok: false, error: 'server' }; }
      if (r.ok) return close(true);
      err.textContent = accErr(r.error); ok.disabled = false;
    };
    cancel.addEventListener('click', () => close(false));
    ok.addEventListener('click', go);
    back.addEventListener('click', e => { if (e.target === back) close(false); });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); go(); } });
    addEventListener('keydown', onKey);
    document.body.appendChild(back);
    (Object.values(inputs)[0] || ok).focus();
  });
}

function accountBlock() {
  const prov = ME_INFO.providers, can = prov.length > 1;
  const rows = prov.map(p => `<div class="res-item acc-row"><div class="glyph">${p === 'password' ? '••' : p === 'google' ? 'G' : 'A'}</div>
    <div class="meta"><b>${PROV_NAME[p]()}</b><span>${p === 'password' ? T3('Вход по почте и паролю', 'Sign in with email and password', 'Poçta va parol bilan kiriş') : T3('Вход через аккаунт ' + PROV_NAME[p](), 'Sign in with your ' + PROV_NAME[p]() + ' account', PROV_NAME[p]() + ' akkaunti orqali kiriş')}</span></div>
    <div class="actions">${p === 'password' ? `<button class="btn btn-ghost acc-pw">${ME_INFO.has_password ? T3('Сменить пароль', 'Change password', 'Parolni almaştiriş') : T3('Задать пароль', 'Set password', 'Parol qöyiş')}</button>`
      : can ? `<button class="btn btn-ghost acc-unlink" data-p="${p}">${T3('Отвязать', 'Unlink', 'Uziş')}</button>` : ''}</div></div>`).join('');
  const setPw = !ME_INFO.has_password ? `<div class="res-item acc-row"><div class="glyph">••</div>
    <div class="meta"><b>${T3('Пароля нет', 'No password', 'Parol yöq')}</b><span>${T3('Ты входишь только через Google/Apple. Можно задать пароль — тогда войти можно и по почте.', 'You sign in only with Google/Apple. You can set a password to also sign in with email.', 'Siz faqat Google/Apple orqali kirasiz. Parol qöysangiz, poçta bilan ham kiriş mumkin.')}</span></div>
    <div class="actions"><button class="btn btn-gold acc-pw">${T3('Задать пароль', 'Set password', 'Parol qöyiş')}</button></div></div>` : '';
  return `<div class="res-list">${rows}${setPw}</div>
    <p class="acc-note">${T3('Как добавить вход через Google: выйди и войди через Google с той же почтой — аккаунты объединятся, и всё сохранится. Пароль при этом сбросится (чтобы им не воспользовался посторонний) — задай новый здесь.',
      'To add Google sign-in: sign out and sign in with Google using the same email — the accounts merge and nothing is lost. The password is reset for safety (so nobody else can use it) — set a new one here.',
      'Google orqali kirişni qöşiş uçun: çiqib, xuddi şu poçta bilan Google orqali kiring — akkauntlar birlaşadi, heç narsa yöqolmaydi. Parol xavfsizlik uçun bekor qilinadi — bu yerda yangisini qöying.')}</p>
    <div class="danger-zone"><h3>${T3('Удалить аккаунт', 'Delete account', 'Akkauntni öçiriş')}</h3>
      <p>${T3('Сразу удалятся аккаунт, результаты, избранное, план, календарь, расчёты и привязки Google/Apple. Заявки в центры, посещения и заказы останутся для учёта, но без связи с тобой. Отменить нельзя.',
        'Your account, results, favourites, plan, calendar, calculations and Google/Apple links are deleted at once. Applications to centres, visits and orders are kept for records, with no link to you. This cannot be undone.',
        'Akkaunt, natijalar, tanlanganlar, reja, taqvim, hisoblar va Google/Apple boğlanişlari darhol öçadi. Markazlarga arizalar, taşriflar va buyurtmalar hisob uçun qoladi, lekin siz bilan boğlanmaydi. Bekor qilib bölmaydi.')}
        <a href="/delete-data">${T3('Подробнее', 'More details', 'Batafsil')}</a></p>
      <button class="btn btn-danger acc-del">${T3('Удалить аккаунт', 'Delete account', 'Akkauntni öçiriş')}</button></div>`;
}

function changePassword() {
  const has = ME_INFO.has_password;
  return formDialog({
    title: has ? T3('Сменить пароль', 'Change password', 'Parolni almaştiriş') : T3('Задать пароль', 'Set password', 'Parol qöyiş'),
    text: has ? T3('На остальных устройствах придётся войти заново.', 'You will have to sign in again on other devices.', 'Boşqa qurilmalarda qayta kirişingiz kerak böladi.') : '',
    fields: [...(has ? [{ name: 'old', label: T3('Текущий пароль', 'Current password', 'Joriy parol'), type: 'password', auto: 'current-password' }] : []),
      { name: 'nw', label: T3('Новый пароль (минимум 8 символов)', 'New password (at least 8 characters)', 'Yangi parol (kamida 8 belgi)'), type: 'password', auto: 'new-password' }],
    label: T3('Сохранить', 'Save', 'Saqlaş'),
    check: v => (has && !v.old ? T3('Введи текущий пароль.', 'Enter the current password.', 'Joriy parolni kiriting.') : v.nw.length < 8 ? t('err_password_short') : ''),
    submit: async v => { const r = await api('/api/account/password', { method: 'POST', body: has ? { password: v.old, new_password: v.nw } : { new_password: v.nw } }); return { ok: r.ok, error: r.data.error }; },
  }).then(ok => { if (ok) { ME_INFO.has_password = true; if (!ME_INFO.providers.includes('password')) ME_INFO.providers.unshift('password'); render(false); toast(T3('Пароль сохранён', 'Password saved', 'Parol saqlandi')); } });
}

async function unlinkProvider(p) {
  const v = await ask(T3('Отвязать ' + PROV_NAME[p]() + '?', 'Unlink ' + PROV_NAME[p]() + '?', PROV_NAME[p]() + ' uzilsinmi?'),
    T3('Входить через ' + PROV_NAME[p]() + ' больше не получится. Другие способы входа останутся.', 'You will no longer be able to sign in with ' + PROV_NAME[p]() + '. Other sign-in methods stay.', PROV_NAME[p]() + ' orqali kirib bölmaydi. Boşqa usullar qoladi.'),
    [{ v: 'no', label: T3('Отмена', 'Cancel', 'Bekor qiliş') }, { v: 'yes', label: T3('Отвязать', 'Unlink', 'Uziş'), gold: true }]);
  if (v !== 'yes') return;
  const r = await api('/api/account/identity/' + p, { method: 'DELETE' });
  if (!r.ok) return toast(accErr(r.data.error));
  ME_INFO.providers = Array.isArray(r.data.providers) ? r.data.providers : ME_INFO.providers.filter(x => x !== p);
  render(false);
}

async function deleteAccount() {
  const word = DEL_WORD();
  const done = await formDialog({
    title: T3('Удалить аккаунт?', 'Delete account?', 'Akkaunt öçirilsinmi?'), danger: true,
    text: T3('Это нельзя отменить. Чтобы подтвердить, введи слово', 'This cannot be undone. To confirm, type the word', 'Buni bekor qilib bölmaydi. Tasdiqlaş uçun sözni kiriting') + ` <b>${word}</b>`,
    fields: [{ name: 'w', label: T3('Слово подтверждения', 'Confirmation word', 'Tasdiqlaş sözi') }],
    label: T3('Удалить навсегда', 'Delete forever', 'Butunlay öçiriş'),
    check: v => (DEL_OK.includes(normWord(v.w)) ? '' : T3('Слово введено неверно.', 'The word does not match.', 'Söz notöğri kiritildi.')),
    submit: async () => { const r = await api('/api/account', { method: 'DELETE', body: { confirm: 'DELETE' } }); return { ok: r.ok, error: r.data.error }; },
  });
  if (done) { try { setHomeHint(false); } catch {} location.href = '/'; }
}

function render(animate) {
  const since = new Date(ME.created_at.replace(' ', 'T') + 'Z').toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  const all = (href, label) => `<a class="note cab-link" href="${href}">${label} →</a>`;
  app.innerHTML = `
    <div class="profile-top">
      <div class="big-avatar">${escapeHtml(ME.name[0]).toUpperCase()}</div>
      <div><h1>${t('hello')}, ${escapeHtml(ME.name)}</h1><p>${escapeHtml(ME.email)} · ${t('member_since')} ${since}</p></div>
    </div>
    <nav class="cab-nav">${[['tests', t('my_results')], ['calcs', T3('Мои расчёты', 'My calculations', 'Hisoblarim')], ['leads', T3('Мои заявки', 'My requests', 'Arizalarim')], ['maps', T3('Мои дорожные карты', 'My roadmaps', 'Mening yöl xaritalarim')], ['plan', t('pl_title')], ['events', t('dl_soon')], ['favorites', t('fav_title')]]
      .filter(([id]) => !isHidden(id === 'events' ? 'deadlines' : id === 'maps' ? 'roadmap' : id)).map(([id, n]) => `<a href="#${id}">${n}</a>`).join('')}</nav>
    ${section('tests', t('my_results'), testsBlock())}
    ${section('calcs', T3('Мои расчёты', 'My calculations', 'Hisoblarim'), calcsBlock())}
    ${section('leads', T3('Мои заявки', 'My requests', 'Arizalarim'), leadsBlock())}
    ${isHidden('roadmap') ? '' : section('maps', T3('Мои дорожные карты', 'My roadmaps', 'Mening yöl xaritalarim'), mapsBlock())}
    ${isHidden('plan') ? '' : section('plan', t('pl_title'), planBlock())}
    ${isHidden('deadlines') ? '' : section('events', t('dl_soon'), eventsBlock(), all('/deadlines', t('dl_open').replace(' →', '')))}
    ${section('favorites', t('fav_title'), favBlock(), all('/favorites', t('fav_find')))}
    ${ME_INFO.ready ? section('account', T3('Вход и аккаунт', 'Sign-in and account', 'Kiriş va akkaunt'), accountBlock()) : ''}
    <div class="more-row" style="justify-content:flex-start"><a class="btn btn-ghost" href="/tools">${t('nav_tools')} →</a></div>`;
  if (animate) gsap.from('.profile-top, .cab-sec', { y: 30, opacity: 0, stagger: .06, duration: 1, ease: 'expo.out' });
}

app.addEventListener('click', e => {
  if (e.target.closest('.acc-pw')) return changePassword();
  if (e.target.closest('.acc-del')) return deleteAccount();
  const un = e.target.closest('.acc-unlink');
  if (un) return unlinkProvider(un.dataset.p);
});
app.addEventListener('click', async e => {
  const delRes = e.target.closest('.del-res'), delCalc = e.target.closest('.del-calc'), openCalc = e.target.closest('.open-calc');
  if (delRes || delCalc) {
    const v = await ask(T3('Удалить?', 'Delete?', 'Öçirilsinmi?'), T3('Это действие нельзя отменить.', 'This can’t be undone.', 'Buni qaytarib bölmaydi.'), [{ v: 'yes', label: t('delete'), gold: true }, { v: null, label: t('cancel') }]);
    if (!v) return;
    const item = (delRes || delCalc).closest('.res-item');
    if (delRes) { await api('/api/results/' + item.dataset.id, { method: 'DELETE' }); RESULTS = RESULTS.filter(r => r.id !== +item.dataset.id); }
    else { await api('/api/calcs/' + item.dataset.calc, { method: 'DELETE' }); CALCS = CALCS.filter(c => c.id !== +item.dataset.calc); }
    return render(false);
  }
  if (openCalc) {
    const c = CALCS.find(x => x.id === +openCalc.closest('.res-item').dataset.calc), d = c.data;
    if (c.kind === 'chances') {
      // калькулятор шансов берёт баллы из браузера — кладём туда сохранённые
      try { localStorage.setItem('kj_chances', JSON.stringify({ ielts: d.ielts == null ? '' : String(d.ielts), sat: d.sat ? String(d.sat) : '', gpa: String(d.gpa), olymp: String(d.olymp), ru: d.ru, field: d.field })); } catch {}
      location.href = '/chances' + (d.countries && d.countries.length === 1 ? '?cc=' + d.countries[0] : '');
    } else {
      location.href = `/cost?cc=${d.cc}${d.uni ? '&name=' + encodeURIComponent(d.uni) : ''}${d.field ? '&field=' + d.field : ''}`;
    }
  }
});
document.addEventListener('favchange', () => render(false));
document.addEventListener('langchange', () => render(false));
document.addEventListener('DOMContentLoaded', async () => {
  if (!app.children.length) app.innerHTML = `<div class="loader"><div class="orbit"></div></div>`;
  if (!await loadMe()) { location.href = '/auth?next=/profile'; return; }
  // старый сервер на Render способов входа не знает — тогда раздел «Вход и аккаунт» не показываем (ready)
  // способы входа сервер отдаёт только по ?full=1 (меню в common.js их не просит)
  try { const f = await api('/api/me?full=1'); if (f.ok) ME_INFO = { ready: Array.isArray(f.data.providers), providers: Array.isArray(f.data.providers) ? f.data.providers : [], has_password: f.data.has_password !== false }; } catch {}
  const [, r, c, ev, p, ld, mp, pr] = await Promise.all([loadFavs(), api('/api/results'), api('/api/calcs'), api('/api/events'), api('/api/plan'), api('/api/leads/mine'),
    isHidden('roadmap') ? { ok: false, data: {} } : api('/api/roadmaps').catch(() => ({ ok: false, data: {} })),
    isHidden('roadmap') ? { ok: false, data: {} } : api('/api/roadmap/price').catch(() => ({ ok: false, data: {} }))]);
  LEADS = ld.ok ? ld.data.leads : [];
  MAPS = mp.ok ? mp.data.roadmaps || [] : [];
  ROADMAP_PRICE = pr.ok && pr.data.usd ? pr.data : null;
  RESULTS = (r.data.results || []).filter(x => CATEGORIES[x.category] && !isHidden(x.category));
  CALCS = c.ok ? c.data.calcs : [];
  EVENTS = ev.ok ? ev.data.events : [];
  PLAN = p.ok ? p.data.plan : null;
  render(true);
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: 'smooth' });
});
