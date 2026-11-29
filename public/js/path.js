// Конвейер поступления (/path): канбан-доска для одного вуза «Задачи → В работе → Проверить → Готово».
// Каждая задача — маленький простой шаг (не меньше 15 на вуз) и стоит 1–3 балла; баллы засчитываются, когда задача в «Готово».
// Полоса сверху растёт от баллов и ведёт к финишу — максимальному шансу с этим вузом: judge() из judge.js, если закрыть все пробелы
// (английский, SAT, средний балл, русский — до ориентиров вуза). Задачи с полем closes по мере «Готово» пересчитывают шанс.
// Задачи строятся из общего шаблона требований START.requirementsTemplate (start-data.js) + общие шаги (сайт вуза, сроки, бюджет, запасные вузы, подача).
// Состояние хранится только в этом браузере: localStorage 'kj_path' = { cur: 'CC|Название', boards: { 'CC|Название': { field, at, cols: { id: 'todo'|'doing'|'check'|'done' } } } }.
// Адрес: /path?name=<вуз>&cc=<страна>&field=<направление> — с карточки вуза в /start; без параметров — последний вуз или выбор.
const X = (ru, en, uz) => tx({ ru, en, uz });
const T3 = (ru, en, uz) => ({ ru, en, uz });
const PATH_STORE = 'kj_path';
const MIN_TASKS = 15;
// страны, где src в START_RULES — действительно общий портал подачи (UCAS, CAO, universityadmissions.se); у остальных это источник правил страны
const PORTAL_CC = ['GB', 'IE', 'SE'];
// экзамены, у которых src — сайт самого экзамена
const EXAM_SITE = ['exam_uzbmb', 'exam_ucat'];
const COLS = ['todo', 'doing', 'check', 'done'];
const COL_NAME = {
  todo: () => X('Задачи', 'Tasks', 'Vazifalar'),
  doing: () => X('В работе', 'In progress', 'Jarayonda'),
  check: () => X('Проверить', 'To check', 'Tekshirish'),
  done: () => X('Готово', 'Done', 'Tayyor'),
};
const GROUP_NAME = {
  start: () => X('Старт', 'Start', 'Start'), language: () => X('Язык', 'Language', 'Til'), exam: () => X('Экзамен', 'Exam', 'Imtihon'),
  prep: () => X('Подготовка', 'Preparation', 'Tayyorgarlik'), grades: () => X('Оценки', 'Grades', 'Baholar'), docs: () => X('Документы', 'Documents', 'Hujjatlar'),
  cost: () => X('Деньги', 'Money', 'Pul'), apply: () => X('Подача', 'Application', 'Topshirish'),
};
// уровни полосы по доле баллов
const LEVELS = [
  [0, () => X('Старт', 'Start', 'Start')], [25, () => X('Разгон', 'Warming up', 'Tezlanish')], [50, () => X('Полпути', 'Halfway', 'Yarim yoʻl')],
  [75, () => X('Финишная прямая', 'Home stretch', 'Marra oldidan')], [100, () => X('Финиш', 'Finish', 'Marra')],
];

let DB = (() => { try { const s = JSON.parse(localStorage.getItem(PATH_STORE) || 'null'); return s && typeof s === 'object' && s.boards ? s : { cur: '', boards: {} }; } catch { return { cur: '', boards: {} }; } })();
let U = null;      // строка вуза из UNIS
let FIELD = '';
let CARDS = [];
let DRAG = null;
let TAB = 'todo';   // на телефоне видна одна колонка — выбранная вкладка

const save = () => { try { localStorage.setItem(PATH_STORE, JSON.stringify(DB)); } catch {} };
// ---------- сохранение в аккаунте (вошедшим): GET/PUT /api/path; без входа или без сервера — только этот браузер ----------
let SYNC = 'local';   // local | saved | error
let pushTimer = null;
function pushRemote() {
  if (!ME) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    const r = await api('/api/path', { method: 'PUT', body: { path: DB } }).catch(() => ({ ok: false }));
    SYNC = r.ok ? 'saved' : 'error';
    const el = document.getElementById('kb-sync'); if (el) el.outerHTML = syncHtml();
  }, 700);
}
// слить доски с сервера: по каждой доске побеждает более свежая (поле at)
// не больше 10 досок — самые свежие (сервер больше не примет)
function trimBoards() {
  Object.keys(DB.boards).sort((x, y) => (DB.boards[y].at || 0) - (DB.boards[x].at || 0)).slice(10).forEach(k => delete DB.boards[k]);
}
async function pullRemote() {
  if (!ME) return false;
  // доски в браузере принадлежат другому аккаунту — в этот аккаунт их не сливаем
  if (DB.uid && DB.uid !== ME.id) DB = { cur: '', boards: {}, uid: ME.id };
  const r = await api('/api/path').catch(() => ({ ok: false }));
  if (!r.ok) { SYNC = 'error'; return false; }
  SYNC = 'saved';
  const sv = r.data && r.data.path;
  if (!sv || !sv.boards) { DB.uid = ME.id; save(); if (Object.keys(DB.boards).length) pushRemote(); return false; }
  let changed = false;
  for (const [k, b] of Object.entries(sv.boards)) {
    const mine = DB.boards[k];
    if (!mine || (b.at || 0) > (mine.at || 0)) { DB.boards[k] = b; changed = true; }
  }
  if (!DB.cur && sv.cur) { DB.cur = sv.cur; changed = true; }
  trimBoards();
  DB.uid = ME.id;
  save();
  if (Object.keys(DB.boards).some(k => !sv.boards[k] || (DB.boards[k].at || 0) > (sv.boards[k].at || 0))) pushRemote();
  return changed;
}
const syncHtml = () => `<small id="kb-sync" class="kb-sync">${!ME
  ? `<a href="/auth">${X('Войдите', 'Log in', 'Kiring')}</a>${X(', чтобы прогресс не потерялся при смене телефона', ' so your progress isn’t lost when you change phones', ' — telefon almashganda ham natija saqlanib qoladi')}`
  : SYNC === 'error' ? X('Не удалось сохранить в аккаунте — прогресс пока в этом браузере', 'Couldn’t save to your account — progress is in this browser for now', 'Akkauntga saqlab boʻlmadi — natija hozircha shu brauzerda')
  : X('✓ Прогресс сохраняется в вашем аккаунте', '✓ Progress is saved to your account', '✓ Natija akkauntingizda saqlanadi')}</small>`;
