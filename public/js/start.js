// «С чего начать»: направление → страны → топ-3 вуза → общий шаблон требований → курсы → запись.
// Данные: start-data.js (window.START). Тексты {ru,en,uz} показываем через tx(); свои надписи — через X(ru, en, uz).
const X = (ru, en, uz) => tx({ ru, en, uz });
const app = document.getElementById('app');

const ST = {
  field: '',            // id направления (ключ FIELDS)
  alts: [],             // запасные направления
  countries: [],        // выбранные коды стран, в порядке выбора
  started: false,       // нажали «С чего начать»
  testFields: [],       // [{id, pct}] из последнего теста (если есть) — для заявки
};
let TOPS = [];          // top3-результаты по выбранным странам
let TPL = null;         // общий шаблон требований
let CRS = [];           // курсы по пунктам
let COURSE_BY_ID = {};

// Наша форма заявки для бесплатных центров Ташкента отключена: у карточки курса — контакты центра.
// Код формы (openForm, leadPayload) остаётся для будущих платных центров; чтобы вернуть кнопку «Записаться» — поставь true.
const LEAD_FORM = false;
let OVR = null;         // правки центров поверх каталога (GET /api/catalog-overrides); null — API недоступен, работаем на каталоге
const SC = { edit: false, err: '' };   // форма баллов для шанса поступления

const usd = v => '$' + Math.round(v).toLocaleString(locale());
const num = v => Math.round(v).toLocaleString(locale());
const uzs = v => num(v) + ' ' + t('sum');
const flag = cc => /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map(c => 0x1f1e6 + c.charCodeAt(0) - 65)) : '';
const fname = id => FIELDS[id] ? tx(FIELDS[id].name) : id;
const cname = cc => tx((START.NAMES[cc]) || { ru: cc, en: cc, uz: cc });

// ---------- адрес ----------
function readUrl() {
  const p = new URLSearchParams(location.search);
  const f = p.get('field');
  if (f && Object.hasOwn(FIELDS, f)) ST.field = f;
  ST.alts = (p.get('alt') || '').split(',').filter(a => FIELDS[a] && a !== ST.field).slice(0, 4);
  const valid = new Set(START.countries().map(c => c.cc));
  ST.countries = (p.get('cc') || '').split(',').filter(c => valid.has(c)).slice(0, 12);
}
function saveUrl() {
  const u = new URL(location.href);
  ST.field ? u.searchParams.set('field', ST.field) : u.searchParams.delete('field');
  ST.alts.length ? u.searchParams.set('alt', ST.alts.join(',')) : u.searchParams.delete('alt');
  ST.countries.length ? u.searchParams.set('cc', ST.countries.join(',')) : u.searchParams.delete('cc');
  history.replaceState(null, '', u);
}

// ---------- расчёт ----------
function compute() {
  TOPS = ST.field ? ST.countries.map(cc => START.top3(cc, ST.field)) : [];
  const list = TOPS.flatMap(tp => tp.unis.map(u => ({ name: u.name, cc: u.cc })));
  TPL = ST.started && list.length ? START.requirementsTemplate(list, { fieldId: ST.field }) : null;
  // правки центров накладываем на каталог; скрытые курсы (hidden) не показываем
  CRS = (TPL ? START.coursesFor(TPL) : []).map(g => ({ ...g, courses: g.courses.map(withOverrides).filter(c => !c.hidden) })).filter(g => g.courses.length);
  COURSE_BY_ID = {};
  CRS.forEach(g => g.courses.forEach(c => { COURSE_BY_ID[c.id] = c; }));
}
const shownUnis = () => TOPS.flatMap(tp => tp.unis);

// ---------- правки центров (кабинет /center) ----------
// В правках тексты {ru,en,uz} могут быть неполными — недостающий язык берём из соседнего
const fullT = o => o && typeof o === 'object' ? { ru: o.ru || o.en || o.uz || '', en: o.en || o.ru || o.uz || '', uz: o.uz || o.ru || o.en || '' } : null;
function withOverrides(c) {
  if (!OVR) return c;
  const co = OVR.courses[c.id] || {}, ce = OVR.centers[c.centerId] || {};
  const out = { ...c, center: { ...c.center } };
  for (const k of ['phones', 'phone', 'instagram', 'telegram', 'website']) if (k in ce) out.center[k] = ce[k];
  if ('address' in ce) out.center.address = fullT(ce.address);
  if (co.title) out.title = fullT(co.title);
  if ('duration' in co) out.duration = fullT(co.duration);
  for (const k of ['priceUzs', 'priceUzsMax', 'pricePer']) if (k in co) out[k] = co[k];
  if ('priceNote' in co) out.priceNote = fullT(co.priceNote);
  if ('format' in co) { out.format = co.format; out.formatLabel = co.format ? START.FORMAT[co.format] : null; }
  out.hidden = co.hidden === true;
  return out;
}
async function loadOverrides() {
  try {
    const r = await api('/api/catalog-overrides');
    if (r.ok && r.data && typeof r.data === 'object') OVR = { centers: r.data.centers || {}, courses: r.data.courses || {} };
  } catch { /* API недоступен — каталог как есть */ }
}

