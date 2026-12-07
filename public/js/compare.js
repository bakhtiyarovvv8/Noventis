// Сравнение вузов: до 3 вузов рядом — поступление, деньги, гранты, направления.
// Выбор хранится в адресе (?u=US|MIT&u=KR|KAIST&field=it) и в localStorage['kj_compare'].
const $ = id => document.getElementById(id);
const T3 = (ru, en, uz) => tx({ ru, en, uz });
const STORE = 'kj_compare', MAX = 3;

// ---------- состояние ----------
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const parseKey = k => { const i = String(k).indexOf('|'); return i < 1 ? null : findUni(k.slice(i + 1), k.slice(0, i).toUpperCase()); };
const validKeys = list => [...new Set((list || []).map(parseKey).filter(Boolean).map(uniKey))];

let sel = [], field = '';
(() => {
  const p = new URLSearchParams(location.search);
  const stored = lsGet(STORE) || {};
  const fromUrl = validKeys(p.getAll('u'));
  const fromStore = validKeys(stored.u);
  if (fromUrl.length > 1) sel = fromUrl.slice(0, MAX);
  else if (fromUrl.length === 1) {   // один ?u= — добавляем к сохранённым (кнопка «Сравнить» в карточке вуза)
    sel = fromStore.filter(k => k !== fromUrl[0]);
    if (sel.length >= MAX) sel.shift();
    sel.push(fromUrl[0]);
  } else sel = fromStore.slice(0, MAX);
  const f = p.get('field') ?? stored.field ?? '';
  field = FIELDS[f] ? f : '';
})();

function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ u: sel, field })); } catch {}
  const qs = sel.map(k => 'u=' + encodeURIComponent(k).replace(/%7C/g, '|')).concat(field ? ['field=' + field] : []).join('&');
  try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '')); } catch {}
}
const unis = () => sel.map(parseKey).filter(Boolean);

// ---------- «Твой шанс»: та же логика, что judge() в chances.js ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hasFlag = (u, f) => u[6].split(/[\s,]+/).includes(f);
function readMe() {
  const s = lsGet('kj_chances');
  if (!s || typeof s !== 'object' || !Object.keys(s).length) return null;
  const sat = parseInt(s.sat, 10);
  return {
    ielts: s.ielts ? Number(s.ielts) : null,
    sat: sat >= 400 && sat <= 1600 ? sat : null,
    gpa: s.gpa ? Number(s.gpa) : 4.5,
    olymp: clamp(Number(s.olymp) || 0, 0, 3),
    ru: !!s.ru,
  };
}
function judge(u, me) {
  const [, , reqI, reqS, reqG, tier] = u;
  const gaps = [];
  let blocked = false;
  if (reqI && (me.ielts == null || me.ielts < reqI)) { gaps.push(T3('нужен IELTS ' + reqI.toFixed(1), 'IELTS ' + reqI.toFixed(1) + ' needed', 'IELTS ' + reqI.toFixed(1) + ' kerak')); blocked = true; }
  if (hasFlag(u, 'ru') && !me.ru) { gaps.push(T3('нужен русский язык', 'Russian is required', 'rus tili kerak')); blocked = true; }
  if (hasFlag(u, 'sat') && me.sat == null) { gaps.push(T3('нужен SAT', 'SAT is required', 'SAT kerak')); blocked = true; }
  let m = (me.gpa - reqG) * 2 + [0, .3, .8, 1.5][me.olymp];
  if (reqI && me.ielts != null) m += clamp(me.ielts - reqI, -2, 1.5);
  if (reqS) m += me.sat != null ? clamp((me.sat - reqS) / 100, -3, 1.5) : (tier <= 2 ? -.5 : 0);
  if (!blocked && m < -1) gaps.push(T3('нужен балл выше', 'a higher school average is needed', 'oʻrtacha baho yuqoriroq boʻlishi kerak'));
  let cat;
  if (blocked || tier === 1) cat = 'reach';
  else if (tier === 2) cat = m >= 1 ? 'match' : 'reach';
  else if (tier === 3) cat = m >= 1 ? 'safe' : m >= -.3 ? 'match' : 'reach';
  else cat = m >= 0 ? 'safe' : m >= -1 ? 'match' : 'reach';
  return { cat, m, gaps };
}
const CAT = {
  safe: [{ ru: 'С запасом', en: 'Safe', uz: 'Zaxira' }, 3],
  match: [{ ru: 'Реально', en: 'Realistic', uz: 'Real' }, 2],
  reach: [{ ru: 'Мечта', en: 'Dream', uz: 'Orzu' }, 1],
};