const keyOf = u => uniKey(u);
const board = () => DB.boards[keyOf(U)] || (DB.boards[keyOf(U)] = { field: FIELD, cols: {} });
// «Ввести баллы» считается сделанной, как только баллы сохранены
const colOf = id => { if (id === 'scores' && chancesHas(chancesLoad())) return 'done'; const b = DB.boards[keyOf(U)]; const c = b && b.cols[id]; return COLS.includes(c) ? c : 'todo'; };
// карточка, которую двигать нельзя: «Ввести баллы», когда баллы уже сохранены
const locked = id => id === 'scores' && chancesHas(chancesLoad());
const qs = () => `name=${encodeURIComponent(U[0])}&cc=${U[1]}${FIELD ? '&field=' + FIELD : ''}`;

// ---------- выбор вуза ----------
function readTarget() {
  const p = new URLSearchParams(location.search);
  const f = p.get('field');
  let u = p.get('name') ? findUni(p.get('name'), p.get('cc') || null) : null;
  if (!u && DB.cur) { const [cc, ...n] = DB.cur.split('|'); u = findUni(n.join('|'), cc); }
  U = u || null;
  if (!U) return;
  const b = DB.boards[keyOf(U)];
  const okF = x => !!x && Object.hasOwn(FIELDS, x);
  FIELD = okF(f) ? f : (b && okF(b.field) ? b.field : '');
  if (b) b.field = FIELD;
  DB.cur = keyOf(U);
  save();
}

// ---------- задачи ----------
// task(id, группа, баллы, заголовок, текст, доп. поля: check, link, closes)
const task = (id, group, pts, title, text, o = {}) => ({ id, group, pts, title, text: text || null, ...o });
// склеить два текста {ru,en,uz}: «первый. второй»
const join = (a, b) => (a && b ? T3(...['ru', 'en', 'uz'].map(l => [a[l], b[l]].filter(Boolean).join('. '))) : a || b);
// приставка к заголовку на трёх языках
const pre = (p, t0) => T3(...['ru', 'en', 'uz'].map(l => p[l] + ' ' + t0[l]));