// ---------- статистика: показы и клики по контактам центра ----------
// Ошибки молча игнорируем; ответ не ждём.
let TRACK_VID = '';
function trackVid() {
  if (TRACK_VID) return TRACK_VID;
  const ok = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v);
  try { const v = localStorage.getItem('nv_vid'); if (ok(v)) return (TRACK_VID = v); } catch { /* нет доступа к хранилищу */ }
  const a = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
  else a.forEach((_, i) => { a[i] = Math.random() * 256; });
  TRACK_VID = Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('nv_vid', TRACK_VID); } catch { /* id живёт до закрытия страницы */ }
  return TRACK_VID;
}
function sendTrack(body) {
  try {
    const data = JSON.stringify({ ...body, vid: trackVid() });
    if (navigator.sendBeacon && navigator.sendBeacon('/api/track', new Blob([data], { type: 'text/plain' }))) return;
    fetch('/api/track', { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' }, keepalive: true, credentials: 'same-origin' }).catch(() => {});
  } catch { /* не мешаем странице */ }
}
const VIEWED = new Set();   // курсы, показ которых уже посчитан в этой загрузке страницы
let viewObs = null;
function observeCourses() {
  const cards = [...document.querySelectorAll('.st-course[data-cid]')];
  if (!cards.length) return;
  const count = el => {
    const id = el.dataset.cid;
    if (VIEWED.has(id)) return;
    VIEWED.add(id);
    sendTrack({ type: 'view', centerId: el.dataset.center, courseId: id });
  };
  if (!('IntersectionObserver' in window)) { cards.forEach(count); return; }
  if (viewObs) viewObs.disconnect();
  viewObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { count(e.target); viewObs.unobserve(e.target); } }), { threshold: .4 });
  cards.forEach(el => { if (!VIEWED.has(el.dataset.cid)) viewObs.observe(el); });
}

// ---------- блоки ----------
function fieldBlock() {
  const ids = ST.field ? [ST.field, ...ST.alts] : [];
  const chips = ids.length ? `<div class="chips-pick st-chips" id="st-fields">${ids.map(id =>
    `<button type="button" class="chip-btn ${id === ST.field ? 'on' : ''}" data-field="${id}">${escapeHtml(fname(id))}</button>`).join('')}</div>` : '';
  return `<div class="st-block"><h2 class="st-h"><span class="st-n">1</span>${X('Твоё направление', 'Your field', 'Sizning yoʻnalishingiz')}</h2>
    ${ST.field ? `<p class="note" style="margin-top:0">${X('Нажми на запасное направление — вузы и требования пересчитаются.', 'Tap a backup field — universities and requirements will be recalculated.', 'Zaxira yoʻnalishni bosing — oliygohlar va talablar qayta hisoblanadi.')}</p>` : `<p class="note" style="margin-top:0">${X('Выбери направление, чтобы подобрать вузы. Лучше — сначала пройти тест.', 'Pick a field to find universities. Better still, take the test first.', 'Oliygohlarni tanlash uchun yoʻnalishni tanlang. Yaxshisi, avval testdan oʻting.')}</p>`}
    ${chips}
    <label class="calc-field st-pick"><span>${ST.field ? X('Другое направление', 'Another field', 'Boshqa yoʻnalish') : X('Направление', 'Field', 'Yoʻnalish')}</span>
      <select class="select" id="st-field-sel">${fieldOptions('', X('— выбрать —', '— choose —', '— tanlang —'))}</select></label>
    ${ST.field ? '' : `<div class="more-row" style="justify-content:flex-start"><a class="btn btn-gold" href="/test">${t('start')} →</a></div>`}</div>`;
}

function countriesBlock() {
  if (!ST.field) return '';
  const list = START.countries();
  return `<div class="st-block"><h2 class="st-h"><span class="st-n">2</span>${X('В каких странах хочешь учиться?', 'Which countries do you want to study in?', 'Qaysi davlatlarda oʻqishni xohlaysiz?')}</h2>
    <p class="note" style="margin-top:0">${X('Выбери одну или несколько стран. Рядом — сколько вузов у нас в базе.', 'Pick one or more countries. Next to each — how many universities we have.', 'Bir yoki bir nechta davlatni tanlang. Yonida — bazamizdagi oliygohlar soni.')}</p>
    <div class="chips-pick st-countries" id="st-ccs">${list.map(c =>
      `<button type="button" class="chip-btn ${ST.countries.includes(c.cc) ? 'on' : ''}" data-cc="${c.cc}" aria-pressed="${ST.countries.includes(c.cc)}">${flag(c.cc)} ${escapeHtml(tx(c.name))} <small>${c.count}</small></button>`).join('')}</div>
    ${ST.countries.length ? '' : `<p class="note">${X('Выбери хотя бы одну страну.', 'Pick at least one country.', 'Kamida bitta davlatni tanlang.')}</p>`}</div>`;
}

