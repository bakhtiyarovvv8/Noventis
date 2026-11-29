// Экран теста для родителя «Что вы видите в ребёнке» (данные и подсчёт — parent-psy.js, window.PSY).
// Используется на /parent без ?pair= (parent.js вызывает psyStart()). Ответы — только в памяти страницы, на сервер не уходят.
// Нужны (подключать раньше): common.js (tx, t, escapeHtml, toast, placeName), parent-psy.js; parent.js задаёт app, T3 и переменную view.
let psyAns = {};      // id вопроса → ответ ('0'..'3' | 'na' | значение | массив)
let psyI = 0;         // индекс текущего вопроса
let psyRes = null;
let psyTimer = null;
const PQ = () => PSY.QUESTIONS[psyI];

function psyStart() { psyAns = {}; psyI = 0; psyRes = null; psyShow(1); }

function psyOptions(q) { return q.type === 'freq' ? PSY.FREQ : q.options; }
function psyAnswered(q) { const a = psyAns[q.id]; return q.type === 'multi' ? Array.isArray(a) && a.length > 0 : a !== undefined; }

function psyShow(dir) {
  view = 'psy';
  const q = PQ(), total = PSY.QUESTIONS.length, n = psyI + 1;
  const cur = q.type === 'multi' ? (psyAns[q.id] || []) : [psyAns[q.id]];
  const hint = q.hint ? tx(q.hint) : q.type === 'freq' ? T3('Как часто вы это видите?', 'How often do you see this?', 'Buni qanchalik tez-tez koʻrasiz?') : '';
  app.innerHTML = `
    <div class="progress-row"><span class="sect">${tx(PSY.BLOCK[q.block])}</span><span>${t('q_of')} ${n} / ${total}</span></div>
    <div class="progress"><span style="width:${((n - 1) / total) * 100}%"></span></div>
    <div class="q-card">
      <h2>${escapeHtml(tx(q.q))}</h2>
      <p class="hint">${escapeHtml(hint)}</p>
      <div class="options">${psyOptions(q).map(o => `<button class="opt ${q.type === 'multi' ? 'multi' : ''} ${cur.includes(o.v) ? 'on' : ''}" data-v="${escapeHtml(o.v)}">${escapeHtml(tx(o.t))}</button>`).join('')}</div>
    </div>
    <div class="q-nav">
      <button class="btn btn-ghost" id="back">← ${t('back')}</button>
      <button class="btn btn-gold" id="next" ${psyAnswered(q) ? '' : 'disabled'}>${n === total ? t('finish') : t('next')} <span class="arrow">→</span></button>
    </div>`;
  requestAnimationFrame(() => { const bar = app.querySelector('.progress span'); if (bar) bar.style.width = `${(n / total) * 100}%`; });
  app.querySelectorAll('.opt').forEach(b => { b.onclick = () => psyPick(b.dataset.v); });
  document.getElementById('back').onclick = psyBack;
  document.getElementById('next').onclick = psyNext;
  gsap.fromTo('.q-card h2, .q-card .hint', { y: dir < 0 ? -20 : 30, opacity: 0 }, { y: 0, opacity: 1, duration: .7, stagger: .06, ease: 'expo.out' });
  gsap.fromTo('.opt', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: .6, stagger: .025, ease: 'expo.out', delay: .08 });
}

function psyPick(v) {
  const q = PQ();
  if (q.type === 'multi') {
    const arr = [...(psyAns[q.id] || [])], i = arr.indexOf(v);
    if (i < 0 && q.max && arr.length >= q.max) return toast(T3(`Можно выбрать не больше ${q.max}. Снимите один из выбранных`, `You can pick up to ${q.max}. Unselect one first`, `${q.max} tadan koʻp tanlab boʻlmaydi. Avval bittasini olib tashlang`));
    i >= 0 ? arr.splice(i, 1) : arr.push(v);
    psyAns[q.id] = arr;
  } else {
    psyAns[q.id] = v;
    clearTimeout(psyTimer);
    psyTimer = setTimeout(() => { if (view === 'psy' && PQ() === q) psyNext(); }, 320);
  }
  const cur = q.type === 'multi' ? psyAns[q.id] : [psyAns[q.id]];
  app.querySelectorAll('.opt').forEach(b => b.classList.toggle('on', cur.includes(b.dataset.v)));
  document.getElementById('next').disabled = !psyAnswered(q);
}