// ---------- расчёты по вузу ----------
function money4(u) {
  const c = COUNTRY(u[1]);
  const total = uniYear(u, true);
  return {
    tuition: uniTuition(u),
    live: c ? (c.live[0] + c.live[1]) / 2 * 12 : null,
    once: c ? c.once : null,
    total, four: total * 4,
  };
}
const TIER = () => [, T3('топ мира', 'world top', 'dunyo topi'), T3('очень сильный', 'very strong', 'juda kuchli'), T3('сильный', 'strong', 'kuchli'), T3('доступный', 'accessible', 'qulay')];
const COVERS = () => ({
  full: T3('обучение и жизнь', 'tuition and living', 'oʻqish va yashash'),
  tuition: T3('обучение', 'tuition', 'oʻqish'),
  partial: T3('часть обучения', 'part of tuition', 'oʻqishning bir qismi'),
});

// ---------- строки таблицы ----------
// val — число для ★, best — 'min' или 'max'
function rowsDef(ctx) {
  const dash = '—';
  const link = (href, txt) => `<a href="${href}" style="color:var(--gold-2);text-decoration:underline">${txt}</a>`;
  const q = u => `name=${encodeURIComponent(u[0])}&cc=${u[1]}${field ? '&field=' + field : ''}`;
  return [
    { sec: T3('Поступление', 'Admission', 'Qabul') },
    { label: T3('Уровень', 'Level', 'Daraja'), cell: u => `${u[5]} · ${tx(TIER()[u[5]])}` },
    { label: T3('Твой шанс', 'Your chance', 'Sizning imkoniyatingiz'),
      cell: u => {
        if (!ctx.me) return link('/chances' + (field ? '?field=' + field : ''), T3('Заполни калькулятор шансов', 'Fill in the chances calculator', 'Imkoniyat kalkulyatorini toʻldiring'));
        const j = ctx.judge.get(uniKey(u));
        return `<span class="cmp-badge ${j.cat}">${tx(CAT[j.cat][0])}</span>${j.gaps.length ? `<small>${j.gaps.map(escapeHtml).join(' · ')}</small>` : ''}`;
      },
      val: u => ctx.me ? CAT[ctx.judge.get(uniKey(u)).cat][1] : null, best: 'max' },
    { label: 'IELTS', cell: u => u[2] ? u[2].toFixed(1) : (u[1] === 'UZ' ? T3('тест uzbmb / экзамен вуза', 'uzbmb test / university exam', 'uzbmb testi / oliygoh imtihoni') : dash),
      val: u => u[2] || null, best: 'min' },
    { label: 'SAT', cell: u => u[3] ? String(u[3]) : dash, val: u => u[3] || null, best: 'min' },
    { label: T3('Средний балл (из 5)', 'School average (of 5)', 'Oʻrtacha baho (5 dan)'), cell: u => u[4].toFixed(1), val: u => u[4], best: 'min' },
    { label: T3('Особые условия', 'Special terms', 'Alohida shartlar'),
      cell: u => {
        const a = [];
        if (hasFlag(u, 'f')) a.push(T3('Foundation (подготовительный год)', 'Foundation year', 'Foundation (tayyorlov yil)'));
        if (hasFlag(u, 's')) a.push(T3('Studienkolleg (подготовительный курс)', 'Studienkolleg (prep course)', 'Studienkolleg (tayyorlov kurs)'));
        if (hasFlag(u, 'sat')) a.push(T3('SAT обязателен', 'SAT is required', 'SAT majburiy'));
        if (hasFlag(u, 'ru')) a.push(T3('обучение на русском', 'taught in Russian', 'rus tilida oʻqitiladi'));
        return a.length ? `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>` : dash;
      } },

    { sec: T3('Деньги в год', 'Money per year', 'Yillik xarajat') },
    { label: T3('Обучение', 'Tuition', 'Oʻqish'), cell: u => money(money4(u).tuition) + (uniFeeOnly(u) ? T3(' (только взнос)', ' (fee only)', ' (faqat badal)') : ''), val: u => money4(u).tuition, best: 'min' },
    { label: T3('Жизнь (среднее × 12)', 'Living (average × 12)', 'Yashash (oʻrtacha × 12)'), cell: u => { const v = money4(u).live; return v == null ? dash : money(v); }, val: u => money4(u).live, best: 'min' },
    { label: T3('Виза и перелёты', 'Visa and flights', 'Viza va parvozlar'), cell: u => { const v = money4(u).once; return v ? money(v) : dash; }, val: u => money4(u).once || null, best: 'min' },
    { label: T3('Итого в год', 'Total per year', 'Yillik jami'), cell: u => `<b>${money(money4(u).total)}</b>`, val: u => money4(u).total, best: 'min' },
    { label: T3('За 4 года', 'For 4 years', '4 yilga'), cell: u => `<b>${money(money4(u).four)}</b>`, val: u => money4(u).four, best: 'min' },

    { sec: T3('Гранты страны', 'Country grants', 'Davlat grantlari') },
    { label: T3('Что есть', 'Available', 'Mavjudlari'),
      cell: u => {
        const c = COUNTRY(u[1]);
        const g = c ? c.grants.map(k => GRANT_INFO[k]).filter(Boolean) : [];
        return g.length ? `<ul>${g.map(x => `<li>${escapeHtml(tx(x.n))}<small>${T3('покрывает', 'covers', 'qoplaydi')}: ${tx(COVERS()[x.covers])}</small><small>${T3('Уровень', 'Level', 'Daraja')}: ${escapeHtml(tx(x.lvl))}${/^магистратура/.test(x.lvl.ru) ? ' — ' + T3('не для бакалавриата', 'not for bachelor', 'bakalavr uchun emas') : ''}</small></li>`).join('')}</ul>` : dash;
      } },

    { sec: T3('Направления', 'Fields', 'Yoʻnalishlar') },
    ...(field ? [{ label: T3('Сильный в направлении', 'Strong in the field', 'Yoʻnalishda kuchli'),
      cell: u => uniFits(u, field) ? T3('Да', 'Yes', 'Ha') : T3('Нет', 'No', 'Yoʻq'),
      val: u => uniFits(u, field) ? 1 : 0, best: 'max' }] : []),
    { label: T3('Сильные области', 'Strong areas', 'Kuchli sohalar'),
      cell: u => { const hit = field ? fieldAreas(field) : []; return `<div class="uni-tags" style="margin-top:0">${uniAreas(u).map(a => `<em class="${hit.includes(a) ? 'hit' : ''}">${tx(AREA_SHORT[a])}</em>`).join('')}</div>`; } },

    { sec: T3('Действия', 'Actions', 'Harakatlar') },
    { label: '', cell: u => `<div class="cmp-acts"><a class="btn btn-ghost" href="/cost?${q(u)}">${T3('Стоимость', 'Cost', 'Narx')}</a>
      <a class="btn btn-ghost" href="/chances?${q(u)}">${T3('Шансы', 'Chances', 'Imkoniyat')}</a>${heart(u[0], u[1])}</div>` },
  ];
}