// ---------- шанс поступления: баллы из kj_chances + judge() из judge.js ----------
const MY_SCORES = () => { const s = chancesLoad(); return chancesHas(s) ? chancesMe(s) : null; };
const uniRow = u => UNIS.find(r => r[0] === u.name && r[1] === u.cc) || null;
const gapText = (g, row) => ({
  ielts: 'IELTS' + (row[2] ? ' ' + row[2].toFixed(1) : ''),
  sat: 'SAT',
  ru: X('русский язык', 'Russian', 'rus tili'),
  gpa: X('средний балл выше', 'a higher school average', 'yuqoriroq oʻrtacha baho'),
})[g] || g;

function chanceHtml(u) {
  const me = MY_SCORES(), row = uniRow(u);
  if (!me || !row) return '';
  const j = judge(row, me);
  const gaps = j.gaps.map(g => GAP_COURSE_KEY[g]
    ? `<button type="button" class="st-gap" data-gapkey="${GAP_COURSE_KEY[g]}">${escapeHtml(gapText(g, row))} <span aria-hidden="true">→</span> ${X('курсы', 'courses', 'kurslar')}</button>`
    : `<span class="st-gap st-gap-plain">${escapeHtml(gapText(g, row))}</span>`).join('');
  return `<div class="st-chance st-ch-${j.cat}"><span class="st-ch-tag">${t('ch_' + j.cat)}</span>
    <span class="st-ch-gaps">${gaps ? `<small>${X('Чего не хватает', 'What is missing', 'Nima yetishmaydi')}:</small> ${gaps}` : j.cat === 'reach'
      ? `<small>${escapeHtml(j.notes.join(' · ')) || X('Очень высокий конкурс', 'Very competitive', 'Tanlov juda yuqori')}</small>`
      : `<small>${X('Баллов хватает', 'Your scores are enough', 'Ballaringiz yetarli')}</small>`}</span></div>`;
}

function scoresFormHtml() {
  const s = chancesLoad() || {};
  const ielts = [9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5, 4.5, 4];
  return `<form class="st-scores-form" id="st-scores" novalidate>
    <div class="calc-form">
      <label class="calc-field"><span>${t('ch_ielts')}</span><select class="select" name="ielts"><option value="">${t('ch_no_ielts')}</option>${ielts.map(v => `<option value="${v}" ${String(s.ielts) === String(v) ? 'selected' : ''}>${v.toFixed(1)}</option>`).join('')}</select></label>
      <label class="calc-field"><span>${t('ch_gpa')}</span><input class="input" name="gpa" type="number" min="3" max="5" step="0.1" inputmode="decimal" placeholder="4.5" value="${chancesHas(s) ? escapeHtml(String(s.gpa)) : ''}"></label>
      <label class="calc-field"><span>${t('ch_sat')}</span><input class="input" name="sat" type="number" min="400" max="1600" step="10" inputmode="numeric" placeholder="1400" value="${s.sat ? escapeHtml(String(s.sat)) : ''}"></label>
      <label class="calc-field"><span>${t('ch_olymp')}</span><select class="select" name="olymp">${[0, 1, 2, 3].map(v => `<option value="${v}" ${String(s.olymp || 0) === String(v) ? 'selected' : ''}>${t('ch_ol' + v)}</option>`).join('')}</select></label>
    </div>
    <label class="pick" style="margin-top:14px"><input type="checkbox" name="ru" ${s.ru ? 'checked' : ''}><span>${t('ch_ru')}</span></label>
    <p class="st-err" id="st-sc-err" role="alert">${escapeHtml(SC.err)}</p>
    <div class="more-row" style="justify-content:flex-start;margin-top:12px"><button type="submit" class="btn btn-gold">${X('Показать шансы', 'Show my chances', 'Imkoniyatlarni koʻrsatish')}</button>${chancesHas(s) ? `<button type="button" class="btn btn-ghost" id="st-sc-cancel">${t('cancel')}</button>` : ''}</div>
  </form>`;
}

function scoresBlockHtml() {
  const me = MY_SCORES();
  if (!me || SC.edit) {
    return `<div class="st-scores"><h3>${X('Твой шанс поступления', 'Your admission chances', 'Oliygohga kirish imkoniyatingiz')}</h3>
      <p class="note" style="margin-top:0">${X('Введи баллы один раз — у каждого вуза ниже появится метка шанса и подсказка, чего не хватает. Баллы хранятся только в этом браузере.', 'Enter your scores once — every university below gets a chance label and a hint of what is missing. Scores stay in this browser only.', 'Ballarni bir marta kiriting — quyidagi har bir oliygohda imkoniyat belgisi va nima yetishmasligi koʻrinadi. Ballar faqat shu brauzerda saqlanadi.')}</p>
      ${scoresFormHtml()}</div>`;
  }
  const parts = [`${t('ch_ielts')}: <b>${me.ielts == null ? '—' : me.ielts.toFixed(1)}</b>`, `${X('Средний балл', 'GPA', 'Oʻrtacha baho')}: <b>${me.gpa.toFixed(1)}</b>`,
    me.sat ? `SAT: <b>${me.sat}</b>` : '', `${t('ch_olymp')}: <b>${t('ch_ol' + me.olymp)}</b>`, me.ru ? X('русский: да', 'Russian: yes', 'rus tili: ha') : ''].filter(Boolean);
  return `<div class="st-scores st-scores-sum"><span>${X('Твои баллы', 'Your scores', 'Sizning ballaringiz')}: ${parts.join(' · ')}</span>
    <button type="button" class="chip-btn" id="st-sc-edit">${X('Изменить', 'Edit', 'Oʻzgartirish')}</button>
    <a class="chip-btn" href="/chances?field=${ST.field}">${X('Полный калькулятор', 'Full calculator', 'Toʻliq kalkulyator')}</a></div>`;
}

