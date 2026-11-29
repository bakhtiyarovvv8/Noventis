// «Учебные центры» (/centers): все центры Ташкента из каталога START.CENTERS с их курсами START.COURSES.
// Правки центров из кабинета /center накладываются поверх (courses-ui.js: withOverrides / loadOverrides), скрытые курсы не показываем.
// Фильтр по типу курса — ?k=<ключ курса> (ielts, sat, german, …). Клики по контактам идут в статистику (/api/track); показы здесь не считаем.
// Кнопка «Записаться» — только у центров-партнёров (leadOn в courses-ui.js): заявка уходит в POST /api/leads и видна центру в кабинете.
const X = (ru, en, uz) => tx({ ru, en, uz });
const app = document.getElementById('app');
// подписи типов курсов (ключ курса из start-data.js COURSES[].key)
const KEY_NAME = {
  ielts: () => 'IELTS', sat: () => 'SAT', english: () => X('Общий английский', 'General English', 'Umumiy ingliz tili'),
  german: () => X('Немецкий', 'German', 'Nemis tili'), topik: () => X('Корейский', 'Korean', 'Koreys tili'),
  hsk: () => X('Китайский (HSK)', 'Chinese (HSK)', 'Xitoy tili (HSK)'), foundation: () => 'Foundation',
  docs: () => X('Консалтинг: поступление и виза', 'Consulting: admission and visa', 'Konsalting: qabul va viza'),
};
const KEY_ORDER = ['ielts', 'sat', 'english', 'german', 'topik', 'hsk', 'foundation', 'docs'];
let KEY = (() => { const k = new URLSearchParams(location.search).get('k'); return k && Object.hasOwn(KEY_NAME, k) ? k : ''; })();

// центры с курсами после правок; центр без видимых курсов не показываем
function centers() {
  return START.CENTERS.map(ce => {
    const head = withOverrides({ id: '', centerId: ce.id, center: ce });
    const courses = START.COURSES.filter(c => c.centerId === ce.id).map(c => withOverrides({ ...c, center: ce })).filter(c => !c.hidden);
    return { center: head.center, courses };
  }).filter(x => x.courses.length);
}

function courseRow(c) {
  const tags = [tx(c.duration), tx(c.formatLabel)].filter(Boolean).map(s => `<em>${escapeHtml(s)}</em>`).join('');
  return `<div class="cn-course" data-cid="${escapeHtml(c.id)}" data-center="${escapeHtml(c.centerId)}">
    <div class="cn-course-top"><b>${escapeHtml(tx(c.title))}</b><span class="cn-key">${KEY_NAME[c.key] ? escapeHtml(KEY_NAME[c.key]()) : ''}</span></div>
    ${tags ? `<div class="uni-tags">${tags}</div>` : ''}
    <div class="st-course-bot">${priceHtml(c)}${leadOn(c) ? `<button type="button" class="btn btn-gold" data-course="${escapeHtml(c.id)}">${X('Записаться', 'Sign up', 'Yozilish')}</button>` : ''}</div>
    ${c.priceNote && tx(c.priceNote) ? `<small class="st-note">${escapeHtml(tx(c.priceNote))}</small>` : ''}
  </div>`;
}

function centerHtml(x) {
  const ce = x.center;
  const cs = KEY ? x.courses.filter(c => c.key === KEY) : x.courses;
  return `<article class="cn-card">
    <div class="cn-head"><h3>${escapeHtml(tx(ce.name))}</h3><span>${escapeHtml(tx(ce.city))} · ${X('курсов и услуг', 'courses and services', 'kurs va xizmat')}: ${cs.length}</span></div>
    ${contactsHtml({ id: '', centerId: ce.id, center: ce })}
    ${ce.srcType === 'directory' ? `<small class="st-note st-dir">${X('Данные из справочника — перед записью уточните у центра.', 'Data from a directory — confirm with the centre before signing up.', 'Maʼlumot maʼlumotnomadan olingan — yozilishdan oldin markazdan aniqlang.')}</small>` : ''}
    <div class="cn-courses">${cs.map(courseRow).join('')}</div>
  </article>`;
}