// ---------- «Коротко» ----------
function summary(list, ctx) {
  if (list.length < 2) return `<div class="alert cmp-sum">${T3('Добавь ещё хотя бы один вуз — тогда появятся выводы.', 'Add at least one more university to get conclusions.', 'Xulosalar chiqishi uchun yana kamida bitta oliygoh qoʻshing.')}</div>`;
  const name = u => `<b>${escapeHtml(nm(u[0]))}</b>`;
  const items = [];
  const byCost = [...list].sort((a, b) => money4(a).four - money4(b).four);
  const diff = money4(byCost[byCost.length - 1]).four - money4(byCost[0]).four;
  items.push(diff > 0
    ? T3(`Дешевле всего — ${name(byCost[0])}: на ${money(diff)} меньше за 4 года, чем ${name(byCost[byCost.length - 1])}.`,
      `Cheapest — ${name(byCost[0])}: ${money(diff)} less over 4 years than ${name(byCost[byCost.length - 1])}.`,
      `Eng arzoni — ${name(byCost[0])}: 4 yilda ${name(byCost[byCost.length - 1])}dan ${money(diff)} kam.`)
    : T3('По стоимости за 4 года вузы одинаковы.', 'The 4-year cost is the same.', '4 yillik xarajat bir xil.'));
  const byEase = [...list].sort((a, b) => b[5] - a[5] || a[4] - b[4]);
  if (byEase[0][5] !== byEase[byEase.length - 1][5] || byEase[0][4] !== byEase[byEase.length - 1][4])
    items.push(T3(`Проще поступить — ${name(byEase[0])} (уровень ${byEase[0][5]}).`, `Easiest to get into — ${name(byEase[0])} (level ${byEase[0][5]}).`, `Kirish osonroq — ${name(byEase[0])} (${byEase[0][5]}-daraja).`));
  if (ctx.me) {
    const ok = list.filter(u => ctx.judge.get(uniKey(u)).cat !== 'reach');
    items.push(ok.length
      ? T3(`По твоим баллам реальны: ${ok.map(name).join(', ')}.`, `Realistic with your scores: ${ok.map(name).join(', ')}.`, `Ballaringiz boʻyicha real: ${ok.map(name).join(', ')}.`)
      : T3('По твоим баллам пока ни один из них не «реальный» — это «мечта».', 'With your scores none of them is “realistic” yet — all are “dream”.', 'Ballaringiz boʻyicha hozircha hech biri «real» emas — hammasi «orzu».'));
  } else {
    items.push(T3('Чтобы увидеть, какие реальны по баллам, <a href="/chances" style="color:var(--gold-2);text-decoration:underline">заполни калькулятор шансов</a>.',
      'To see which are realistic for you, <a href="/chances" style="color:var(--gold-2);text-decoration:underline">fill in the chances calculator</a>.',
      'Qaysilari real ekanini koʻrish uchun <a href="/chances" style="color:var(--gold-2);text-decoration:underline">imkoniyat kalkulyatorini toʻldiring</a>.'));
  }
  if (field) {
    const fit = list.filter(u => uniFits(u, field)), fn = tx(FIELDS[field].name);
    items.push(fit.length
      ? T3(`Сильны в направлении «${fn}»: ${fit.map(name).join(', ')}.`, `Strong in “${fn}”: ${fit.map(name).join(', ')}.`, `«${fn}» yoʻnalishida kuchli: ${fit.map(name).join(', ')}.`)
      : T3(`В направлении «${fn}» ни один из них не выделен.`, `None of them stands out in “${fn}”.`, `«${fn}» yoʻnalishida hech biri ajralib turmaydi.`));
  }
  return `<article class="card cmp-sum"><h4 class="rank" style="margin:0 0 14px">${T3('Коротко', 'In short', 'Qisqacha')}</h4><ul class="list">${items.map(i => `<li><span>${i}</span></li>`).join('')}</ul></article>`;
}