function buildCards() {
  const tpl = START.requirementsTemplate([U], { fieldId: FIELD || undefined });
  const dl = tpl.deadlines[0];
  const item = id => tpl.items.find(i => i.id === id);
  // ссылка на курсы под задачу: есть курсы с этим ключом — в «Учебные центры» (?k=) и 2 предложения прямо в карточке; нет — в «Вузы для меня»
  const courses = (keys = []) => {
    const k = keys.find(x => START.COURSES.some(c => c.key === x));
    if (!k) return ['/start?cc=' + U[1] + (FIELD ? '&field=' + FIELD : ''), X('Подобрать курсы', 'Find courses', 'Kurslarni tanlash') + ' — ' + t('nav_start')];
    const link = ['/centers?k=' + k, X('Все курсы', 'All courses', 'Barcha kurslar') + ' — ' + t('nav_centers')];
    const ov = c => (typeof withOverrides === 'function' ? withOverrides({ ...c, center: START.CENTERS.find(x => x.id === c.centerId) || {} }) : c);
    link.offers = START.COURSES.filter(c => c.key === k).map(ov).filter(c => !c.hidden).sort((a, b) => (a.priceUzs == null) - (b.priceUzs == null) || (a.priceUzs || 0) - (b.priceUzs || 0)).slice(0, 2)
      .map(c => ({ center: (START.CENTERS.find(x => x.id === c.centerId) || {}).name, title: c.title, price: c.priceUzs, per: c.pricePer }));
    return link;
  };
  const out = [];
  const add = c => out.push(c);

  // 1. старт
  add(task('site', 'start', 1, T3('Открыть сайт вуза и найти раздел для иностранных абитуриентов', 'Open the university website and find the international applicants section', 'Oliygoh saytini ochib, xorijiy abituriyentlar boʻlimini topish'),
    T3('Обычно он называется International / Admissions. Сохрани ссылку в закладки.', 'It is usually called International / Admissions. Bookmark it.', 'Odatda International / Admissions deb ataladi. Havolani saqlab qoʻying.')));
  add(task('program', 'start', 1, T3('Выбрать программу и выписать её требования', 'Pick a programme and write down its requirements', 'Dasturni tanlab, talablarini yozib olish'),
    T3('Одна страница заметок: язык, экзамены, документы, срок.', 'One page of notes: language, exams, documents, deadline.', 'Bir sahifa eslatma: til, imtihonlar, hujjatlar, muddat.')));
  add(task('deadline', 'start', 1, T3('Записать срок подачи в календарь телефона', 'Put the application deadline in your phone calendar', 'Topshirish muddatini telefon kalendariga yozish'),
    dl ? dl.text : T3('Срок — уточнить на сайте вуза.', 'Deadline — check the university website.', 'Muddat — oliygoh saytida aniqlang.'),
    { check: dl ? dl.check : true, link: dl && dl.src && !PORTAL_CC.includes(U[1]) ? [dl.src, X('Правила страны (официальный источник)', 'Country rules (official source)', 'Davlat qoidalari (rasmiy manba)')] : null }));
  add(task('scores', 'start', 1, T3('Ввести свои баллы', 'Enter your scores', 'Ballaringizni kiritish'),
    T3('Без баллов видно только финиш. С баллами — сколько осталось до него.', 'Without scores you only see the finish. With them — how far you are from it.', 'Ballarsiz faqat marra koʻrinadi. Ballar bilan — unga qancha qolgani.'),
    { link: ['/chances?' + qs(), X('Калькулятор шансов', 'Chances calculator', 'Imkoniyat kalkulyatori')] }));

  // 2. английский
  const ie = item('ielts');
  if (ie) {
    add(task('ielts_try', 'language', 1, T3('Пройти бесплатный пробный тест по английскому', 'Take a free English practice test', 'Ingliz tilidan bepul sinov testini topshirish'),
      T3('Узнаешь свой уровень и сколько не хватает до ориентира.', 'You will see your level and how far you are from the benchmark.', 'Darajangiz va mezongacha qancha qolganini bilasiz.')));
    add(task('ielts_book', 'language', 1, T3('Выбрать дату и записаться на IELTS или TOEFL', 'Pick a date and register for IELTS or TOEFL', 'Sanani tanlab, IELTS yoki TOEFL ga yozilish'),
      T3('Бери дату с запасом: результат приходит не сразу.', 'Leave a margin: results do not come instantly.', 'Zaxira bilan sana tanlang: natija darhol kelmaydi.'), { link: courses(['ielts', 'english']) }));
    add(task('ielts', 'language', 3, T3(`Сдать IELTS на ${ie.value}+`, `Get IELTS ${ie.value}+`, `IELTS dan ${ie.value}+ olish`), join(ie.title, ie.text), { check: true, closes: 'ielts' }));
  }
  // 3. SAT
  const sat = item('sat') || item('sat_optional');
  if (sat) {
    add(task('sat_try', 'exam', 1, T3('Решить пробный SAT в приложении Bluebook', 'Do a practice SAT in the Bluebook app', 'Bluebook ilovasida sinov SAT ni yechish'),
      T3('Это официальное бесплатное приложение College Board.', 'It is the official free College Board app.', 'Bu College Board ning rasmiy bepul ilovasi.')));
    add(task('sat_book', 'exam', 1, T3('Записаться на SAT на сайте College Board', 'Register for the SAT on the College Board website', 'College Board saytida SAT ga yozilish'), null, { link: courses(['sat']) }));
    add(task(sat.id, 'exam', sat.id === 'sat' ? 3 : 2, (sat.id === 'sat' ? T3(`Сдать SAT на ${sat.value}+`, `Get SAT ${sat.value}+`, `SAT dan ${sat.value}+ olish`) : T3(`Сдать SAT на ${sat.value}+ (по желанию)`, `Get SAT ${sat.value}+ (optional)`, `SAT dan ${sat.value}+ olish (ixtiyoriy)`)), join(sat.title, sat.text), { check: true, closes: 'sat' }));
  }
  // 4. другие экзамены (немецкий, uzbmb, UCAT, русский…)
  tpl.items.filter(i => i.id.startsWith('exam_')).forEach(i => {
    add(task(i.id + '_info', 'exam', 1, T3('Узнать формат и даты экзамена', 'Find out the exam format and dates', 'Imtihon formati va sanalarini bilish'), i.title,
      i.src ? { check: true, link: [i.src, EXAM_SITE.includes(i.id) ? X('Официальный сайт экзамена', 'Official exam website', 'Imtihonning rasmiy sayti') : X('Источник требований страны', 'Country requirements source', 'Davlat talablari manbasi')] } : { check: true }));
    add(task(i.id, 'exam', 3, pre(T3('Получить результат:', 'Get the result:', 'Natijani olish:'), i.title), i.text, { check: i.check, closes: i.id === 'exam_ru' ? 'ru' : undefined, link: (i.courseKeys || []).length ? courses(i.courseKeys) : null }));
  });
  if (U[6].split(/[\s,]+/).includes('ru') && !item('exam_ru')) add(task('ru', 'language', 2, T3('Подтянуть русский для учёбы', 'Bring your Russian up to study level', 'Rus tilini oʻqish darajasiga yetkazish'),
    T3('Обучение на русском: нужен свободный русский.', 'Teaching is in Russian: you need fluent Russian.', 'Taʼlim rus tilida: rus tilini erkin bilish kerak.'), { closes: 'ru' }));
  // 5. подготовительный год и особые направления
  ['foundation', 'studienkolleg', 'field_note'].map(item).filter(Boolean).forEach(i => add(task(i.id, 'prep', 2,
    i.id === 'field_note' ? T3('Узнать, что нужно именно для этого направления', 'Find out what this field specifically requires', 'Aynan shu yoʻnalish uchun nima kerakligini bilish')
      : T3('Узнать у вуза, нужен ли подготовительный год', 'Ask the university whether you need a preparatory year', 'Oliygohdan tayyorlov yili kerakmi, soʻrash'),
    join(i.title, i.text), { check: i.check, link: (i.courseKeys || []).length ? courses(i.courseKeys) : null })));
  // 6. оценки
  const g = item('gpa');
  add(task('gpa_check', 'grades', 1, T3('Сравнить свой средний балл с ориентиром вуза', 'Compare your average grade with the university benchmark', 'Oʻrtacha balingizni oliygoh mezoni bilan solishtirish'), g ? g.title : null));
  const gv = g ? g.value : U[4];
  add(task('gpa', 'grades', 2, T3(`Довести средний балл до ориентира ${gv}`, `Bring your average grade up to the ${gv} benchmark`, `Oʻrtacha balni ${gv} mezoniga yetkazish`),
    T3('Подтягивай 1–2 самых слабых предмета за четверть — те, что тянут средний балл вниз. Если балл уже выше, просто отметь.', 'Pull up your 1–2 weakest subjects each term — the ones pulling your average down. If you are already above it, just tick it.', 'Har chorakda eng zaif 1–2 fanni koʻtaring — oʻrtacha balni tushirayotganlarini. Agar bal allaqachon yuqori boʻlsa, shunchaki belgilang.'), { closes: 'gpa' }));
  // 7. документы — эссе разбито на три маленьких шага
  tpl.items.filter(i => i.group === 'docs').forEach(i => {
    const d = i.id.slice(4);
    if (d === 'essay') {
      add(task('essay_plan', 'docs', 1, T3('Составить план эссе: 3 главные мысли о себе', 'Plan your essay: 3 main points about yourself', 'Esse rejasini tuzish: oʻzingiz haqingizda 3 asosiy fikr'), null, { link: courses(['docs']) }));
      add(task('essay_draft', 'docs', 2, T3('Написать черновик эссе', 'Write the essay draft', 'Esse qoralamasini yozish'), T3('Не идеально — главное, чтобы был текст.', 'It does not have to be perfect — just get it written.', 'Mukammal boʻlishi shart emas — asosiysi matn boʻlsin.')));
      add(task('doc_essay', 'docs', 1, T3('Отредактировать эссе и показать учителю', 'Edit the essay and show it to a teacher', 'Esseni tahrirlab, oʻqituvchiga koʻrsatish')));
    } else if (d === 'recs') {
      add(task('doc_recs', 'docs', 1, T3('Попросить двух учителей написать рекомендации', 'Ask two teachers for recommendation letters', 'Ikki oʻqituvchidan tavsiya xati soʻrash'), T3('Попроси заранее — минимум за месяц до срока.', 'Ask early — at least a month before the deadline.', 'Oldindan soʻrang — muddatdan kamida bir oy oldin.'), { check: i.check }));
    } else {
      add(task(i.id, 'docs', ['translation', 'apostille', 'passport', 'finance', 'portfolio'].includes(d) ? 2 : 1, pre(T3('Подготовить:', 'Prepare:', 'Tayyorlash:'), i.title), i.text, { check: i.check, link: (i.courseKeys || []).length ? courses(i.courseKeys) : null }));
    }
  });
  // 8. деньги
  add(task('cost', 'cost', 1, T3('Посчитать бюджет и гранты', 'Work out the budget and grants', 'Byudjet va grantlarni hisoblash'), item('cost') ? item('cost').text : null,
    { link: ['/cost?' + qs(), X('Калькулятор стоимости', 'Cost calculator', 'Narx kalkulyatori')] }));
  add(task('backup', 'cost', 2, T3('Выбрать 2–3 запасных вуза «с запасом»', 'Pick 2–3 “safe” backup universities', '2–3 ta «zaxira» oliygohni tanlash'),
    T3('Запасные вузы — страховка: если этот вуз откажет, у тебя останутся варианты.', 'Backup universities are your insurance: if this one says no, you still have options.', 'Zaxira oliygohlar — sugʻurta: bu oliygoh rad etsa, sizda boshqa variantlar qoladi.'),
    { link: ['/chances?cc=' + U[1] + (FIELD ? '&field=' + FIELD : ''), X('Найти вузы с запасом', 'Find safe universities', 'Zaxira oliygohlarni topish')] }));
  // 9. подача
  add(task('acc', 'apply', 1, T3('Создать аккаунт на портале подачи', 'Create an account on the application portal', 'Topshirish portalida akkaunt ochish'),
    T3('Это может быть общий портал страны или сайт самого вуза — смотри раздел для абитуриентов.', 'It may be a national portal or the university’s own site — see the admissions section.', 'Bu davlatning umumiy portali yoki oliygohning oʻz sayti boʻlishi mumkin — abituriyentlar boʻlimiga qarang.'),
    dl && dl.src && PORTAL_CC.includes(U[1]) ? { link: [dl.src, X('Портал подачи', 'Application portal', 'Topshirish portali')] } : {}));
  add(task('form', 'apply', 1, T3('Заполнить анкету: личные данные и школа', 'Fill in the form: personal details and school', 'Anketani toʻldirish: shaxsiy maʼlumotlar va maktab')));
  add(task('upload', 'apply', 1, T3('Загрузить сканы документов', 'Upload scans of your documents', 'Hujjatlar skanini yuklash')));
  add(task('apply', 'apply', 2, T3('Отправить заявку до срока', 'Submit the application before the deadline', 'Arizani muddatidan oldin yuborish'),
    T3('Отправь хотя бы за неделю до срока — на случай сбоев сайта.', 'Send it at least a week early — in case the site fails.', 'Kamida bir hafta oldin yuboring — sayt nosozligi boʻlsa ham ulgurasiz.')));
  add(task('mail', 'apply', 1, T3('Проверять почту и отвечать на письма вуза', 'Check your email and reply to the university', 'Pochtani tekshirib, oliygoh xatlariga javob berish'),
    T3('Загляни и в «Спам»: письма вузов могут попасть туда.', 'Look in Spam too: university emails can land there.', 'Spam papkasiga ham qarang: oliygoh xatlari u yerga tushib qolishi mumkin.')));
  // добивка до минимума — простые шаги, полезные для любого вуза
  const extra = [
    task('open_day', 'start', 1, T3('Посмотреть онлайн-день открытых дверей или видео о вузе', 'Watch an online open day or a video about the university', 'Onlayn ochiq eshiklar kuni yoki oliygoh haqida videoni koʻrish')),
    task('student', 'start', 1, T3('Найти студента этого вуза и задать ему 3 вопроса', 'Find a student of this university and ask them 3 questions', 'Bu oliygoh talabasini topib, unga 3 ta savol berish'), T3('Например, в Telegram или Instagram вуза.', 'For example, via the university’s Telegram or Instagram.', 'Masalan, oliygohning Telegram yoki Instagrami orqali.')),
    task('folder', 'docs', 1, T3('Завести папку для всех документов', 'Make one folder for all your documents', 'Barcha hujjatlar uchun bitta papka ochish'), T3('Бумажную и в облаке — со сканами.', 'Paper and cloud — with scans.', 'Qogʻoz va bulutda — skanlar bilan.')),
  ];
  for (const e of extra) { if (out.length >= MIN_TASKS) break; const g0 = e.group === 'start' ? out.findIndex(c => c.group !== 'start') : out.findIndex(c => c.group === e.group); g0 < 0 ? out.push(e) : out.splice(g0, 0, e); }
  CARDS = out;
}