function psyNext() {
  clearTimeout(psyTimer);
  if (view !== 'psy' || !psyAnswered(PQ())) return;
  if (psyI < PSY.QUESTIONS.length - 1) { psyI++; psyShow(1); return; }
  psyFinish();
}
function psyBack() {
  clearTimeout(psyTimer);
  if (psyI === 0) return renderIntro();
  psyI--; psyShow(-1);
}
document.addEventListener('keydown', e => {
  if (view !== 'psy') return;
  if (e.key === 'Enter') psyNext();
  if (e.key === 'ArrowLeft') psyBack();
});

async function psyFinish() {
  view = 'psyres';
  app.innerHTML = `<div class="loader"><div class="orbit"></div><p>${t('analyzing')}</p></div>`;
  psyRes = PSY.result(psyAns);
  await new Promise(r => setTimeout(r, 900));
  if (view === 'psyres') renderPsyResult();
}

// ---------- результат ----------
const psyUsd = v => '$' + Math.round(v).toLocaleString(locale());

function psyInterestsHtml(r) {
  const bars = PSY.ORDER.map(k => { const x = r.types.find(y => y.k === k); return { k, pct: x ? x.pct : null }; });
  const topTxt = r.top.map(x => `<div class="psy-type"><b>${escapeHtml(tx(PSY.TYPES[x.k].n))}</b><span>${escapeHtml(tx(PSY.TYPES[x.k].d))}</span></div>`).join('');
  const fields = r.fields.slice(0, 8);
  return `<article class="card">
    <h3 class="psy-h">${T3('1. Интересы ребёнка', '1. Your child’s interests', '1. Farzandingiz qiziqishlari')}</h3>
    <div class="psy-bars">${bars.map(b => `<div class="psy-bar"><span>${escapeHtml(tx(PSY.TYPES[b.k].n))}</span><div class="bar"><i data-w="${b.pct || 0}"></i></div><b>${b.pct === null ? '—' : b.pct + '%'}</b></div>`).join('')}</div>
    ${r.flat
      ? `<p class="note">${T3('Ярко выраженных интересов пока не видно. Это нормально: интересы продолжают складываться в старших классах и в первые годы учёбы. Лучше всего — чтобы ребёнок сам прошёл тест.', 'No strong interests stand out yet. That is normal: interests keep taking shape through the last school years and the first years of university. Best of all, let your child take the test themselves.', 'Hozircha yaqqol qiziqishlar koʻrinmayapti. Bu odatiy: qiziqishlar yuqori sinflarda va oʻqishning dastlabki yillarida shakllanishda davom etadi. Eng yaxshisi — farzandingiz testdan oʻzi oʻtsin.')}</p>`
      : `<p class="note" style="margin:16px 0 0">${T3('Больше всего похоже на:', 'Most like:', 'Eng koʻp oʻxshaydi:')}</p><div class="psy-types" style="margin-top:8px">${topTxt}</div>`}
    ${!r.flat && fields.length ? `<p class="note" style="margin-bottom:8px">${T3('Направления, которые стоит посмотреть вместе:', 'Fields worth exploring together:', 'Birga koʻrib chiqishga arziydigan yoʻnalishlar:')}</p>
      <div class="chips-pick">${fields.map(id => `<a class="chip-btn" href="/start?field=${id}">${escapeHtml(tx(FIELDS[id].name))}</a>`).join('')}</div>` : ''}
    ${r.sure === 'no' && !r.flat ? `<p class="note">${T3('Вы отметили, что не уверены в интересах ребёнка, — этот раздел особенно стоит сверить с тестом, который пройдёт сам ребёнок.', 'You said you’re not sure about your child’s interests — this section is especially worth checking against the test your child takes.', 'Farzandingiz qiziqishlariga ishonchingiz komil emasligini belgiladingiz — bu boʻlimni farzandingiz oʻzi topshiradigan test bilan solishtirish ayniqsa foydali.')}</p>` : ''}
    ${r.unknown >= 4 ? `<p class="note">${T3(`На ${r.unknown} вопросов об интересах вы ответили «Не знаю» — это честный ответ. Узнать больше поможет простой вопрос ребёнку: чем тебе сейчас интереснее всего заниматься?`, `You answered “I don’t know” to ${r.unknown} questions about interests — that’s an honest answer. A simple question to your child can tell you more: what do you enjoy doing most right now?`, `Qiziqishlar haqidagi ${r.unknown} ta savolga «Bilmayman» deb javob berdingiz — bu samimiy javob. Farzandingizga oddiy savol koʻproq narsani bildiradi: hozir senga nima bilan shugʻullanish eng qiziq?`)}</p>` : ''}
  </article>`;
}