// ---------- готовые сравнения ----------
const PRESETS = [
  [['MIT', 'US'], ['Stanford University', 'US']],
  [['KAIST', 'KR'], ['Seoul National University', 'KR'], ['Nazarbayev University', 'KZ']],
  [['Inha University in Tashkent', 'UZ'], ['Inha University', 'KR']],
  [['Politecnico di Milano', 'IT'], ['Budapest University of Technology and Economics', 'HU'], ['Imperial College London', 'GB']],
].map(p => p.map(([n, cc]) => findUni(n, cc)).filter(Boolean)).filter(p => p.length > 1);

function emptyState() {
  return `<article class="card"><h4 class="rank" style="margin:0 0 6px">${T3('Готовые сравнения', 'Ready-made comparisons', 'Tayyor taqqoslashlar')}</h4>
    <p class="note" style="margin:0 0 12px">${T3('Нажми, чтобы сразу увидеть таблицу, или найди вузы в поиске выше.', 'Tap one to see the table, or find universities in the search above.', 'Jadvalni koʻrish uchun bosing yoki yuqoridagi qidiruvdan oliygohlarni toping.')}</p>
    <div class="cmp-presets">${PRESETS.map((p, i) => `<button type="button" data-preset="${i}">${p.map(u => escapeHtml(nm(u[0]))).join(' · ')}<small>${p.map(u => escapeHtml(placeName(u[1]))).join(' · ')}</small></button>`).join('')}</div></article>`;
}