function uniCardHtml(u) {
  const q = `name=${encodeURIComponent(u.name)}&cc=${u.cc}&field=${ST.field}`;
  const fitTag = u.fit === 'direct' ? X('профильный', 'strong in this field', 'profilli')
    : u.fit === 'area' ? X('близкая область', 'related area', 'yaqin soha') : X('не профильный', 'not specialised', 'profilsiz');
  return `<div class="uni uni-top ${u.profile ? '' : 'st-off'}">
    <div class="meta"><b>${escapeHtml(nm(u.name))}</b>
      <span>${escapeHtml(tx(u.summary))}</span>
      <div class="uni-tags"><em class="${u.profile ? 'st-ok' : 'st-warn'}">${fitTag}</em></div>${chanceHtml(u)}</div>
    <div class="uni-price"><b>${usd(u.tuitionUsd)}</b><small>${X('обучение в год', 'tuition / year', 'yillik oʻqish')}</small></div>
    <div class="uni-acts"><a class="btn btn-ghost" href="/cost?${q}">${X('Стоимость', 'Cost', 'Narx')}</a>
      <a class="btn btn-ghost" href="/chances?${q}">${X('Шансы', 'Chances', 'Imkoniyat')}</a>
      <a class="btn btn-ghost" href="/path?${q}">${X('Конвейер', 'Pipeline', 'Konveyer')}</a>${heart(u.name, u.cc)}</div>
  </div>`;
}

function unisBlock() {
  if (!ST.field || !TOPS.length) return '';
  return `<div class="st-block"><h2 class="st-h"><span class="st-n">3</span>${X('Топ-3 вуза в каждой стране', 'Top 3 universities in each country', 'Har bir davlatda 3 ta eng yaxshi oliygoh')}</h2>
    ${scoresBlockHtml()}
    ${TOPS.map(tp => `<div class="st-country"><h3>${flag(tp.cc)} ${escapeHtml(tx(tp.countryName))}</h3>
      ${tp.unis.length ? `<div class="uni-list">${tp.unis.map(uniCardHtml).join('')}</div>` : `<div class="empty">${X('Для этой страны пока нет вузов в базе.', 'No universities in the database for this country yet.', 'Bu davlat uchun bazada hozircha oliygoh yoʻq.')}</div>`}
      ${tp.note ? `<p class="note st-warn-note">${escapeHtml(tx(tp.note))}</p>` : ''}</div>`).join('')}
    <p class="note">${X('Цены и баллы — ориентир 2026, без грантов и скидок. Шанс — оценка по твоим баллам, не гарантия: вузы смотрят ещё эссе и достижения.', 'Prices and scores are 2026 benchmarks, before grants and discounts. The chance is an estimate from your scores, not a guarantee: universities also weigh essays and achievements.', 'Narx va ballar — 2026-yil mezoni, grant va chegirmalarsiz. Imkoniyat — ballaringiz boʻyicha baho, kafolat emas: oliygohlar esse va yutuqlarni ham koʻradi.')}</p>
    <div class="more-row"><button type="button" class="btn btn-gold btn-lg" id="st-go">${X('С чего начать', 'Where to start', 'Nimadan boshlash kerak')} →</button></div></div>`;
}

const groups = () => [
  ['language', X('Язык', 'Language', 'Til')], ['exam', X('Экзамены', 'Exams', 'Imtihonlar')], ['prep', X('Подготовка', 'Preparation', 'Tayyorgarlik')],
  ['grades', X('Оценки', 'Grades', 'Baholar')], ['docs', X('Документы', 'Documents', 'Hujjatlar')],
];
function checkNote(it) {
  if (!it.check) return '';
  return `<span class="st-check">${X('уточнить на сайте вуза', 'check on the university website', 'oliygoh saytida aniqlang')}${it.src ? ` · <a href="${escapeHtml(it.src)}" target="_blank" rel="noopener noreferrer">${X('источник', 'source', 'manba')} ↗</a>` : ''}</span>`;
}
function itemHtml(it, total) {
  const all = it.unis.length >= total;
  const per = Object.entries(it.perUni || {});
  return `<div class="st-item"><b>${escapeHtml(tx(it.title))}</b>
    ${tx(it.text) ? `<p>${escapeHtml(tx(it.text))}</p>` : ''}
    ${per.length > 1 ? `<div class="uni-tags">${per.map(([n, v]) => `<em>${escapeHtml(nm(n))}: ${escapeHtml(String(v))}</em>`).join('')}</div>` : ''}
    <div class="st-for">${all ? X('Нужно для всех показанных вузов', 'Needed for all shown universities', 'Barcha koʻrsatilgan oliygohlar uchun kerak')
      : X('Нужно для', 'Needed for', 'Kerak') + ': ' + escapeHtml(it.unis.map(nm).join(', '))}</div>
    ${checkNote(it)}</div>`;
}