// ---------- шанс и баллы ----------
// «я» с закрытыми пробелами: для каждого закрытого — значение не ниже ориентира вуза
function closeGaps(me, which) {
  const [, , reqI, reqS, reqG] = U;
  const m = { ...me };
  if (which.has('ielts') && reqI) m.ielts = Math.max(m.ielts || 0, reqI);
  if (which.has('sat') && reqS) m.sat = Math.max(m.sat || 0, reqS);
  if (which.has('gpa')) m.gpa = Math.max(m.gpa || 0, reqG);
  if (which.has('ru')) m.ru = true;
  return m;
}
function chances() {
  const s = chancesLoad();
  const now = chancesHas(s) ? chancesMe(s) : null;
  const all = new Set(CARDS.filter(c => c.closes).map(c => c.closes));
  const done = new Set(CARDS.filter(c => c.closes && colOf(c.id) === 'done').map(c => c.closes));
  const base = now || { ielts: null, sat: null, gpa: U[4], olymp: 0, ru: false };
  return {
    now: now ? judge(U, now) : null,
    sofar: now ? judge(U, closeGaps(now, done)) : null,
    max: judge(U, closeGaps(base, all)),
  };
}
function points() {
  const total = CARDS.reduce((a, c) => a + c.pts, 0);
  const got = CARDS.reduce((a, c) => a + (colOf(c.id) === 'done' ? c.pts : 0), 0);
  const pct = total ? Math.round(got / total * 100) : 0;
  return { total, got, pct, level: [...LEVELS].reverse().find(([p]) => pct >= p)[1]() };
}