function render() {
  const all = centers();
  const keys = KEY_ORDER.filter(k => all.some(x => x.courses.some(c => c.key === k)));
  const list = KEY ? all.filter(x => x.courses.some(c => c.key === KEY)) : all;
  const nCourses = list.reduce((a, x) => a + (KEY ? x.courses.filter(c => c.key === KEY).length : x.courses.length), 0);
  app.innerHTML = `<div class="page-head">
      <span class="kicker">Noventis</span>
      <h1>${X('Учебные центры', 'Learning centres', 'Oʻquv markazlari')}</h1>
      <p>${X('Центры Ташкента, где готовят к IELTS, SAT, языкам и помогают с поступлением. Контакты — из открытых источников (сайты центров, справочники); цена указана, где центр её публикует.', 'Tashkent centres that prepare you for IELTS, SAT and languages and help with admission. Contacts come from open sources (centre websites, directories); prices are shown where the centre publishes them.', 'Toshkentdagi IELTS, SAT va tillarga tayyorlaydigan hamda qabulga yordam beradigan markazlar. Aloqa maʼlumotlari ochiq manbalardan (markaz saytlari, maʼlumotnomalar); narx markaz uni eʼlon qilgan joyda koʻrsatilgan.')}</p>
    </div>
    <div class="chips-pick cn-filter">
      <button type="button" class="chip-btn ${KEY ? '' : 'on'}" data-k="">${X('Все', 'All', 'Hammasi')}</button>
      ${keys.map(k => `<button type="button" class="chip-btn ${KEY === k ? 'on' : ''}" data-k="${k}">${escapeHtml(KEY_NAME[k]())}</button>`).join('')}
    </div>
    <p class="note">${X(`Центров: ${list.length} · курсов и услуг: ${nCourses}. Позвони или напиши центру и уточни актуальную цену и расписание; у центров-партнёров можно записаться прямо здесь.`, `Centres: ${list.length} · courses and services: ${nCourses}. Call or message the centre to confirm the current price and schedule; with partner centres you can sign up right here.`, `Markazlar: ${list.length} · kurs va xizmatlar: ${nCourses}. Joriy narx va jadvalni aniqlash uchun markazga qoʻngʻiroq qiling yoki yozing; hamkor markazlarga shu yerning oʻzida yozilish mumkin.`)}</p>
    <article class="card cn-code"><div><small>${X('Ваш код Noventis', 'Your Noventis code', 'Sizning Noventis kodingiz')}</small><b>${escapeHtml(noventisCode())}</b></div>
      <p>${X('Нажмите контакт центра здесь и назовите этот код, когда звоните или пишете: центр-партнёр сможет проверить в своём кабинете, что вы пришли от Noventis.', 'Tap a centre’s contact here and mention this code when you call or message: a partner centre can check in its dashboard that you came from Noventis.', 'Shu yerda markaz kontaktini bosing va qoʻngʻiroq qilganda yoki yozganda shu kodni ayting: hamkor markaz sizni Noventis orqali kelganingizni kabinetida tekshira oladi.')}</p></article>
    <div class="cn-grid">${list.map(centerHtml).join('')}</div>
    <p class="note">${X('Какой курс нужен именно тебе — смотри требования вузов на странице', 'To see which course you need, check university requirements on the page', 'Sizga qaysi kurs kerakligini bilish uchun oliygoh talablarini sahifada koʻring:')} <a href="/start">«${escapeHtml(t('nav_start'))}»</a>.</p>`;
  document.title = 'Noventis — ' + X('учебные центры', 'learning centres', 'oʻquv markazlari');
  // показы курсов здесь не считаем: общий список раздул бы статистику центров и лимит /api/track; клики по контактам считаем
}

app.addEventListener('click', e => {
  const k = e.target.closest('[data-k]');
  if (k) {
    KEY = k.dataset.k;
    const u = new URL(location.href);
    KEY ? u.searchParams.set('k', KEY) : u.searchParams.delete('k');
    history.replaceState(null, '', u);
    render();
    return;
  }
  // запись через сайт — только у центров-партнёров (leadOn)
  const b = e.target.closest('[data-course]');
  if (b) {
    const c = centers().flatMap(x => x.courses).find(x => x.id === b.dataset.course);
    if (c && leadOn(c)) openLeadForm(c, { payload: v => ({ ...v, course_id: c.id, center_id: c.centerId, course_title: c.title.ru, center_name: c.center.name.ru,
      field: '', test_summary: {}, countries: [], unis: [], lang: LANG }) });
    return;
  }
  // клик по контакту центра — в статистику (переход по ссылке не отменяем)
  const tr = e.target.closest('[data-track]');
  if (tr) sendTrack({ type: 'contact', centerId: tr.dataset.center, courseId: tr.dataset.courseId || null, channel: tr.dataset.track });
});

document.addEventListener('langchange', render);
document.addEventListener('DOMContentLoaded', () => {
  render();
  loadOverrides().then(() => { if (OVR && (Object.keys(OVR.centers).length || Object.keys(OVR.courses).length || OVR.leadForm.length) && !document.querySelector('.modal-back')) render(); });
  loadAuthBg();
  gsap.from('.page-head > *, .cn-card', { y: 30, opacity: 0, stagger: .04, duration: 1, ease: 'expo.out' });
});