function reqBlock() {
  if (!TPL) return '';
  const total = TPL.unis.length;
  const body = groups().map(([g, title]) => {
    const its = TPL.items.filter(i => i.group === g);
    return its.length ? `<div class="st-group"><h3>${title}</h3>${its.map(i => itemHtml(i, total)).join('')}</div>` : '';
  }).join('');
  const dl = `<div class="st-group"><h3>${X('Сроки подачи по странам', 'Application deadlines by country', 'Davlatlar boʻyicha topshirish muddatlari')}</h3>
    ${TPL.deadlines.map(d => `<div class="st-item"><b>${flag(d.cc)} ${escapeHtml(tx(d.country))}</b><p>${escapeHtml(tx(d.text))}</p>
      ${d.check ? `<span class="st-check">${X('уточнить на сайте вуза', 'check on the university website', 'oliygoh saytida aniqlang')}${d.src ? ` · <a href="${escapeHtml(d.src)}" target="_blank" rel="noopener noreferrer">${X('источник', 'source', 'manba')} ↗</a>` : ''}</span>` : ''}</div>`).join('')}</div>`;
  const c = TPL.cost;
  const cost = c ? `<div class="st-group"><h3>${X('Стоимость', 'Cost', 'Narx')}</h3><div class="st-item">
    <b>${usd(c.tuitionUsd.min)} – ${usd(c.tuitionUsd.max)} <small>${X('обучение в год', 'tuition / year', 'yillik oʻqish')}</small></b><p>${escapeHtml(tx(c.text))}</p>
    <span class="st-check">${X('уточнить на сайте вуза', 'check on the university website', 'oliygoh saytida aniqlang')}</span></div></div>` : '';
  return `<div class="st-block" id="st-req"><h2 class="st-h"><span class="st-n">4</span>${X('С чего начать: что нужно для твоих вузов', 'Where to start: what your universities need', 'Nimadan boshlash: oliygohlaringiz uchun nima kerak')}</h2>
    <p class="note" style="margin-top:0">${X('Один общий список на все показанные вузы: сначала самое важное и долгое.', 'One shared list for all shown universities: the most important and slowest items first.', 'Barcha koʻrsatilgan oliygohlar uchun bitta umumiy roʻyxat: avval eng muhim va uzoq davom etadigani.')}</p>
    ${body}${dl}${cost}</div>`;
}