// ---------- отрисовка ----------
const tag = j => `<span class="st-chance st-ch-${j.cat}" style="margin:0"><span class="st-ch-tag">${t('ch_' + j.cat)}</span></span>`;

function cardHtml(c) {
  const col = colOf(c.id), i = COLS.indexOf(col), lk = locked(c.id);
  return `<div class="kb-card" draggable="${lk ? 'false' : 'true'}" data-id="${c.id}">
    <div class="kb-card-top"><small class="kb-grp">${GROUP_NAME[c.group] ? GROUP_NAME[c.group]() : ''}${c.check ? ' · ' + X('уточнить', 'to confirm', 'aniqlang') : ''}</small><span class="kb-pts${col === 'done' ? ' on' : ''}">+${c.pts}</span></div>
    <b>${escapeHtml(tx(c.title))}</b>
    ${tx(c.text) ? `<p>${escapeHtml(tx(c.text))}</p>` : ''}
    ${c.link && c.link.offers && c.link.offers.length ? `<div class="kb-offers">${c.link.offers.map(o => `<a href="${c.link[0]}"><b>${escapeHtml(tx(o.center || { ru: '' }))}</b><span>${escapeHtml(tx(o.title))}</span><em>${o.price == null ? X('цена — в центре', 'price at the centre', 'narx — markazda') : X('от', 'from', 'dan') + ' ' + Math.round(o.price).toLocaleString(locale()) + ' ' + t('sum') + (o.per === 'month' ? ' / ' + X('мес.', 'month', 'oy') : '')}</em></a>`).join('')}</div>` : ''}
    ${c.link ? `<a class="kb-link" href="${c.link[0]}">${escapeHtml(c.link[1])} →</a>` : ''}
    <div class="kb-acts">
      <button type="button" data-mv="-1" ${i === 0 || lk ? 'disabled' : ''} aria-label="${X('Назад', 'Back', 'Orqaga')}">‹</button>
      <button type="button" data-mv="1" ${i === COLS.length - 1 || lk ? 'disabled' : ''} aria-label="${X('Вперёд', 'Forward', 'Oldinga')}">›</button>
    </div>
  </div>`;
}