// ---------- отрисовка ----------
function renderOut() {
  const list = unis();
  if (!list.length) { $('out').innerHTML = emptyState(); return; }
  const me = readMe();
  const judgeMap = new Map();
  if (me) list.forEach(u => judgeMap.set(uniKey(u), judge(u, me)));
  const ctx = { me, judge: judgeMap };
  const rows = rowsDef(ctx);
  const body = rows.map(r => {
    if (r.sec) return `<tr class="sec"><th colspan="${list.length + 1}">${tx(r.sec)}</th></tr>`;
    let best = null;
    if (r.val && list.length > 1) {
      const vals = list.map(r.val), nums = vals.filter(v => v != null);
      if (new Set(nums).size > 1) best = r.best === 'min' ? Math.min(...nums) : Math.max(...nums);
    }
    return `<tr><th scope="row">${tx(r.label)}</th>${list.map(u => {
      const isBest = best != null && r.val(u) === best;
      return `<td class="${isBest ? 'best' : ''}">${r.cell(u)}${isBest ? '<span class="star" title="' + escapeHtml(T3('лучшее значение', 'best value', 'eng yaxshi qiymat')) + '">★</span>' : ''}</td>`;
    }).join('')}</tr>`;
  }).join('');
  const head = `<thead><tr><th scope="col"></th>${list.map(u => `<th scope="col">${escapeHtml(nm(u[0]))}<small>${escapeHtml(placeName(u[1]))}</small></th>`).join('')}</tr></thead>`;
  $('out').innerHTML = summary(list, ctx)
    + `<article class="card" style="padding:0;overflow:hidden"><div class="cmp-scroll"><table class="cmp-table">${head}<tbody>${body}</tbody></table></div></article>`;
  paintHearts();
}

function renderPick() {
  const list = unis();
  $('chips').innerHTML = list.map(u => `<span class="cmp-chip">${escapeHtml(nm(u[0]))} · ${escapeHtml(placeName(u[1]))}
    <button type="button" data-rm="${escapeHtml(uniKey(u))}" aria-label="${escapeHtml(T3('Убрать', 'Remove', 'Olib tashlash'))}">×</button></span>`).join('')
    + (list.length ? `<button type="button" class="chip-btn" data-clear="1">${T3('Очистить', 'Clear', 'Tozalash')}</button>` : '');
  const favs = FAVS ? [...FAVS.values()].map(f => findUni(f.name, f.place)).filter(u => u && !sel.includes(uniKey(u))).slice(0, 8) : [];
  $('favs').innerHTML = favs.length ? `<small>${T3('Из избранного', 'From favorites', 'Sevimlilardan')}:</small>`
    + favs.map(u => `<button type="button" class="chip-btn" data-add="${escapeHtml(uniKey(u))}">♡ ${escapeHtml(nm(u[0]))}</button>`).join('') : '';
}

function renderStatic() {
  $('cmpTitle').textContent = T3('Сравнение вузов', 'Compare universities', 'Oliygohlarni taqqoslash');
  $('cmpLead').textContent = T3('Выбери до 3 вузов и увидь рядом: как поступить, сколько это стоит и какие есть гранты.', 'Pick up to 3 universities and see side by side: how to get in, what it costs and which grants exist.', '3 tagacha oliygohni tanlang va yonma-yon koʻring: qanday kirish, qancha turadi va qanday grantlar bor.');
  $('cmpNote').textContent = T3('Цифры ориентировочные (2026): требования и цены проверяй на сайте вуза.', 'Figures are approximate (2026): check requirements and prices on the university website.', 'Raqamlar taxminiy (2026): talab va narxlarni oliygoh saytida tekshiring.');
  $('q').placeholder = T3('Найти вуз: название или страна', 'Find a university: name or country', 'Oliygohni qidiring: nomi yoki davlat');
  $('fieldLbl').textContent = T3('Направление (необязательно)', 'Field (optional)', 'Yoʻnalish (ixtiyoriy)');
  $('field').innerHTML = fieldOptions(field, T3('Не выбрано', 'Not selected', 'Tanlanmagan'));
  $('copy').textContent = T3('Скопировать ссылку', 'Copy link', 'Havolani nusxalash');
  document.title = 'Noventis — ' + T3('сравнение вузов', 'compare universities', 'oliygohlarni taqqoslash');
}
const renderAll = () => { renderPick(); renderOut(); };