function psyReadyHtml(r) {
  const lvlName = { high: T3('сильная сторона', 'strength', 'kuchli tomon'), mid: T3('развивается', 'developing', 'rivojlanmoqda'), low: T3('зона роста', 'room to grow', 'oʻsish zonasi') };
  return `<article class="card">
    <h3 class="psy-h">${T3('2. Готовность учиться вдали от дома', '2. Readiness to study away from home', '2. Uydan uzoqda oʻqishga tayyorlik')}</h3>
    ${r.scales.map(s => `<div class="psy-scale psy-${s.lvl || 'na'}"><div class="psy-scale-top"><b>${escapeHtml(tx(PSY.SCALES[s.s].n))}</b><em>${s.lvl ? lvlName[s.lvl] : T3('нет данных', 'no data', 'maʼlumot yoʻq')}</em></div>
      ${s.lvl ? `<p>${escapeHtml(tx(PSY.SCALES[s.s].tip[s.lvl]))}</p>` : ''}</div>`).join('')}
    ${r.english && PSY.ENGLISH[r.english] ? `<div class="psy-scale"><div class="psy-scale-top"><b>${T3('Английский', 'English', 'Ingliz tili')}</b></div><p>${escapeHtml(tx(PSY.ENGLISH[r.english]))}</p>
      ${['none', 'basic'].includes(r.english) ? `<a class="kb-link" href="/centers?k=english">${T3('Курсы английского в Ташкенте', 'English courses in Tashkent', 'Toshkentdagi ingliz tili kurslari')} →</a>` : r.english === 'mid' ? `<a class="kb-link" href="/centers?k=ielts">${T3('Подготовка к IELTS', 'IELTS preparation', 'IELTS tayyorlovi')} →</a>` : ''}</div>` : ''}
  </article>`;
}