function finishHtml() {
  const ch = chances(), P = points();
  const allDone = CARDS.length && CARDS.every(c => colOf(c.id) === 'done');
  const lottery = U[5] === 1;
  const maxNote = ch.max.cat === 'safe'
    ? X('Если довести все карточки до «Готово», баллы будут на уровне ориентиров, а этот вуз обычно берёт таких абитуриентов с запасом.', 'With every card done, your scores reach the benchmarks, and this university usually admits such applicants comfortably.', 'Barcha kartochkalar «Tayyor»da boʻlsa, ballaringiz mezonlar darajasida boʻladi, bu oliygoh esa bunday abituriyentlarni odatda bemalol qabul qiladi.')
    : ch.max.cat === 'match'
      ? X('Если довести все карточки до «Готово», ты на уровне требований — шансы хорошие. Выше поднимут олимпиады и сильное эссе.', 'With every card done, you meet the requirements — good chances. Olympiads and a strong essay push it higher.', 'Barcha kartochkalar «Tayyor»da boʻlsa, talablar darajasidasiz — imkoniyat yaxshi. Olimpiadalar va kuchli esse uni yanada oshiradi.')
      : lottery
        ? X('Один из самых избирательных вузов: даже идеальная заявка не гарантирует места. Поэтому в конвейере есть карточка с запасными вузами.', 'One of the most selective universities: even a perfect application does not guarantee a place. That is why the pipeline includes backup universities.', 'Eng tanlab qabul qiladigan oliygohlardan biri: mukammal ariza ham joyni kafolatlamaydi. Shuning uchun konveyerda zaxira oliygohlar kartochkasi bor.')
        : X('Даже с ориентирами вуза шанс остаётся «мечтой» — поднимут олимпиады, а подстрахуют запасные вузы.', 'Even at the university’s benchmarks the chance stays a “dream” — olympiads help, backup universities protect you.', 'Oliygoh mezonlariga yetganda ham imkoniyat «orzu» boʻlib qoladi — olimpiadalar yordam beradi, zaxira oliygohlar sugʻurta qiladi.');
  return `<div class="card kb-fin">
    <div class="kb-fin-head"><h3>🎯 ${X('Финиш: максимальный шанс с Noventis', 'Finish: maximum chance with Noventis', 'Marra: Noventis bilan maksimal imkoniyat')}</h3>
      <span class="kb-score"><b>${P.got}</b> / ${P.total} ${X('баллов', 'points', 'ball')} · ${P.level}</span></div>
    <div class="kb-bar" role="progressbar" aria-label="${X('Баллы', 'Points', 'Ballar')}" aria-valuemin="0" aria-valuemax="${P.total}" aria-valuenow="${P.got}"><i style="width:${P.pct}%"></i>${[25, 50, 75].map(m => `<s style="left:${m}%"></s>`).join('')}</div>
    <small class="kb-pct">${P.pct}% · ${X('баллы начисляются, когда задача в «Готово»', 'points count when a task is in “Done”', 'vazifa «Tayyor»da boʻlsa, ball beriladi')}</small>
    <div class="kb-steps">
      <div><small>${X('Сейчас', 'Now', 'Hozir')}</small>${ch.now ? tag(ch.now) : `<em>${X('нет баллов', 'no scores', 'ball yoʻq')}</em>`}</div>
      <div><small>${X('С тем, что готово', 'With what is done', 'Tayyorlari bilan')}</small>${ch.sofar ? tag(ch.sofar) : '<em>—</em>'}</div>
      <div class="kb-max"><small>${X('Максимум по баллам', 'Maximum by scores', 'Ballar boʻyicha maksimum')}</small>${tag(ch.max)}</div>
    </div>
    <p>${maxNote}</p>
    ${allDone ? `<p class="kb-win">${X('Все шаги отмечены. Дальше — дождаться ответа вуза; пока ждёшь, держи в работе запасные вузы.', 'All steps are checked off. Now wait for the university’s answer and keep your backup universities in progress.', 'Barcha qadamlar belgilandi. Endi oliygoh javobini kuting, bu orada zaxira oliygohlarni ham davom ettiring.')}</p>` : ''}
    <p class="note">${X('Шанс — оценка по ориентирам вуза, не гарантия: вузы смотрят ещё эссе, рекомендации и достижения.', 'The chance is an estimate from the university’s benchmarks, not a guarantee: universities also weigh essays, references and achievements.', 'Imkoniyat — oliygoh mezonlari boʻyicha baho, kafolat emas: oliygohlar esse, tavsiyalar va yutuqlarni ham koʻradi.')}</p>
  </div>`;
}