// ---------- действия ----------
function add(key) {
  if (!parseKey(key) || sel.includes(key)) return;
  if (sel.length >= MAX) { toast(T3('Можно сравнить не больше 3 вузов', 'You can compare up to 3 universities', 'Koʻpi bilan 3 ta oliygohni taqqoslash mumkin')); return; }
  sel.push(key); save(); renderAll();
}

// поиск
let sugList = [], sugIdx = -1;
function showSug() {
  const q = $('q').value.trim().toLowerCase();
  sugList = q ? UNIS.filter(u => !sel.includes(uniKey(u))
    && [u[0], nm(u[0]), placeName(u[1])].some(s => String(s).toLowerCase().includes(q))).slice(0, 8) : [];
  sugIdx = sugList.length ? 0 : -1;
  const box = $('sug');
  box.innerHTML = sugList.map((u, i) => `<li role="option" data-k="${escapeHtml(uniKey(u))}" class="${i === sugIdx ? 'on' : ''}">${escapeHtml(nm(u[0]))}<span>${escapeHtml(placeName(u[1]))}</span></li>`).join('')
    || (q ? `<li style="cursor:default">${T3('Ничего не найдено', 'Nothing found', 'Hech narsa topilmadi')}</li>` : '');
  box.hidden = !box.innerHTML;
  $('q').setAttribute('aria-expanded', String(!box.hidden));
}
function hideSug() { $('sug').hidden = true; $('q').setAttribute('aria-expanded', 'false'); }
function paintIdx() { [...$('sug').children].forEach((li, i) => li.classList.toggle('on', i === sugIdx)); }

$('q').addEventListener('input', showSug);
$('q').addEventListener('focus', showSug);
$('q').addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' && sugList.length) { e.preventDefault(); sugIdx = (sugIdx + 1) % sugList.length; paintIdx(); }
  else if (e.key === 'ArrowUp' && sugList.length) { e.preventDefault(); sugIdx = (sugIdx - 1 + sugList.length) % sugList.length; paintIdx(); }
  else if (e.key === 'Enter') { e.preventDefault(); const u = sugList[sugIdx]; if (u) { add(uniKey(u)); $('q').value = ''; showSug(); } }
  else if (e.key === 'Escape') hideSug();
});
$('sug').addEventListener('mousedown', e => {
  const li = e.target.closest('li[data-k]');
  if (!li) return;
  e.preventDefault();
  add(li.dataset.k); $('q').value = ''; hideSug();
});
document.addEventListener('click', e => { if (!e.target.closest('.cmp-find')) hideSug(); });

document.addEventListener('click', e => {
  const rm = e.target.closest('[data-rm]'), ad = e.target.closest('[data-add]'), pr = e.target.closest('[data-preset]');
  if (rm) { sel = sel.filter(k => k !== rm.dataset.rm); save(); renderAll(); }
  else if (ad) add(ad.dataset.add);
  else if (e.target.closest('[data-clear]')) { sel = []; save(); renderAll(); }
  else if (pr) { sel = PRESETS[Number(pr.dataset.preset)].map(uniKey); save(); renderAll(); }
});
$('field').addEventListener('change', () => { field = $('field').value; save(); renderOut(); });
$('copy').addEventListener('click', async () => {
  save();
  const url = location.origin + location.pathname + location.search;
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch {
    try { const ta = document.createElement('textarea'); ta.value = url; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch {}
  }
  toast(ok ? T3('Ссылка скопирована', 'Link copied', 'Havola nusxalandi') : url);
});

document.addEventListener('langchange', () => { renderStatic(); showSug(); hideSug(); renderAll(); });
document.addEventListener('favchange', () => { renderPick(); paintHearts(); });

document.addEventListener('DOMContentLoaded', async () => {
  renderStatic(); save(); renderAll();
  loadAuthBg(() => { renderPick(); renderOut(); });
  gsap.from('.page-head > *, .card', { y: 30, opacity: 0, stagger: .06, duration: 1, ease: 'expo.out' });
});