// Цена: нет опубликованной → «уточняйте в центре»; диапазон; за что цена; пояснение
function priceHtml(c) {
  if (c.priceUzs == null) return `<b class="st-price-na">${X('Цену уточняйте в центре', 'Ask the centre for the price', 'Narxni markazdan soʻrang')}</b>`;
  const per = c.pricePer === 'month' ? ' / ' + X('мес.', 'month', 'oy') : c.pricePer === 'course' ? ' ' + X('за курс', 'per course', 'kurs uchun') : '';
  const sum = c.priceUzsMax && c.priceUzsMax > c.priceUzs ? `${num(c.priceUzs)} – ${uzs(c.priceUzsMax)}` : uzs(c.priceUzs);
  return `<b>${sum}${per}</b>`;
}
// http(s)-ссылка для href (иначе пусто); телефон → tel:
const safeUrl = u => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(u.trim())) ? u.trim() : '';
const telHref = p => 'tel:' + String(p).replace(/[^\d+]/g, '');
// номера из правок центра приходят как +998XXXXXXXXX — показываем привычно: +998 90 123 45 67
const showPhone = p => { const m = String(p).match(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/); return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : String(p); };
function contactsHtml(c) {
  const ce = c.center, d = `data-center="${escapeHtml(c.centerId)}" data-course-id="${escapeHtml(c.id)}"`;
  const phones = (Array.isArray(ce.phones) && ce.phones.length ? ce.phones : ce.phone ? [ce.phone] : []).filter(p => /^[\d\s()+-]{5,25}$/.test(p));
  const out = [];
  if (phones.length) out.push(`<a class="btn btn-gold" href="${telHref(phones[0])}" data-track="phone" ${d}>${X('Позвонить', 'Call', 'Qoʻngʻiroq qilish')} ${escapeHtml(showPhone(phones[0]))}</a>`);
  const link = (ch, label) => { const h = safeUrl(ce[ch]); return h ? `<a class="btn btn-ghost" href="${escapeHtml(h)}" target="_blank" rel="noopener noreferrer" data-track="${ch}" ${d}>${label} ↗</a>` : ''; };
  out.push(link('instagram', 'Instagram'), link('telegram', 'Telegram'), link('website', X('Сайт', 'Website', 'Sayt')));
  const more = phones.slice(1).map(p => `<a href="${telHref(p)}" data-track="phone" ${d}>${escapeHtml(showPhone(p))}</a>`).join(' · ');
  const addr = ce.address ? `<small class="st-addr">${X('Адрес', 'Address', 'Manzil')}: ${escapeHtml(tx(ce.address))}</small>` : '';
  const none = !out.some(Boolean);
  // пометка к телефону (например, «общий номер университета») — только если номер показан
  const pnote = phones.length && ce.phoneNote ? `<small class="st-phones">${escapeHtml(tx(ce.phoneNote))}</small>` : '';
  return `<div class="st-contacts">${out.join('')}${none ? `<small>${X('Контакты центра уточняйте на его странице в соцсетях или 2GIS.', 'Look up the centre’s contacts on its social media page or 2GIS.', 'Markaz aloqa maʼlumotlarini uning ijtimoiy tarmoq sahifasi yoki 2GIS dan toping.')}</small>` : ''}</div>
    ${pnote}${more ? `<small class="st-phones">${X('Другие номера', 'Other numbers', 'Boshqa raqamlar')}: ${more}</small>` : ''}${addr}`;
}
function courseHtml(c) {
  const ce = c.center;
  const tags = [tx(c.duration), tx(c.formatLabel)].filter(Boolean).map(s => `<em>${escapeHtml(s)}</em>`).join('');
  return `<div class="st-course" data-cid="${escapeHtml(c.id)}" data-center="${escapeHtml(c.centerId)}">
    <div class="st-course-top"><b>${escapeHtml(tx(c.title))}</b></div>
    <span>${escapeHtml(tx(ce.name))} · ${escapeHtml(tx(ce.city))}</span>
    ${tags ? `<div class="uni-tags">${tags}</div>` : ''}
    <div class="st-course-bot">${priceHtml(c)}${LEAD_FORM ? `<button type="button" class="btn btn-gold" data-course="${c.id}">${X('Записаться', 'Sign up', 'Yozilish')}</button>` : ''}</div>
    ${c.priceNote && tx(c.priceNote) ? `<small class="st-note">${escapeHtml(tx(c.priceNote))}</small>` : ''}
    ${contactsHtml(c)}
    ${ce.srcType === 'directory' ? `<small class="st-note st-dir">${X('Данные из справочника — перед записью уточните у центра.', 'Data from a directory — confirm with the centre before signing up.', 'Maʼlumot maʼlumotnomadan olingan — yozilishdan oldin markazdan aniqlang.')}</small>` : ''}
  </div>`;
}
function coursesBlock() {
  if (!TPL) return '';
  if (!CRS.length) return `<div class="st-block"><h2 class="st-h"><span class="st-n">5</span>${X('Курсы', 'Courses', 'Kurslar')}</h2><div class="empty">${X('Для этих пунктов курсов пока нет.', 'No courses for these items yet.', 'Bu bandlar uchun kurslar hozircha yoʻq.')}</div></div>`;
  const seenKey = new Set();
  return `<div class="st-block" id="st-courses"><h2 class="st-h"><span class="st-n">5</span>${X('Курсы учебных центров Ташкента', 'Courses from learning centres in Tashkent', 'Toshkent oʻquv markazlari kurslari')}</h2>
    <p class="note" style="margin-top:0">${X('Реальные центры Ташкента: контакты и цены взяты с их открытых страниц. Мы не принимаем заявки — позвони или напиши центру напрямую и уточни актуальную цену и расписание.', 'Real centres in Tashkent: contacts and prices come from their public pages. We do not take applications — call or message the centre directly and confirm the current price and schedule.', 'Toshkentdagi haqiqiy markazlar: aloqa va narxlar ularning ochiq sahifalaridan olingan. Biz ariza qabul qilmaymiz — markazga oʻzingiz qoʻngʻiroq qiling yoki yozing, joriy narx va jadvalni aniqlang.')}</p>
    ${CRS.map(g => { const id = g.courseKey && !seenKey.has(g.courseKey) ? (seenKey.add(g.courseKey), ` id="st-ck-${g.courseKey}"`) : '';
      return `<div class="st-group"${id}><h3>${escapeHtml(tx(g.itemTitle))}</h3><div class="st-courses">${g.courses.map(courseHtml).join('')}</div></div>`; }).join('')}</div>`;
}

function render() {
  compute();
  app.innerHTML = `<div class="page-head"><span class="kicker">${X('Твой путь', 'Your path', 'Sizning yoʻlingiz')}</span>
      <h1>${X('С чего начать', 'Where to start', 'Nimadan boshlash kerak')}</h1>
      <p>${X('Выбери страны — получишь топ-3 вуза в каждой, общий список требований и курсы, которые помогут подготовиться.', 'Pick countries — get the top 3 universities in each, one shared requirements list and courses to help you prepare.', 'Davlatlarni tanlang — har birida 3 ta eng yaxshi oliygoh, umumiy talablar roʻyxati va tayyorlanishga yordam beruvchi kurslarni olasiz.')}</p></div>
    ${fieldBlock()}${countriesBlock()}${unisBlock()}${reqBlock()}${coursesBlock()}`;
  document.title = 'Noventis — ' + X('с чего начать', 'where to start', 'nimadan boshlash');
  const sel = document.getElementById('st-field-sel');
  if (sel) sel.value = '';
  saveUrl();
  observeCourses();
}