function psyMoneyHtml(r) {
  let body;
  if (r.budget === 'grant') {
    body = r.grants.length
      ? `<p>${T3('В выбранных странах есть гранты, на которые могут подать граждане Узбекистана:', 'In the countries you chose there are grants open to citizens of Uzbekistan:', 'Siz tanlagan davlatlarda Oʻzbekiston fuqarolari topshira oladigan grantlar bor:')}</p>
        <ul class="psy-list">${r.grants.map(g => `<li><b>${escapeHtml(placeName(g.cc))}</b>: ${g.grants.map(id => { const G = GRANT_INFO[id], cov = { full: 'co_full', tuition: 'co_tuit', partial: 'co_part' }[G.covers]; return escapeHtml(tx(G.n)) + ` <small>(${[cov ? t(cov) : '', G.lvl ? tx(G.lvl) : ''].filter(Boolean).map(escapeHtml).join(', ')})</small>`; }).join('; ')}</li>`).join('')}</ul>
        <p class="note">${T3('Гранты конкурсные: нужны сильные оценки и язык обучения (чаще английский). Условия и сроки — уточнить на официальных сайтах программ.', 'Grants are competitive: strong grades and the language of study (usually English) are needed. Check terms and deadlines on the official programme websites.', 'Grantlar tanlov asosida: kuchli baholar va oʻqish tili (koʻpincha ingliz tili) kerak. Shartlar va muddatlarni dasturlarning rasmiy saytlarida aniqlang.')}${r.grades === 'mixed' ? ' ' + T3('Сейчас в оценках есть тройки — для грантов оценки важны, поэтому стоит начать с предметов, нужных для выбранного направления.', 'There are some 3s now — grades matter for grants, so it’s worth starting with the subjects your chosen field needs.', 'Hozir baholarda uchlar bor — grantlar uchun baholar muhim, shuning uchun tanlangan yoʻnalishga kerakli fanlardan boshlash foydali.') : ''}</p>`
      : `<p>${T3('В выбранных странах грантов в нашей базе нет. Попробуйте добавить регионы или посмотрите государственный грант Узбекистана.', 'There are no grants in our database for the countries you chose. Try adding regions or look at the Uzbekistan state grant.', 'Siz tanlagan davlatlar uchun bazamizda grant yoʻq. Mintaqalarni qoʻshib koʻring yoki Oʻzbekiston davlat grantini koʻring.')}</p>`;
  } else if (r.fit.length) {
    body = `<p>${T3('Страны, где учёба в государственном вузе и скромная жизнь укладываются в ваш бюджет:', 'Countries where a public university and a modest life fit your budget:', 'Davlat oliygohida oʻqish va kamtarona hayot byudjetingizga sigʻadigan davlatlar:')}</p>
      <div class="chips-pick">${r.fit.slice(0, 12).map(x => x.cc === 'UZ'
        ? `<span class="chip-btn">${escapeHtml(placeName(x.cc))} · ${T3('от', 'from', 'dan')} ${psyUsd(x.from)} · ${T3('только обучение', 'tuition only', 'faqat oʻqish')}</span>`
        : `<a class="chip-btn" href="/cost?cc=${x.cc}&style=0">${escapeHtml(placeName(x.cc))} · ${T3('от', 'from', 'dan')} ${psyUsd(x.from)}</a>`).join('')}</div>
      <p class="note">${T3('Оценка по нижней границе: государственный вуз, эконом-жильё, виза и перелёт, без грантов; для Узбекистана — только обучение (ребёнок живёт дома). Частные вузы и большие города дороже.', 'Lower-bound estimate: a public university, budget living, visa and flights, before grants; for Uzbekistan — tuition only (your child lives at home). Private universities and big cities cost more.', 'Quyi chegara boʻyicha baho: davlat oliygohi, arzon turar joy, viza va parvoz, grantlarsiz; Oʻzbekiston uchun — faqat oʻqish (farzand uyda yashaydi). Xususiy oliygohlar va katta shaharlar qimmatroq.')}</p>`;
  } else {
    body = `<p>${T3('В выбранных странах даже скромный вариант дороже вашего бюджета. Посмотрите гранты или международные вузы Ташкента.', 'In the countries you chose even a modest option exceeds your budget. Look at grants or international universities in Tashkent.', 'Siz tanlagan davlatlarda hatto kamtarona variant ham byudjetingizdan qimmat. Grantlar yoki Toshkentdagi xalqaro oliygohlarni koʻring.')}</p>`;
  }
  const pr = r.prio || [];
  const prioNote = [
    pr.includes('quality') || pr.includes('prestige') ? T3('Вы выбрали качество или престиж — сравните вузы по рейтингу и требованиям в разделе «Вузы мира».', 'You chose quality or prestige — compare universities by ranking and requirements in “World universities”.', 'Siz sifat yoki obroʻni tanladingiz — oliygohlarni reyting va talablar boʻyicha «Dunyo oliygohlari» boʻlimida solishtiring.') : '',
    pr.includes('job') ? T3('Для вас важна работа после учёбы — спросите у вузов про стажировки и разрешение работать после выпуска в этой стране.', 'A job after graduating matters to you — ask universities about internships and post-study work rights in that country.', 'Siz uchun oʻqishdan keyingi ish muhim — oliygohlardan amaliyot va shu davlatda bitirgandan keyin ishlash huquqi haqida soʻrang.') : '',
  ].filter(Boolean).map(x => `<p class="note">${x}</p>`).join('');
  return `<article class="card"><h3 class="psy-h">${T3('3. Бюджет и страны', '3. Budget and countries', '3. Byudjet va davlatlar')}</h3>${body}${prioNote}
    <a class="kb-link" href="/cost">${T3('Калькулятор стоимости и грантов', 'Cost and grants calculator', 'Narx va grantlar kalkulyatori')} →</a></article>`;
}

function psyTalkHtml(r) {
  const items = r.worries.map(w => `<li>${escapeHtml(tx(PSY.WORRY[w]))}</li>`);
  if (r.decide && PSY.DECIDE[r.decide]) items.push(`<li>${escapeHtml(tx(PSY.DECIDE[r.decide]))}</li>`);
  if (!items.length) return '';
  return `<article class="card"><h3 class="psy-h">${T3('4. Что вас беспокоит — и что с этим делать', '4. What worries you — and what to do about it', '4. Sizni nima tashvishlantiradi — va bu bilan nima qilish kerak')}</h3><ul class="psy-list">${items.join('')}</ul></article>`;
}