// список вузов для подсказок — строим один раз на язык
let OPTS = { lang: '', html: '' };
function uniOptions() {
  if (OPTS.lang !== LANG) OPTS = { lang: LANG, html: UNIS.map(u => `<option value="${escapeHtml(u[0])}">${escapeHtml(placeName(u[1]))}</option>`).join('') };
  return OPTS.html;
}

function pickerHtml() {
  const favs = FAVS ? [...FAVS.values()].map(f => findUni(f.name, /^[A-Z]{2}$/.test(f.place) ? f.place : null)).filter(Boolean) : [];
  return `<div class="card">
    <h3 style="margin-top:0">${X('Выбери вуз своей мечты', 'Pick your dream university', 'Orzuingizdagi oliygohni tanlang')}</h3>
    <form id="kb-pick" class="kb-pick">
      <input class="input" name="u" list="kb-unis" autocomplete="off" placeholder="${X('Название вуза', 'University name', 'Oliygoh nomi')}" aria-label="${X('Название вуза', 'University name', 'Oliygoh nomi')}">
      <datalist id="kb-unis">${uniOptions()}</datalist>
      <button type="submit" class="btn btn-gold">${X('Построить конвейер', 'Build the pipeline', 'Konveyerni qurish')}</button>
    </form>
    ${favs.length ? `<p class="note">${X('Из избранного:', 'From your saved:', 'Saqlanganlardan:')}</p><div class="chips-pick">${favs.map(u => `<a class="chip-btn" href="/path?name=${encodeURIComponent(u[0])}&cc=${u[1]}">${escapeHtml(nm(u[0]))}</a>`).join('')}</div>` : ''}
    <p class="note">${tx(T3(`Или открой конвейер с карточки вуза на странице «${t('nav_start')}».`, `Or open the pipeline from a university card on the “${t('nav_start')}” page.`, `Yoki konveyerni «${t('nav_start')}» sahifasidagi oliygoh kartochkasidan oching.`))}</p>
  </div>`;
}

function render() {
  const app = document.getElementById('app');
  const head = `<div class="page-head">
    <span class="kicker" data-i18n="nav_tools">${t('nav_tools')}</span>
    <h1>${X('Конвейер поступления', 'Admission pipeline', 'Qabul konveyeri')}</h1>
    <p>${X('Путь к твоему вузу разбит на маленькие задачи. Перетаскивай их в «Готово» — за каждую дают баллы, полоса растёт, а финиш показывает, как растёт шанс, вплоть до максимального.', 'The path to your university is split into small tasks. Drag them to “Done” — each one earns points, the bar grows, and the finish shows how your chance rises, up to the maximum.', 'Oliygohingizga yoʻl kichik vazifalarga boʻlingan. Ularni «Tayyor»ga suring — har biri uchun ball beriladi, chiziq oʻsadi, marra esa imkoniyat maksimumgacha qanday oʻsishini koʻrsatadi.')}</p>
  </div>`;
  if (!U) { app.innerHTML = head + pickerHtml(); bindPicker(); return; }
  buildCards();
  app.innerHTML = head + `<div class="kb-target card">
      <div><small>${X('Твой вуз', 'Your university', 'Oliygohingiz')}</small><b>${typeof uniSlug === 'function' ? `<a class="uni-link" href="/u/${uniSlug(U)}">${escapeHtml(nm(U[0]))}</a>` : escapeHtml(nm(U[0]))}</b><span>${escapeHtml(placeName(U[1]))}${FIELD ? ' · ' + escapeHtml(tx(FIELDS[FIELD].name)) : ''}</span></div>
      <div class="kb-target-acts"><button type="button" class="chip-btn" id="kb-change">${X('Другой вуз', 'Another university', 'Boshqa oliygoh')}</button>
      <button type="button" class="chip-btn" id="kb-reset">${X('Начать заново', 'Start over', 'Qaytadan boshlash')}</button></div>
      ${syncHtml()}
    </div>
    ${finishHtml()}
    <div class="kb-tabs" role="tablist">${COLS.map(col => `<button type="button" role="tab" data-tab="${col}" aria-selected="${TAB === col}">${COL_NAME[col]()} <span>${CARDS.filter(c => colOf(c.id) === col).length}</span></button>`).join('')}</div>
    <div class="kb">${COLS.map(col => {
      const cs = CARDS.filter(c => colOf(c.id) === col);
      return `<div class="kb-col${TAB === col ? ' active' : ''}" data-col="${col}"><h3>${COL_NAME[col]()} <span>${cs.length}</span></h3>${cs.map(cardHtml).join('') || `<p class="kb-empty">${X('Пусто', 'Empty', 'Boʻsh')}</p>`}</div>`;
    }).join('')}</div>`;
  bindBoard();
}