// перейти к курсам нужного пункта («чего не хватает» → курсы)
function gotoCourses(key) {
  if (!ST.started) { ST.started = true; render(); }
  const el = document.getElementById('st-ck-' + key);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  else toast(X('Курсов по этому пункту пока нет', 'No courses for this item yet', 'Bu band boʻyicha kurslar hozircha yoʻq'));
}

// ---------- события ----------
function setField(id) {
  if (!FIELDS[id]) return;
  const old = ST.field;
  if (old && old !== id && !ST.alts.includes(old)) ST.alts.unshift(old);
  ST.alts = ST.alts.filter(a => a !== id).slice(0, 4);
  ST.field = id;
  render();
}
app.addEventListener('click', e => {
  const f = e.target.closest('[data-field]');
  if (f) { setField(f.dataset.field); return; }
  const c = e.target.closest('[data-cc]');
  if (c) {
    const cc = c.dataset.cc, i = ST.countries.indexOf(cc);
    if (i >= 0) ST.countries.splice(i, 1);
    else if (ST.countries.length >= 12) return toast(X('Не больше 12 стран', 'No more than 12 countries', '12 tadan ortiq davlat boʻlmaydi'));
    else ST.countries.push(cc);
    if (!ST.countries.length) ST.started = false;
    render();
    return;
  }
  if (e.target.closest('#st-go')) {
    ST.started = true; render();
    document.getElementById('st-req')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const g = e.target.closest('[data-gapkey]');
  if (g) { gotoCourses(g.dataset.gapkey); return; }
  if (e.target.closest('#st-sc-edit')) { SC.edit = true; SC.err = ''; render(); return; }
  if (e.target.closest('#st-sc-cancel')) { SC.edit = false; SC.err = ''; render(); return; }
  // клик по контакту центра — в статистику (переход по ссылке не отменяем)
  const tr = e.target.closest('[data-track]');
  if (tr) { sendTrack({ type: 'contact', centerId: tr.dataset.center, courseId: tr.dataset.courseId, channel: tr.dataset.track }); return; }
  const b = e.target.closest('[data-course]');
  if (LEAD_FORM && b) openForm(COURSE_BY_ID[b.dataset.course]);
});
// форма баллов для шанса поступления: сохраняем туда же, откуда читает /chances
app.addEventListener('submit', e => {
  if (e.target.id !== 'st-scores') return;
  e.preventDefault();
  const f = e.target, gpa = Number(String(f.gpa.value).replace(',', '.'));
  if (!(gpa >= 3 && gpa <= 5)) {
    SC.err = X('Введи средний балл от 3 до 5.', 'Enter a school average from 3 to 5.', '3 dan 5 gacha oʻrtacha bahoni kiriting.');
    const p = document.getElementById('st-sc-err'); if (p) p.textContent = SC.err;
    return;
  }
  const sat = parseInt(f.sat.value, 10);
  chancesSave({ ielts: f.ielts.value, sat: sat >= 400 && sat <= 1600 ? String(sat) : '', gpa: String(gpa), olymp: f.olymp.value, ru: f.ru.checked });
  SC.edit = false; SC.err = '';
  render();
});
app.addEventListener('change', e => { if (e.target.id === 'st-field-sel' && e.target.value) setField(e.target.value); });
document.addEventListener('langchange', () => { if (!document.querySelector('.modal-back')) render(); });
document.addEventListener('favchange', () => paintHearts());

// ---------- запись на курс ----------
const ERR = {
  name_invalid: () => X('Введите имя (от 2 до 60 символов)', 'Enter your name (2 to 60 characters)', 'Ismingizni kiriting (2 dan 60 gacha belgi)'),
  phone_invalid: () => X('Введите номер в формате +998 90 123 45 67', 'Enter a number like +998 90 123 45 67', 'Raqamni +998 90 123 45 67 koʻrinishida kiriting'),
  city_invalid: () => X('Введите город (от 2 до 60 символов)', 'Enter your city (2 to 60 characters)', 'Shaharni kiriting (2 dan 60 gacha belgi)'),
};
const FIELD_OF_ERR = { name_invalid: 'name', phone_invalid: 'phone', city_invalid: 'city' };

function leadPayload(course, v) {
  const unis = shownUnis().map(u => ({ name: u.name, cc: u.cc }));
  // сервер принимает до 4 КБ на поле — режем список вузов, если стран очень много
  while (unis.length && JSON.stringify(unis).length > 3500) unis.pop();
  return {
    name: v.name, phone: v.phone, city: v.city,
    course_id: course.id, center_id: course.centerId,
    course_title: course.title.ru, center_name: course.center.name.ru,
    field: ST.field,
    test_summary: { field: ST.field, fields: (ST.testFields.length ? ST.testFields : [ST.field, ...ST.alts].map(id => ({ id }))).slice(0, 5) },
    countries: ST.countries.slice(), unis, lang: LANG,
  };
}

function openForm(course) {
  if (!course) return;
  const back = document.createElement('div');
  back.className = 'modal-back';
  const auto = [
    [X('Курс', 'Course', 'Kurs'), tx(course.title)], [X('Центр', 'Centre', 'Markaz'), tx(course.center.name)],
    [X('Направление', 'Field', 'Yoʻnalish'), fname(ST.field)],
    [X('Страны', 'Countries', 'Davlatlar'), ST.countries.map(cname).join(', ')],
    [X('Вузы', 'Universities', 'Oliygohlar'), shownUnis().map(u => nm(u.name)).join(', ')],
  ];
  back.innerHTML = `<div class="modal st-modal" role="dialog" aria-modal="true"><h3>${X('Запись на курс', 'Sign up for the course', 'Kursga yozilish')}</h3>
    <form id="st-form" novalidate>
      <label class="calc-field"><span>${X('Имя', 'Name', 'Ism')}</span><input class="input" name="name" autocomplete="name" maxlength="60" value="${escapeHtml(ME ? ME.name : '')}"><small class="st-err" data-e="name"></small></label>
      <label class="calc-field"><span>${X('Телефон', 'Phone', 'Telefon')}</span><input class="input" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="25" placeholder="+998 90 123 45 67" value="+998 "><small class="st-err" data-e="phone"></small></label>
      <label class="calc-field"><span>${X('Город', 'City', 'Shahar')}</span><input class="input" name="city" autocomplete="address-level2" maxlength="60"><small class="st-err" data-e="city"></small></label>
      <dl class="st-auto">${auto.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join('')}</dl>
      <p class="st-err" id="st-gen" role="alert"></p>
      <div class="row"><button type="submit" class="btn btn-gold" id="st-send">${X('Отправить заявку', 'Send request', 'Ariza yuborish')}</button><button type="button" class="btn btn-ghost" data-close>${t('cancel')}</button></div>
    </form></div>`;
  const close = () => { back.remove(); removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(back);
  const form = back.querySelector('#st-form');
  form.name.focus();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    back.querySelectorAll('.st-err').forEach(el => { el.textContent = ''; });
    const btn = back.querySelector('#st-send');
    if (btn.disabled) return;
    const btnText = btn.textContent;
    btn.disabled = true;
    btn.textContent = X('Отправляем…', 'Sending…', 'Yuborilmoqda…');
    const r = await api('/api/leads', { method: 'POST', body: leadPayload(course, { name: form.name.value.trim(), phone: form.phone.value.trim(), city: form.city.value.trim() }) }).catch(() => ({ ok: false, status: 0, data: {} }));
    btn.disabled = false;
    btn.textContent = btnText;
    if (r.ok) {
      back.querySelector('.modal').innerHTML = `<h3>${X('Заявка сохранена', 'Request saved', 'Ariza saqlandi')}</h3>
        <p>${X('Заявка сохранена, мы передадим её центру.', 'Request saved, we will pass it to the centre.', 'Ariza saqlandi, uni markazga topshiramiz.')}</p>
        <div class="row">${ME ? `<a class="btn btn-ghost" href="/profile#leads">${X('Мои заявки', 'My requests', 'Arizalarim')}</a>` : ''}<button type="button" class="btn btn-gold" data-close>${X('Готово', 'Done', 'Tayyor')}</button></div>`;
      return;
    }
    const code = r.data && r.data.error;
    if (r.status === 429 && r.data.message) { back.querySelector('#st-gen').textContent = r.data.message; return; }
    if (FIELD_OF_ERR[code]) { back.querySelector(`[data-e="${FIELD_OF_ERR[code]}"]`).textContent = ERR[code](); form[FIELD_OF_ERR[code]].focus(); return; }
    back.querySelector('#st-gen').textContent = code === 'field_too_large'
      ? X('Слишком много данных: выбери меньше стран.', 'Too much data: pick fewer countries.', 'Maʼlumot juda koʻp: kamroq davlat tanlang.')
      : code === 'course_invalid'
      ? X('Курс не найден, обновите страницу.', 'Course not found, please refresh the page.', 'Kurs topilmadi, sahifani yangilang.')
      : t(r.status === 429 ? 'err_too_many' : 'err_server');
  });
}