function renderPsyResult() {
  view = 'psyres';
  const r = psyRes;
  const testUrl = location.origin + '/test';
  const shareText = T3('Пройди тест на Noventis — потом сравним наши ответы.', 'Take the Noventis test — then we’ll compare our answers.', 'Noventis testidan oʻt — keyin javoblarimizni solishtiramiz.');
  const startHref = r.fields.length && !r.flat ? `/start?field=${r.fields[0]}${r.fields.length > 1 ? '&alt=' + r.fields.slice(1, 3).join(',') : ''}` : '/start';
  app.innerHTML = `<div class="result-head"><span class="kicker">${T3('Для родителей', 'For parents', 'Ota-onalar uchun')}</span>
      <h1>${T3('Что вы видите в ребёнке', 'What you see in your child', 'Farzandingizda nimani koʻrasiz')}</h1>
      <p class="note">${T3('Это ориентир для разговора с ребёнком, а не диагноз: так видите ребёнка вы. Ответы не сохраняются и никуда не отправляются.', 'This is a guide for talking with your child, not a diagnosis: it is how you see your child. Answers are not saved or sent anywhere.', 'Bu farzandingiz bilan suhbat uchun yoʻl-yoʻriq, tashxis emas: farzandingizni siz shunday koʻrasiz. Javoblar saqlanmaydi va hech qayerga yuborilmaydi.')}</p></div>
    ${psyInterestsHtml(r)}${psyReadyHtml(r)}${psyMoneyHtml(r)}${psyTalkHtml(r)}
    <article class="card pc-invite"><h4 class="rank" style="margin:0 0 10px">${T3('5. Сравните с ребёнком', '5. Compare with your child', '5. Farzandingiz bilan solishtiring')}</h4>
      <p>${T3('Отправьте ребёнку ссылку на тест. В конце теста ребёнок получит ссылку для вас — откройте её, ответьте на вопросы, и сайт покажет, где ваши взгляды совпали, а где нет.', 'Send your child the test link. At the end your child gets a link for you — open it, answer the questions, and the site shows where your views match and where they differ.', 'Farzandingizga test havolasini yuboring. Test oxirida farzandingiz siz uchun havola oladi — uni oching, savollarga javob bering, sayt fikrlaringiz qayerda mos kelib, qayerda farq qilishini koʻrsatadi.')}</p>
      <div class="pc-link"><input class="input" readonly value="${escapeHtml(testUrl)}" data-pair-link aria-label="${escapeHtml(T3('Ссылка на тест', 'Test link', 'Test havolasi'))}">
        <div class="pc-link-btns">${navigator.share ? `<button type="button" class="btn btn-gold" data-pair-share>${T3('Поделиться', 'Share', 'Ulashish')} ↗</button>` : ''}
        <button type="button" class="btn ${navigator.share ? 'btn-ghost' : 'btn-gold'}" data-pair-copy>${T3('Скопировать ссылку', 'Copy link', 'Havolani nusxalash')}</button></div></div></article>
    <div class="result-actions"><a class="btn btn-gold" href="${startHref}">${T3('Посмотреть вузы', 'See universities', 'Oliygohlarni koʻrish')} <span class="arrow">→</span></a>
      <button type="button" class="btn btn-ghost" id="psy-again">${t('retake')}</button></div>`;
  const box = app.querySelector('.pc-invite');
  box.querySelector('[data-pair-copy]').onclick = () => PairKit.copyLink(testUrl);
  const sh = box.querySelector('[data-pair-share]'); if (sh) sh.onclick = () => PairKit.shareLink(testUrl, shareText);
  box.querySelector('[data-pair-link]').onfocus = e => e.target.select();
  document.getElementById('psy-again').onclick = psyStart;
  gsap.from('.result-head > *, .card', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out' });
  app.querySelectorAll('.psy-bar .bar i').forEach(b => { requestAnimationFrame(() => setTimeout(() => { b.style.width = b.dataset.w + '%'; }, 200)); });
  scrollTo(0, 0);
}