// ---------- действия ----------
function move(id, col) {
  if (!COLS.includes(col) || colOf(id) === col || locked(id)) return;
  const b = board();
  b.field = FIELD;
  b.cols[id] = col;
  b.at = Date.now();
  pushRemote();
  trimBoards();
  save();
  render();
  const el = document.querySelector(`.kb-card[data-id="${id}"]`);
  if (el) el.focus({ preventScroll: true });
}

function bindBoard() {
  document.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { TAB = b.dataset.tab; render(); }; });
  document.getElementById('kb-change').onclick = () => { DB.cur = ''; save(); U = null; history.replaceState(null, '', '/path'); render(); };
  document.getElementById('kb-reset').onclick = () => {
    if (!confirm(X('Вернуть все задачи в «Задачи»?', 'Move every task back to “Tasks”?', 'Barcha kartochkalarni «Vazifalar»ga qaytarilsinmi?'))) return;
    // пустая доска со свежим at, а не удаление: иначе другое устройство вернёт старую при слиянии
    DB.boards[keyOf(U)] = { field: FIELD, cols: {}, at: Date.now() }; save(); pushRemote(); render();
  };
  document.querySelectorAll('.kb-card').forEach(el => {
    el.tabIndex = 0;
    el.addEventListener('dragstart', e => { DRAG = el.dataset.id; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', DRAG); } catch {} });
    el.addEventListener('dragend', () => { el.classList.remove('dragging'); DRAG = null; document.querySelectorAll('.kb-col.over').forEach(c => c.classList.remove('over')); });
    el.querySelectorAll('[data-mv]').forEach(b => b.addEventListener('click', () => {
      const i = COLS.indexOf(colOf(el.dataset.id)) + Number(b.dataset.mv);
      move(el.dataset.id, COLS[i]);
    }));
    el.addEventListener('keydown', e => {
      if (e.target !== el) return;
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); move(el.dataset.id, COLS[COLS.indexOf(colOf(el.dataset.id)) + d]); }
    });
  });
  document.querySelectorAll('.kb-col[data-col]').forEach(col => {
    col.addEventListener('dragover', e => { if (!DRAG) return; e.preventDefault(); col.classList.add('over'); });
    col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); });
    col.addEventListener('drop', e => { e.preventDefault(); col.classList.remove('over'); const id = DRAG; DRAG = null; if (id) move(id, col.dataset.col); });
  });
}

function bindPicker() {
  const f = document.getElementById('kb-pick');
  if (!f) return;
  f.onsubmit = e => {
    e.preventDefault();
    const v = f.u.value.trim();
    const u = UNIS.find(x => x[0] === v) || UNIS.find(x => x[0].toLowerCase() === v.toLowerCase()) || UNIS.find(x => nm(x[0]).toLowerCase() === v.toLowerCase());
    if (!u) { toast(X('Такого вуза нет в нашем списке — выбери из подсказок', 'This university is not on our list — pick from the suggestions', 'Bu oliygoh roʻyxatimizda yoʻq — takliflardan tanlang')); return; }
    location.href = `/path?name=${encodeURIComponent(u[0])}&cc=${u[1]}`;
  };
}

document.addEventListener('langchange', render);
document.addEventListener('DOMContentLoaded', () => {
  readTarget();
  render();
  // избранное нужно только для выбора вуза
  // правки центров (цены, скрытые курсы) для предложений в задачах
  if (typeof loadOverrides === 'function') loadOverrides().then(() => { if (U && OVR) render(); });
  // вход: подтягиваем доски из аккаунта; без входа — только избранное для выбора вуза
  loadAuthBg(async () => { const ch = await pullRemote(); if (!U && DB.cur) readTarget(); if (ch || !U || ME) render(); });
  gsap.from('.page-head > *', { y: 30, opacity: 0, stagger: .07, duration: 1, ease: 'expo.out' });
});