// ---------- запуск ----------
document.addEventListener('DOMContentLoaded', async () => {
  readUrl();
  render();
  // правки центров: если пришли — перерисовываем курсы; если API недоступен — остаётся каталог
  loadOverrides().then(() => {
    // правок нет — страница уже нарисована на каталоге, второй render не нужен
    const has = OVR && (Object.keys(OVR.centers).length || Object.keys(OVR.courses).length);
    if (has && !document.querySelector('.modal-back')) render();
  });
  // вход и последний результат теста — в фоне; когда придут, дорисовываем
  loadAuthBg(async () => {
    if (!ME) return;
    const r = await api('/api/results');
    const last = (r.data.results || []).find(x => x.category === 'university' && x.summary && Array.isArray(x.summary.fields) && x.summary.fields.length);
    if (last) {
      const fs = last.summary.fields.filter(f => FIELDS[f.id]);
      ST.testFields = fs.slice(0, 5).map(f => ({ id: f.id, pct: f.pct }));
      if (!ST.field && fs.length) {
        ST.field = fs[0].id;
        ST.alts = fs.slice(1, 3).map(f => f.id);
      }
      render();
    }
  });
  gsap.from('.page-head > *, .st-block', { y: 30, opacity: 0, stagger: .07, duration: 1, ease: 'expo.out' });
});
