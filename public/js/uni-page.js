// Страница вуза /u/<slug> «Как поступить в … из Узбекистана». Готовые HTML делает scripts/gen-unis.js (текст на русском — для поисковиков),
// в браузере этот же файл перерисовывает содержимое на выбранном языке. Без DOM в uniPageHtml — его вызывает и генератор (node vm).
// Нужны (подключать раньше): data.js (AREAS), unis-data.js (UNIS, findUni), start-data.js (START); в браузере ещё common.js (tx, LANG, escapeHtml).
(function (root) {
  'use strict';
  const T3 = (ru, en, uz) => tx({ ru, en, uz });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const name = n => (typeof nm === 'function' ? nm(n) : n);
  const country = cc => tx((START.NAMES && START.NAMES[cc]) || { ru: cc, en: cc, uz: cc });
  const money = v => '$' + Math.round(v).toLocaleString('en-US').replace(/,/g, ' ');

  // адрес страницы: латиница, цифры и дефисы; при совпадении названий добавляется код страны
  const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h' };
  const slugBase = n => n.toLowerCase().replace(/[а-яёўқғҳ]/g, c => CYR[c] ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'uni';
  function uniSlug(u) {
    const base = slugBase(u[0]);
    const dup = UNIS.some(x => x !== u && slugBase(x[0]) === base);
    return dup ? base + '-' + u[1].toLowerCase() : base;
  }
  const TIER = {
    1: () => T3('поступают единицы', 'very few get in', 'juda kam kishi kiradi'),
    2: () => T3('очень сильные абитуриенты', 'very strong applicants', 'juda kuchli abituriyentlar'),
    3: () => T3('хорошие абитуриенты', 'good applicants', 'yaxshi abituriyentlar'),
    4: () => T3('доступный', 'accessible', 'ochiq'),
  };

  function uniPageHtml(u) {
    const q = `name=${encodeURIComponent(u[0])}&cc=${u[1]}`;
    const tpl = START.requirementsTemplate([u]);
    const dl = tpl.deadlines[0];
    const flags = u[6].split(/[\s,]+/);
    const areas = u[8].split(' ').filter(a => typeof AREAS !== 'undefined' && AREAS[a]).map(a => tx(AREAS[a].t));
    const facts = [
      [T3('Страна', 'Country', 'Davlat'), country(u[1])],
      ['IELTS', u[2] ? T3(`ориентир ${u[2].toFixed(1)}`, `benchmark ${u[2].toFixed(1)}`, `mezon ${u[2].toFixed(1)}`)
        : flags.includes('ru') ? T3('не нужен — обучение на русском; нужны русский язык (ТРКИ) и экзамены вуза', 'not needed — taught in Russian; Russian (TORFL) and university exams are required', 'kerak emas — taʼlim rus tilida; rus tili (TRKI) va oliygoh imtihonlari kerak')
        : u[1] === 'UZ' ? T3('не нужен — для государственных вузов сдают тест uzbmb', 'not needed — state universities use the uzbmb test', 'kerak emas — davlat oliygohlari uchun uzbmb testi topshiriladi')
        : T3('не требуется (обучение не на английском)', 'not required (not taught in English)', 'talab qilinmaydi (taʼlim ingliz tilida emas)')],
      ['SAT', u[3] ? (flags.includes('sat') ? T3(`обязателен, ориентир ${u[3]}`, `required, benchmark ${u[3]}`, `majburiy, mezon ${u[3]}`) : T3(`по желанию, ориентир ${u[3]}`, `optional, benchmark ${u[3]}`, `ixtiyoriy, mezon ${u[3]}`)) : T3('не нужен', 'not needed', 'kerak emas')],
      [T3('Средний балл аттестата', 'School average', 'Attestat oʻrtacha bali'), T3(`ориентир ${u[4]} из 5`, `benchmark ${u[4]} out of 5`, `mezon ${u[4]} (5 dan)`)],
      [T3('Конкурс', 'Competition', 'Tanlov'), TIER[u[5]] ? TIER[u[5]]() : '—'],
      [T3('Обучение в год', 'Tuition per year', 'Yillik oʻqish'), uniFeeOnly(u) ? T3(`бесплатно, только семестровый взнос — около ${money(u[7] * 1000)} в год`, `free, only the semester contribution — about ${money(u[7] * 1000)} a year`, `bepul, faqat semestr badali — yiliga taxminan ${money(u[7] * 1000)}`)
        : u[7] ? money(u[7] * 1000) : u[1] === 'SA' ? T3('бесплатно по стипендии', 'free with a scholarship', 'grant boʻyicha bepul') : T3('бесплатно или почти бесплатно', 'free or nearly free', 'bepul yoki deyarli bepul')],
    ];
    const items = tpl.items.filter(i => i.id !== 'cost');
    return `<div class="page-head">
      <span class="kicker">${esc(country(u[1]))}</span>
      <h1>${esc(T3('Как поступить в ', 'How to get into ', '')) + esc(name(u[0])) + esc(T3('', '', ' — qanday kirish mumkin'))}</h1>
      <p>${esc(T3('Требования для абитуриентов из Узбекистана, стоимость и шаги к поступлению. Цифры — ориентир 2026 года; точные условия уточняйте на сайте вуза.', 'Requirements for applicants from Uzbekistan, costs and steps to admission. Figures are 2026 benchmarks; confirm exact terms on the university website.', 'Oʻzbekistonlik abituriyentlar uchun talablar, narx va qabulga qadamlar. Raqamlar — 2026-yil mezoni; aniq shartlarni oliygoh saytida aniqlang.'))}</p>
    </div>
    <div class="uni-acts-top">
      <a class="btn btn-gold" href="/path?${q}">${esc(T3('Конвейер поступления', 'Admission pipeline', 'Qabul konveyeri'))} →</a>
      <a class="btn btn-ghost" href="/chances?${q}">${esc(T3('Мой шанс', 'My chances', 'Imkoniyatim'))}</a>
      <a class="btn btn-ghost" href="/cost?${q}">${esc(T3('Стоимость', 'Cost', 'Narx'))}</a>
    </div>
    <article class="card"><h2 class="psy-h">${esc(T3('Главное', 'Key facts', 'Asosiysi'))}</h2>
      <dl class="uni-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${areas.length ? `<p class="note">${esc(T3('Сильные области', 'Strong areas', 'Kuchli sohalar'))}: ${esc(areas.join(', '))}</p>` : ''}
      ${flags.includes('f') ? `<p class="note">${esc(T3('После 11 классов обычно нужен Foundation или 1-й курс местного вуза.', 'After grade 11 a Foundation year or a first year at a local university is usually needed.', '11-sinfdan keyin odatda Foundation yoki mahalliy oliygohda 1-kurs kerak.'))}</p>` : ''}
      ${flags.includes('s') ? `<p class="note">${esc(T3('Для аттестата Узбекистана обычно нужен Studienkolleg.', 'An Uzbek school certificate usually requires a Studienkolleg.', 'Oʻzbekiston attestati uchun odatda Studienkolleg kerak.'))}</p>` : ''}
    </article>
    <article class="card"><h2 class="psy-h">${esc(T3('Что нужно для поступления', 'What you need to apply', 'Qabul uchun nima kerak'))}</h2>
      <ul class="psy-list">${items.map(i => `<li><b>${esc(tx(i.title))}</b>${tx(i.text) ? `<br><small>${esc(tx(i.text))}</small>` : ''}</li>`).join('')}</ul>
    </article>
    ${dl ? `<article class="card"><h2 class="psy-h">${esc(T3('Сроки подачи', 'Application deadlines', 'Topshirish muddatlari'))}</h2><p>${esc(tx(dl.text))}</p>
      ${dl.src ? `<p class="note">${esc(T3('Источник', 'Source', 'Manba'))}: <a href="${esc(dl.src)}" target="_blank" rel="noopener noreferrer">${esc(dl.src.replace(/^https?:\/\//, ''))}</a>${dl.check ? ' · ' + esc(T3('уточнить', 'to confirm', 'aniqlang')) : ''}</p>` : ''}</article>` : ''}
    <article class="card"><h2 class="psy-h">${esc(T3('С чего начать', 'Where to start', 'Nimadan boshlash'))}</h2>
      <p>${esc(T3('Разбейте путь на маленькие задачи в конвейере: за каждую — баллы, а финиш показывает, как растёт шанс. Курсы IELTS, SAT и языков — в учебных центрах Ташкента.', 'Split the path into small tasks in the pipeline: each earns points, and the finish shows how your chance grows. IELTS, SAT and language courses are at Tashkent learning centres.', 'Yoʻlni konveyerda kichik vazifalarga boʻling: har biri uchun ball, marra esa imkoniyat qanday oʻsishini koʻrsatadi. IELTS, SAT va til kurslari — Toshkent oʻquv markazlarida.'))}</p>
      <div class="result-actions" style="justify-content:flex-start"><a class="btn btn-gold" href="/path?${q}">${esc(T3('Открыть конвейер', 'Open the pipeline', 'Konveyerni ochish'))} →</a><a class="btn btn-ghost" href="/centers">${esc(T3('Учебные центры', 'Learning centres', 'Oʻquv markazlari'))}</a></div>
    </article>`;
  }

  root.uniSlug = uniSlug;
  root.uniPageHtml = uniPageHtml;

  // в браузере: перерисовать на выбранном языке (готовый HTML — на русском)
  if (typeof document !== 'undefined' && document.addEventListener) {
    const draw = () => {
      const app = document.getElementById('uni-app');
      if (!app) return;
      const u = findUni(app.dataset.name, app.dataset.cc);
      if (u) app.innerHTML = uniPageHtml(u);
    };
    document.addEventListener('langchange', draw);
    // только на странице вуза: на /start и /path вход загружает сама страница (без второго запроса /api/me)
    document.addEventListener('DOMContentLoaded', () => { if (!document.getElementById('uni-app')) return; if (typeof LANG !== 'undefined' && LANG !== 'ru') draw(); if (typeof loadAuthBg === 'function') loadAuthBg(); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
