'use strict';
// Сборка дорожной карты студента. Чистая функция: одинаковый ввод и `now` дают одинаковый результат, без случайности и без сети.
// Данные — lib/roadmap-data.js. Все тексты для показа — {ru, en, uz}. Неверный ввод — Error с code 'bad_input:<поле>'.
const D = require('./roadmap-data');
const { T } = D;

const VERSION = 1;
const FIELD_IDS = ['it', 'data', 'eng', 'med', 'bio', 'biz', 'fin', 'law', 'ir', 'design', 'arch', 'psy', 'media', 'cyber', 'gamedev', 'elec', 'energy', 'petro', 'aero',
  'food', 'math', 'phys', 'eco', 'dent', 'pharm', 'nurse', 'vet', 'agro', 'acc', 'marketing', 'logist', 'pubadm', 'soc', 'fineart', 'music', 'film', 'fashion', 'hist',
  'philo', 'ling', 'edu', 'tourism', 'sport', 'startup', 'realestate', 'civil', 'trade', 'ecommerce', 'horeca', 'fintech', 'hr', 'sales', 'intlbiz', 'agribiz', 'creator', 'pm', 'aviation',
  'ux', 'indesign', 'neuro', 'bioinf', 'biomed', 'pubhealth', 'chemeng', 'materials', 'auto', 'telecom', 'urban', 'socwork', 'forensic', 'actuary', 'culinary', 'sound'];
const STAGES = ['school9', 'school10', 'school11', 'college', 'bachelor1', 'bachelor2', 'bachelor3', 'bachelor4', 'graduate', 'work'];
const CEFR_IELTS = { A1: 2.0, A2: 3.0, B1: 4.0, B2: 5.5, C1: 7.0, C2: 8.5 }; // нижняя граница диапазона (ориентир IELTS.org / Cambridge)
const NO_ENGLISH_IELTS = 3.0; // допущение: без английского считаем начальный уровень около A2

// ---------- даты ----------
const D0 = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const addD = (dt, n) => new Date(dt.getTime() + n * 864e5);
const iso = dt => dt.toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((b - a) / 864e5);
const maxD = (a, b) => (a > b ? a : b);
const minD = (a, b) => (a < b ? a : b);

function bad(field) { const e = new Error('bad_input:' + field); e.code = 'bad_input:' + field; return e; }
const num = v => (typeof v === 'number' && isFinite(v) ? v : null);

// ---------- проверка ввода ----------
function normalize(input, today) {
  if (!input || typeof input !== 'object') throw bad('input');
  const age = num(input.age);
  if (age === null || !Number.isInteger(age) || age < 14 || age > 60) throw bad('age');
  if (input.degree !== 'bachelor' && input.degree !== 'master') throw bad('degree');
  if (typeof input.field !== 'string' || !FIELD_IDS.includes(input.field)) throw bad('field');
  if (!['need', 'want', 'no'].includes(input.grant)) throw bad('grant');
  if (!Array.isArray(input.countries) || input.countries.length < 1 || input.countries.length > 5) throw bad('countries');
  const countries = [];
  for (const c of input.countries) {
    if (typeof c !== 'string' || !D.NAMES[c]) throw bad('countries');
    if (!countries.includes(c)) countries.push(c);
  }
  const lv = input.level;
  if (!lv || typeof lv !== 'object') throw bad('level');
  const en = lv.english || { kind: 'none' };
  const kinds = ['ielts', 'toefl', 'duolingo', 'cefr', 'none'];
  if (!kinds.includes(en.kind)) throw bad('level.english');
  let ielts = null, enScore = null;
  if (en.kind === 'ielts') { enScore = num(en.score); if (enScore === null || enScore < 0 || enScore > 9) throw bad('level.english'); ielts = enScore; }
  else if (en.kind === 'toefl') { enScore = num(en.score); if (enScore === null || enScore < 0 || enScore > 120) throw bad('level.english'); ielts = toeflToIelts(enScore); }
  else if (en.kind === 'duolingo') { enScore = num(en.score); if (enScore === null || enScore < 10 || enScore > 160) throw bad('level.english'); ielts = duoToIelts(enScore); }
  else if (en.kind === 'cefr') { if (typeof en.score !== 'string' || !(en.score.toUpperCase() in CEFR_IELTS)) throw bad('level.english'); enScore = en.score.toUpperCase(); ielts = CEFR_IELTS[enScore]; }
  const g = lv.gpa;
  if (!g || typeof g !== 'object' || ![5, 100, 4].includes(g.scale)) throw bad('level.gpa');
  const gv = num(g.value);
  if (gv === null || gv <= 0 || gv > g.scale) throw bad('level.gpa');
  const gpa5 = Math.round((gv / g.scale) * 5 * 100) / 100;
  if (!STAGES.includes(lv.stage)) throw bad('level.stage');
  const workYears = lv.work_years === undefined || lv.work_years === null ? 0 : num(lv.work_years);
  if (workYears === null || workYears < 0 || workYears > 40) throw bad('level.work_years');
  let sat = null;
  if (lv.sat !== undefined && lv.sat !== null) { sat = num(lv.sat); if (sat === null || sat < 400 || sat > 1600) throw bad('level.sat'); }
  const certs = lv.certs === undefined || lv.certs === null ? [] : lv.certs;
  if (!Array.isArray(certs) || certs.length > 20 || certs.some(c => typeof c !== 'string' || c.length > 80)) throw bad('level.certs');
  const m = typeof input.intake === 'string' && /^(\d{4})-(09|02)$/.exec(input.intake);
  if (!m) throw bad('intake');
  const intakeYear = +m[1], intakeKind = m[2] === '09' ? 'sep' : 'feb';
  if (intakeYear < today.getUTCFullYear() || intakeYear > today.getUTCFullYear() + 5) throw bad('intake');
  const hours = num(input.hours);
  if (hours === null || hours < 2 || hours > 60) throw bad('hours');
  const intakeStart = D0(intakeYear, intakeKind === 'sep' ? 9 : 2, 1);
  if (addD(intakeStart, 0) <= today) throw bad('intake');
  return {
    clean: { age, degree: input.degree, field: input.field, grant: input.grant, countries,
      level: { english: { kind: en.kind, score: enScore }, gpa: { value: gv, scale: g.scale }, stage: lv.stage, work_years: workYears, sat, certs }, intake: input.intake, hours },
    age, degree: input.degree, field: input.field, grant: input.grant, countries, ielts, enKind: en.kind, gpa5, gpaPct: gpa5 * 20, stage: lv.stage, workYears, sat,
    certs: certs.join(' ').toLowerCase(), intakeYear, intakeKind, hours,
  };
}
function toeflToIelts(s) { return s >= 110 ? 8 : s >= 102 ? 7.5 : s >= 94 ? 7 : s >= 79 ? 6.5 : s >= 60 ? 6 : s >= 46 ? 5.5 : s >= 35 ? 5 : s >= 32 ? 4.5 : 4; }
function duoToIelts(s) { return s >= 160 ? 8.5 : s >= 150 ? 8 : s >= 140 ? 7.5 : s >= 130 ? 7 : s >= 120 ? 6.5 : s >= 105 ? 6 : s >= 95 ? 5.5 : s >= 85 ? 5 : 4.5; }

// ---------- небольшие помощники ----------
const nm = (cc, l) => D.NAMES[cc][l];
const LANGS = ['ru', 'en', 'uz'];
const tt = fn => ({ ru: fn('ru'), en: fn('en'), uz: fn('uz') });
const tNum = n => String(Math.round(n * 10) / 10);
const rowOf = cc => D.ROWS.find(r => r[0] === cc);
function startOf(cc, kind, year) {
  const o = D.START_MD[cc] && D.START_MD[cc][kind];
  const md = o || (kind === 'sep' ? '09-01' : '02-01');
  return D0(year, +md.slice(0, 2), +md.slice(3));
}
// крайний срок подачи: [месяц, день, сдвиг года] относительно года начала учёбы
function deadlineOf(cc, degree, kind, year) {
  const r = rowOf(cc);
  const pair = degree === 'bachelor' ? r[9] : r[10];
  const idx = kind === 'sep' ? 0 : 1;
  const used = pair[idx] ? kind : 'sep';
  const x = pair[idx] || pair[0];
  return { date: D0(year + x[2], x[0], x[1]), kind: used, fallback: !pair[idx] };
}

// ---------- гранты ----------
const MONTHS = {
  ru: ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
};
const ymOf = d => iso(d).slice(0, 7);
// Цикл гранта: «подача [месяц, день] в году Y -> старт в месяце S года Y+сдвиг» (g.dl и g.start в roadmap-data.js).
// Берём ближайший цикл, чей старт не раньше выбранного начала учёбы минус 45 дней.
// aligned = старт программы отличается от выбранного начала не больше чем на ~2 месяца.
// announced=true — цикл реально объявлен (g.ann[степень] = {deadline:'YYYY-MM-DD', start:'YYYY-MM'}); все остальные циклы мы вычисляем сами (срок «примерно»).
function grantCycle(g, degree, intakeStart, today) {
  const dl = g.dl[degree];
  if (!dl) return null;
  const stt = g.start[degree];
  if (!stt) return { when: D0(intakeStart.getUTCFullYear(), dl[0], dl[1]), start: intakeStart, aligned: true, year: intakeStart.getUTCFullYear(), dl, stt: null, announced: false };
  const lo = addD(intakeStart, -45);
  const an = g.ann && g.ann[degree];
  if (an) {
    const S = D0(+an.start.slice(0, 4), +an.start.slice(5, 7), 1);
    if (S >= lo) {
      const w = D0(+an.deadline.slice(0, 4), +an.deadline.slice(5, 7), +an.deadline.slice(8, 10));
      return { when: w, start: S, aligned: daysBetween(intakeStart, S) <= 62, year: w.getUTCFullYear(), dl, stt, announced: true };
    }
  }
  for (let y = today.getUTCFullYear() - 1; y <= today.getUTCFullYear() + 8; y++) {
    const S = D0(y + stt[1], stt[0], 1);
    if (S >= lo) return { when: D0(y, dl[0], dl[1]), start: S, aligned: daysBetween(intakeStart, S) <= 62, year: y, dl, stt, announced: false };
  }
  return null;
}
function evalGrants(st, today, intakeOf) {
  const out = [];
  const hasDiploma = ['bachelor4', 'graduate', 'work'].includes(st.stage);
  D.GRANTS.forEach(g => {
    if (!g.degrees.includes(st.degree)) return;
    const hit = g.countries[0] === '*' ? st.countries.filter(c => c !== 'UZ') : g.countries.filter(c => st.countries.includes(c));
    if (!hit.length) return;
    const intakeStart = hit.map(intakeOf).reduce(minD);
    const reasons = [];
    const hard = [];   // правило подтверждено официальным источником -> «не подходите»
    const soft = [];   // правило из открытых источников, не подтверждено -> «возможно, проверьте»
    const isV = k => g.v.includes(k);
    const addRule = (key, code, hardText, softText, ok) => { if (!ok) (isV(key) ? hard : soft).push({ code: isV(key) ? code : code + '_unverified', text: isV(key) ? hardText : softText, verified: isV(key) }); };
    const am = g.ageMax[st.degree];
    if (am !== undefined) addRule('ageMax.' + st.degree, 'age',
      tt(l => ({ ru: `Возраст ${st.age} выше ограничения программы (до ${am} лет)`, en: `Age ${st.age} is above the programme limit (up to ${am})`, uz: `Yosh ${st.age} — dastur chegarasidan (${am} gacha) yuqori` })[l]),
      tt(l => ({ ru: `Возраст ${st.age}: по данным из открытых источников ограничение около ${am} лет — проверьте на официальном сайте программы`, en: `Age ${st.age}: according to open sources the limit is about ${am} — check on the programme’s official site`, uz: `Yosh ${st.age}: ochiq manbalarga koʻra chegara taxminan ${am} yosh — dasturning rasmiy saytida tekshiring` })[l]), st.age <= am);
    const amin = g.ageMin && g.ageMin[st.degree];
    if (amin) addRule('ageMin.' + st.degree, 'age_min',
      tt(l => ({ ru: `Возраст ${st.age} ниже минимума программы (от ${amin} лет)`, en: `Age ${st.age} is below the programme minimum (from ${amin})`, uz: `Yosh ${st.age} — dastur minimumidan (${amin} dan) past` })[l]),
      tt(l => ({ ru: `Возраст ${st.age}: по данным из открытых источников минимум около ${amin} лет — проверьте на официальном сайте программы`, en: `Age ${st.age}: according to open sources the minimum is about ${amin} — check on the programme’s official site`, uz: `Yosh ${st.age}: ochiq manbalarga koʻra minimum taxminan ${amin} yosh — dasturning rasmiy saytida tekshiring` })[l]), st.age >= amin);
    const wy = (g.workYears && typeof g.workYears === 'object') ? (g.workYears[st.degree] || null) : g.workYears;
    if (wy) addRule('workYears', 'experience',
      tt(l => ({ ru: `Нужен опыт работы от ${wy} лет, у вас ${tNum(st.workYears)}`, en: `Work experience of ${wy}+ years is needed, you have ${tNum(st.workYears)}`, uz: `${wy} yildan ortiq ish tajribasi kerak, sizda ${tNum(st.workYears)}` })[l]),
      tt(l => ({ ru: `Опыт ${tNum(st.workYears)} г.: по данным из открытых источников нужно около ${wy} лет — проверьте на официальном сайте программы`, en: `Experience ${tNum(st.workYears)} y.: according to open sources about ${wy} years are needed — check on the programme’s official site`, uz: `Tajriba ${tNum(st.workYears)} yil: ochiq manbalarga koʻra taxminan ${wy} yil kerak — dasturning rasmiy saytida tekshiring` })[l]), st.workYears >= wy);
    const gm = g.gpaMin[st.degree];
    if (gm) addRule('gpaMin.' + st.degree, 'gpa',
      tt(l => ({ ru: `Средний балл ниже порога программы (около ${gm}%)`, en: `GPA is below the programme threshold (about ${gm}%)`, uz: `Oʻrtacha ball dastur chegarasidan past (taxminan ${gm}%)` })[l]),
      tt(l => ({ ru: `Средний балл: по данным из открытых источников порог около ${gm}% — проверьте на официальном сайте программы`, en: `GPA: according to open sources the threshold is about ${gm}% — check on the programme’s official site`, uz: `Oʻrtacha ball: ochiq manbalarga koʻra chegara taxminan ${gm}% — dasturning rasmiy saytida tekshiring` })[l]), st.gpaPct >= gm);
    if (st.degree === 'master' && !hasDiploma) hard.push({ code: 'diploma', verified: true, text: T('Для магистратуры нужен диплом бакалавра — его ещё нет', 'A bachelor’s degree is needed for a master’s — you do not have one yet', 'Magistratura uchun bakalavr diplomi kerak — hali yoʻq') });
    // цикл: подача в месяц M -> старт в месяц S
    const cyc = grantCycle(g, st.degree, intakeStart, today);
    const when = cyc ? cyc.when : null;
    const passed = !!when && when < today;
    if (cyc && am !== undefined && !passed && st.age <= am) {
      const years = daysBetween(today, when) / 365.25;
      if (st.age + years > am) soft.push({ code: 'age_by_deadline', verified: false, text: tt(l => ({ ru: `К сроку подачи (${iso(when)}) вам может исполниться больше ${am} — проверьте возрастное правило программы на официальном сайте`, en: `By the application date (${iso(when)}) you may be older than ${am} — check the programme’s age rule on its official site`, uz: `Topshirish muddatiga (${iso(when)}) kelib ${am} dan katta boʻlishingiz mumkin — dasturning yosh qoidasini rasmiy saytda tekshiring` })[l]) });
    }
    // срок считается подтверждённым только для реально объявленного цикла (cyc.announced) и только если 'deadline' есть в v;
    // вычисленные нами циклы на будущие годы — всегда «примерно»
    const confirmedDeadline = isV('deadline') && !!cyc && cyc.announced === true;
    const needKeys = ['uzbekistan', 'deadline'];
    if (am !== undefined) needKeys.push('ageMax.' + st.degree);
    if (amin) needKeys.push('ageMin.' + st.degree);
    if (wy) needKeys.push('workYears');
    if (gm) needKeys.push('gpaMin.' + st.degree);
    const allVerified = needKeys.every(k => (k === 'deadline' ? confirmedDeadline : isV(k)));
    let status = 'eligible';
    if (hard.length) status = 'ineligible';
    else if (passed) status = 'passed';
    else if (soft.length) status = 'maybe';
    // «подходите» — только если все применимые условия проверены по официальному источнику и выполнены
    if (status === 'eligible' && !allVerified) {
      status = 'maybe';
      soft.push({ code: 'verify_on_site', verified: false, text: T('По открытым данным вы подходите — проверьте условия на сайте программы', 'According to open data you fit — check the conditions on the programme’s site', 'Ochiq maʼlumotlarga koʻra siz mos kelasiz — shartlarni dastur saytida tekshiring') });
    }
    if (status !== 'ineligible') {
      if (wy && isV('workYears')) reasons.push({ code: 'experience_ok', text: tt(l => ({ ru: `Опыт работы подходит (нужно ${wy} г.)`, en: `Work experience fits (${wy} y. needed)`, uz: `Ish tajribasi mos (${wy} yil kerak)` })[l]) });
      if (g.workYearsSoft && st.workYears < g.workYearsSoft) reasons.push({ code: 'experience_partial', text: tt(l => ({ ru: `Часть программ (например EPOS) требует около ${g.workYearsSoft} лет опыта, у вас ${tNum(st.workYears)} — выбирайте в базе DAAD программы без этого условия`, en: `Some programmes (e.g. EPOS) require about ${g.workYearsSoft} years of experience, you have ${tNum(st.workYears)} — pick programmes without this condition in the DAAD database`, uz: `Ayrim dasturlar (masalan EPOS) taxminan ${g.workYearsSoft} yil tajribani talab qiladi, sizda ${tNum(st.workYears)} — DAAD bazasidan bu shartsiz dasturlarni tanlang` })[l]) });
      if (am !== undefined && st.age <= am && isV('ageMax.' + st.degree)) reasons.push({ code: 'age_ok', text: tt(l => ({ ru: `Возраст проходит (до ${am})`, en: `Age fits (up to ${am})`, uz: `Yosh mos (${am} gacha)` })[l]) });
      reasons.push({ code: 'country', text: tt(l => ({ ru: `Страны: ${hit.map(c => nm(c, 'ru')).join(', ')}`, en: `Countries: ${hit.map(c => nm(c, 'en')).join(', ')}`, uz: `Davlatlar: ${hit.map(c => nm(c, 'uz')).join(', ')}` })[l]) });
      soft.forEach(s => reasons.push(s));
      if (cyc && cyc.stt && !cyc.aligned) {
        const sm = cyc.start.getUTCMonth();
        reasons.push({ code: 'start_differs', text: tt(l => ({ ru: `Эта программа стартует в ${MONTHS.ru[sm]} (ближайший старт — ${ymOf(cyc.start)}), а вы выбрали начало учёбы ${ymOf(intakeStart)}. Подача на этот старт — до ${iso(when)}`, en: `This programme starts in ${MONTHS.en[sm]} (nearest start — ${ymOf(cyc.start)}), while you chose a study start of ${ymOf(intakeStart)}. Apply for that start by ${iso(when)}`, uz: `Bu dastur ${MONTHS.uz[sm]} oyida boshlanadi (eng yaqin boshlanish — ${ymOf(cyc.start)}), siz esa ${ymOf(intakeStart)} ni tanladingiz. Shu boshlanish uchun ${iso(when)} gacha topshiring` })[l]) });
      }
    }
    if (status === 'passed') {
      const nw = D0(when.getUTCFullYear() + 1, when.getUTCMonth() + 1, when.getUTCDate());
      const ns = cyc.stt ? D0(cyc.start.getUTCFullYear() + 1, cyc.start.getUTCMonth() + 1, 1) : null;
      reasons.unshift({ code: 'deadline_passed', text: tt(l => ({ ru: `Срок набора на старт ${ymOf(cyc.start)} (${iso(when)}) прошёл; следующий набор — примерно ${iso(nw)}${ns ? `, старт ${ymOf(ns)}` : ''}, то есть на поступление на год позже`, en: `The deadline for the ${ymOf(cyc.start)} start (${iso(when)}) has passed; the next round is about ${iso(nw)}${ns ? `, start ${ymOf(ns)}` : ''}, i.e. entry a year later`, uz: `${ymOf(cyc.start)} boshlanishi uchun muddat (${iso(when)}) oʻtib ketgan; keyingi qabul taxminan ${iso(nw)}${ns ? `, boshlanish ${ymOf(ns)}` : ''}, yaʼni bir yil keyingi qabul` })[l]) });
    }
    out.push({ id: g.id, name: g.name, status, countries: hit, degrees: g.degrees, reasons: status === 'ineligible' ? hard : reasons,
      deadline: when ? iso(when) : null, deadlineApprox: !confirmedDeadline, deadlineText: g.dlText, start: cyc ? iso(cyc.start) : null, startAligned: cyc ? cyc.aligned : null,
      covers: g.covers, lang: g.lang, note: g.note, workYears: wy || null, ageMax: am === undefined ? null : am, ageMin: amin || null,
      url: g.url, src: g.src, year: g.year, check: g.check, verified: allVerified, verifiedFields: g.v.slice() });
  });
  const order = { eligible: 0, maybe: 1, passed: 2, ineligible: 3 };
  out.sort((a, b) => order[a.status] - order[b.status] || a.id.localeCompare(b.id));
  return out;
}

// ---------- требования по стране ----------
function buildRequirement(cc, st, today) {
  const r = rowOf(cc);
  const isB = st.degree === 'bachelor';
  const enMin = isB ? r[1] : r[2];
  const loc = D.LOCAL[cc];
  const locReq = loc && loc.req[st.degree];
  const items = [];
  // verified: true — только если пункт подтверждён по официальному источнику (сейчас так отмечена лишь сумма средств для визы); остальное — ориентиры «уточнить»
  const push = it => items.push(Object.assign({ optional: false, check: true, verified: false }, it));

  // язык: английский
  if (enMin !== null) {
    const have = st.ielts;
    let status = 'no', detail;
    if (st.enKind === 'none') detail = T('Английского пока нет — нужен официальный экзамен', 'No English yet — an official exam is needed', 'Ingliz tili hali yoʻq — rasmiy imtihon kerak');
    else if (have >= enMin) {
      status = st.enKind === 'cefr' ? 'unknown' : 'ok';
      detail = st.enKind === 'cefr' ? T('Уровень по CEFR примерно подходит, но нужен официальный сертификат', 'The CEFR level roughly fits, but an official certificate is needed', 'CEFR darajasi taxminan mos, lekin rasmiy sertifikat kerak')
        : tt(l => ({ ru: `Ваш уровень (≈ IELTS ${tNum(have)}) подходит`, en: `Your level (≈ IELTS ${tNum(have)}) fits`, uz: `Darajangiz (≈ IELTS ${tNum(have)}) mos` })[l]);
    } else detail = tt(l => ({ ru: `Не хватает ${tNum(enMin - have)} балла: сейчас ≈ IELTS ${tNum(have)}`, en: `${tNum(enMin - have)} band short: now ≈ IELTS ${tNum(have)}`, uz: `${tNum(enMin - have)} ball yetmaydi: hozir ≈ IELTS ${tNum(have)}` })[l]);
    const tf = D.TOEFL_OF[enMin];
    push({ id: 'english', group: 'language', status, optional: !!locReq,
      title: T('Английский язык', 'English', 'Ingliz tili'),
      need: tt(l => ({ ru: `IELTS Academic ${enMin}${tf ? ` (или TOEFL iBT около ${tf}, Duolingo — по правилам вуза)` : ''}`, en: `IELTS Academic ${enMin}${tf ? ` (or TOEFL iBT about ${tf}; Duolingo per the university)` : ''}`, uz: `IELTS Academic ${enMin}${tf ? ` (yoki TOEFL iBT taxminan ${tf}; Duolingo — oliygoh qoidasiga koʻra)` : ''}` })[l]),
      detail, value: enMin });
  }
  // язык: местный
  if (loc) {
    const re = /goethe|testdaf|dsh|\bb1\b|\bb2\b|\bc1\b|topik|hsk|jlpt|eju|тркi|torfl|trki|delf|tcf|dele|cils|tolc|yös|yos/;
    const yes = re.test(st.certs);
    push({ id: 'local_language', group: 'language', status: yes ? 'ok' : (locReq ? 'no' : 'unknown'), optional: !locReq,
      title: tt(l => ({ ru: `${loc.lang.ru}: экзамен и уровень`, en: `${loc.lang.en}: exam and level`, uz: `${loc.lang.uz}: imtihon va daraja` })[l]),
      need: loc.t, detail: yes ? T('В сертификатах указан подходящий экзамен', 'A suitable exam is listed in your certificates', 'Sertifikatlaringizda mos imtihon bor')
        : locReq ? T('Сертификата нет — этот язык нужен для поступления', 'No certificate — this language is needed to enrol', 'Sertifikat yoʻq — qabul uchun bu til kerak')
          : T('Нужен только для программ на этом языке', 'Needed only for programmes taught in this language', 'Faqat shu tilda oʻqitiladigan dasturlar uchun kerak'),
      value: loc.need[st.degree], level: loc.need[st.degree] });
  }
  // академические экзамены
  if (isB && r[3] === 'rec') {
    const rg = D.SAT_RANGE[cc];
    const bench = rg ? Math.round((rg[0] + rg[1]) / 2 / 50) * 50 : 1200;
    const status = st.sat === null ? 'no' : (st.sat >= bench ? 'ok' : 'no');
    push({ id: 'sat', group: 'exam', status, optional: true, value: bench,
      title: T('SAT (желателен)', 'SAT (recommended)', 'SAT (tavsiya etiladi)'),
      need: tt(l => ({ ru: `SAT: ориентир около ${bench} из 1600; ${D.SAT_BENCH_NOTE.ru}`, en: `SAT: benchmark about ${bench} of 1600; ${D.SAT_BENCH_NOTE.en}`, uz: `SAT: mezon taxminan ${bench} (1600 dan); ${D.SAT_BENCH_NOTE.uz}` })[l]),
      detail: st.sat === null ? T('SAT не сдавали', 'SAT not taken', 'SAT topshirilmagan') : tt(l => ({ ru: `Ваш балл ${st.sat}`, en: `Your score ${st.sat}`, uz: `Balingiz ${st.sat}` })[l]) });
  }
  if (!isB) {
    const biz = D.BUSINESS_FIELDS.includes(st.field);
    if (biz && D.GMAT_COUNTRIES.includes(cc)) push({ id: 'gmat', group: 'exam', optional: true, status: /gmat|gre/.test(st.certs) ? 'ok' : 'no',
      title: T('GMAT или GRE (желателен)', 'GMAT or GRE (recommended)', 'GMAT yoki GRE (tavsiya etiladi)'),
      need: T('Для бизнес-программ многие вузы просят GMAT или GRE (по желанию, усиливает заявку); правило программы — уточнить', 'Many business programmes ask for GMAT or GRE (optional, strengthens the application); the programme rule — check', 'Biznes dasturlarida koʻp oliygohlar GMAT yoki GRE soʻraydi (ixtiyoriy, arizani kuchaytiradi); dastur qoidasi — aniqlang'),
      detail: /gmat|gre/.test(st.certs) ? T('Указан в сертификатах', 'Listed in your certificates', 'Sertifikatlarda koʻrsatilgan') : T('Нет сертификата', 'No certificate', 'Sertifikat yoʻq') });
    else if (!biz && D.GRE_COUNTRIES.includes(cc)) push({ id: 'gre', group: 'exam', optional: true, status: /gre/.test(st.certs) ? 'ok' : 'no',
      title: T('GRE (желателен)', 'GRE (recommended)', 'GRE (tavsiya etiladi)'),
      need: T('Часть американских программ просит GRE, многие сделали его необязательным; правило программы — уточнить', 'Some US programmes ask for GRE, many made it optional; the programme rule — check', 'AQShning ayrim dasturlari GRE soʻraydi, koʻpchiligi uni ixtiyoriy qilgan; dastur qoidasi — aniqlang'),
      detail: /gre/.test(st.certs) ? T('Указан в сертификатах', 'Listed in your certificates', 'Sertifikatlarda koʻrsatilgan') : T('Нет сертификата', 'No certificate', 'Sertifikat yoʻq') });
  }
  if (isB && cc === 'GB' && D.MED_FIELDS.includes(st.field)) push({ id: 'ucat', group: 'exam', status: /ucat/.test(st.certs) ? 'ok' : 'no',
    title: T('UCAT — тест для медицины и стоматологии', 'UCAT — admissions test for medicine and dentistry', 'UCAT — tibbiyot va stomatologiya uchun test'),
    need: T('Нужен почти всем британским вузам на медицине; запись открывается летом. Уточнить для каждого вуза', 'Needed by almost all UK medical schools; registration opens in summer. Check each university', 'Deyarli barcha Britaniya tibbiyot oliygohlari uchun kerak; roʻyxatdan oʻtish yozda ochiladi. Har bir oliygohdan aniqlang'),
    detail: /ucat/.test(st.certs) ? T('Указан в сертификатах', 'Listed in your certificates', 'Sertifikatlarda koʻrsatilgan') : T('Нет результата UCAT', 'No UCAT result', 'UCAT natijasi yoʻq'), url: 'https://www.ucat.ac.uk' });

  // образование
  if (isB) {
    const route = r[4];
    const beyond = ['bachelor2', 'bachelor3', 'bachelor4', 'graduate', 'work'].includes(st.stage);
    const status = beyond ? 'ok' : route === 'direct' ? 'ok' : route === 'check' ? 'unknown' : (st.stage === 'bachelor1' ? 'unknown' : 'no');
    push({ id: 'certificate', group: 'education', status, title: T('Признание аттестата 11 классов', 'Recognition of the 11-year certificate', '11 yillik attestatni tan olish'),
      need: D.ROUTES[route], detail: beyond ? T('У вас уже есть год вузовской учёбы или выше', 'You already have a year of university study or more', 'Sizda allaqachon oliygohda bir yil yoki undan koʻp oʻqish bor')
        : status === 'no' ? T('Нужен подготовительный год — заложен в план', 'A preparatory year is needed — included in the plan', 'Tayyorlov yili kerak — rejaga kiritilgan') : T('Подтвердить у вуза', 'Confirm with the university', 'Oliygohdan tasdiqlang'), route });
  } else {
    const dip = ['bachelor4', 'graduate'].includes(st.stage) ? 'ok' : st.stage === 'work' ? 'unknown' : 'no';
    push({ id: 'diploma', group: 'education', status: dip, title: T('Диплом бакалавра', 'Bachelor’s degree', 'Bakalavr diplomi'),
      need: T('Нужен диплом бакалавра (или справка о скором выпуске) с оценками', 'A bachelor’s diploma (or a graduation-soon letter) with grades is needed', 'Bakalavr diplomi (yoki tez orada bitirish haqida maʼlumotnoma) baholar bilan kerak'),
      detail: dip === 'ok' ? T('Есть или скоро будет', 'You have it or will soon', 'Bor yoki tez orada boʻladi') : dip === 'unknown' ? T('Подтвердите, что диплом бакалавра есть', 'Please confirm you have a bachelor’s diploma', 'Bakalavr diplomingiz borligini tasdiqlang') : T('Пока нет: сначала закончите бакалавриат', 'Not yet: finish the bachelor’s first', 'Hozircha yoʻq: avval bakalavriatni tugating') });
  }
  // средний балл
  const gp = D.GPA[cc];
  if (gp) {
    const status = st.gpa5 >= gp[1] ? 'ok' : st.gpa5 >= gp[0] ? 'unknown' : 'no';
    push({ id: 'gpa', group: 'grades', status, value: gp[0], title: T('Средний балл', 'Grade average', 'Oʻrtacha ball'),
      need: tt(l => ({ ru: `Вузы страны в нашей базе: от ${gp[0]} до ${gp[1]} (медиана) из 5; пороги у вузов свои`, en: `Universities of this country in our base: from ${gp[0]} to ${gp[1]} (median) out of 5; thresholds differ`, uz: `Bazamizdagi davlat oliygohlari: 5 dan ${gp[0]} dan ${gp[1]} gacha (mediana); chegaralar har xil` })[l]),
      detail: tt(l => ({ ru: `Ваш балл ${st.gpa5} из 5`, en: `Your score ${st.gpa5} out of 5`, uz: `Balingiz 5 dan ${st.gpa5}` })[l]) });
  }
  // документы
  const docs = [];
  if (isB) docs.push('cert'); else docs.push('diploma');
  docs.push('translation');
  if (r[7]) docs.push('apostille');
  docs.push('passport', 'langcert');
  if (r[5]) docs.push('essay');
  if (r[6] || !isB) docs.push('recs');
  if (!isB) docs.push('cv');
  if (!isB && st.grant !== 'no') docs.push('workref');
  if (D.PORTFOLIO_FIELDS.includes(st.field)) docs.push('portfolio');
  docs.push('finance');
  if (r[8]) docs.push('medical');
  push({ id: 'docs', group: 'docs', status: 'unknown', title: T('Документы', 'Documents', 'Hujjatlar'),
    need: T('Подготовьте полный пакет; делайте заранее, перевод и апостиль занимают недели', 'Prepare the full set; do it in advance — translation and apostille take weeks', 'Toʻliq paketni tayyorlang; oldindan qiling — tarjima va apostil haftalar oladi'),
    detail: T('Список ниже; мы не знаем, что у вас уже готово', 'See the list below; we do not know what you already have', 'Roʻyxat pastda; nima tayyorligini bilmaymiz'), list: docs.map(d => ({ id: d, text: D.DOCS[d] })) });
  // сроки подачи
  const dlo = deadlineOf(cc, st.degree, st.intakeKind, st.intakeYear);
  const dlPassed = dlo.date < today;
  push({ id: 'deadline', group: 'dates', status: dlPassed ? 'no' : 'ok', date: iso(dlo.date),
    title: T('Срок подачи заявки', 'Application deadline', 'Ariza topshirish muddati'),
    need: tt(l => ({ ru: `Ориентир: до ${iso(dlo.date)}. ${(D.DL_NOTE[cc] || { ru: 'Точную дату уточнить на сайте вуза.' }).ru}${dlo.fallback ? ' В феврале набора в этой стране нет — взят сентябрьский.' : ''}`, en: `Benchmark: by ${iso(dlo.date)}. ${(D.DL_NOTE[cc] || { en: 'Check the exact date on the university website.' }).en}${dlo.fallback ? ' No February intake in this country — the September one is used.' : ''}`, uz: `Mezon: ${iso(dlo.date)} gacha. ${(D.DL_NOTE[cc] || { uz: 'Aniq sanani oliygoh saytida aniqlang.' }).uz}${dlo.fallback ? ' Bu davlatda fevral qabuli yoʻq — sentabr qabuli olindi.' : ''}` })[l]),
    detail: dlPassed ? T('Срок для выбранного начала учёбы уже прошёл', 'The deadline for your chosen start has already passed', 'Tanlangan boshlanish uchun muddat oʻtib ketgan') : T('Срок ещё впереди', 'The deadline is still ahead', 'Muddat hali oldinda') });
  // деньги
  const c = D.COST[cc];
  if (c) push({ id: 'cost', group: 'money', status: 'unknown', title: T('Стоимость', 'Cost', 'Narx'),
    need: tt(l => ({ ru: `Обучение: примерно $${c[0]}–${c[1]} в год; жизнь: $${c[2]}–${c[3]} в месяц (ориентир, без грантов)`, en: `Tuition: about $${c[0]}–${c[1]} a year; living: $${c[2]}–${c[3]} a month (benchmark, before grants)`, uz: `Oʻqish: yiliga taxminan $${c[0]}–${c[1]}; yashash: oyiga $${c[2]}–${c[3]} (mezon, grantlarsiz)` })[l]),
    detail: T('Сверьте с бюджетом семьи и грантами', 'Compare with the family budget and grants', 'Oila byudjeti va grantlar bilan solishtiring'), tuition: [c[0], c[1]], living: [c[2], c[3]] });
  // виза и подтверждение средств
  const vk = r[11];
  const v = vk ? D.VISA[vk] : null;
  let visa = null;
  if (v) {
    const vdocs = v.exempt ? [v.adm, D.VD.passport] : [v.adm, D.VD.passport, D.VD.photo, D.VD.form];
    if (v.funds) vdocs.push(D.VD.funds);
    if (v.needs.insurance) vdocs.push(D.VD.insurance);
    if (v.needs.medical) vdocs.push(D.VD.medical);
    if (v.needs.police) vdocs.push(D.VD.police);
    if (v.needs.housing) vdocs.push(D.VD.housing);
    if (v.where === D.WHERE.online_vac) vdocs.push(D.VD.biometrics);
    if (!v.exempt) vdocs.push(D.VD.fee);
    visa = { cc, key: vk, type: v.type, where: v.where, docs: vdocs, funds: v.funds ? v.funds.text : null, fundsUsd: v.funds ? v.funds.usd : null,
      procWeeks: v.proc, startBeforeWeeks: v.before, fee: v.exempt ? null : v.fee, exempt: !!v.exempt, url: v.url, src: v.src, year: v.year, check: v.check,
      verified: v.verified, verifiedFields: v.verifiedFields.slice() };
    if (v.funds) push({ id: 'funds', group: 'money', status: 'unknown', title: T('Подтверждение средств для визы', 'Proof of funds for the visa', 'Viza uchun mablagʻ tasdigʻi'),
      need: v.funds.text, detail: v.verifiedFields.includes('funds') ? T('Сумма взята с официального сайта; срок «заморозки» и актуальность проверьте за 2–3 месяца до подачи', 'The amount is from the official site; check the holding period and that it is current 2–3 months before applying', 'Summa rasmiy saytdan olingan; pul necha vaqt hisobda turishi va dolzarbligini topshirishdan 2–3 oy oldin tekshiring')
        : T('Сумму и срок «заморозки» денег уточнить за 2–3 месяца до подачи на визу', 'Check the amount and how long the money must be held 2–3 months before applying', 'Summa va pul necha vaqt hisobda turishini viza topshirishdan 2–3 oy oldin aniqlang'),
      usd: v.funds.usd, verified: v.verifiedFields.includes('funds'), check: !v.verifiedFields.includes('funds'), src: v.src, year: v.year });
  }
  return { cc, name: D.NAMES[cc], intake: iso(startOf(cc, dlo.kind, st.intakeYear)), applyDeadline: iso(dlo.date), items, visa, src: D.SRC[cc], year: 2026, check: true, verified: false };
}

// ---------- пробелы ----------
function levelNum(s) { const m = /[ABC][12]/.exec(s || ''); return m ? m[0] : null; }
function buildGaps(st, reqs, hoursPerWeek) {
  const gaps = [];
  const hrs = h => Math.ceil(h / 5) * 5;
  const weeksOf = h => Math.max(1, Math.ceil(h / hoursPerWeek));
  // английский
  const tgts = reqs.map(rq => rq.items.find(i => i.id === 'english' && !i.optional)).filter(Boolean);
  const optTg = reqs.map(rq => rq.items.find(i => i.id === 'english')).filter(Boolean);
  void optTg;
  const targetItems = tgts;
  if (targetItems.length) {
    const target = Math.max(...targetItems.map(i => i.value));
    const from = st.enKind === 'none' ? NO_ENGLISH_IELTS : st.ielts;
    const certified = ['ielts', 'toefl', 'duolingo'].includes(st.enKind);
    if (!(certified && from >= target)) {
      const bands = Math.max(0, target - from);
      const h = hrs(Math.max(bands * D.PREP.ielts.hoursPerBand, bands > 0 ? 0 : 20, 20));
      const w = Math.max(D.PREP.ielts.minWeeks, weeksOf(h));
      const fromTxt = st.enKind === 'none' ? T('без английского (допущение: ≈ IELTS 3.0)', 'no English (assumption: ≈ IELTS 3.0)', 'ingliz tilisiz (taxmin: ≈ IELTS 3.0)')
        : tt(l => ({ ru: `сейчас ≈ IELTS ${tNum(from)}${certified ? '' : ' (без официального сертификата)'}`, en: `now ≈ IELTS ${tNum(from)}${certified ? '' : ' (no official certificate)'}`, uz: `hozir ≈ IELTS ${tNum(from)}${certified ? '' : ' (rasmiy sertifikatsiz)'}` })[l]);
      gaps.push({ id: 'english', skill: T('Английский (IELTS)', 'English (IELTS)', 'Ingliz tili (IELTS)'), from: fromTxt, to: `IELTS ${target}`, target,
        hours: h, weeks: w, hoursPerWeek, optional: false, check: true, note: D.PREP.ielts.note, src: D.PREP.ielts.src });
    }
  }
  // местный язык, если обязателен
  const locReqs = reqs.filter(rq => rq.items.some(i => i.id === 'local_language' && i.status === 'no' && !i.optional));
  const done = new Set();
  locReqs.forEach(rq => {
    const loc = D.LOCAL[rq.cc];
    const key = loc.key || rq.cc;
    if (done.has(key)) return; done.add(key);
    const lvl = levelNum(loc.need[st.degree]);
    let h = null, w = null, note = D.PREP.otherLang.note, src = [];
    let hoursRange = null;
    if (loc.key === 'german' && lvl && D.PREP.german.units[lvl]) {
      const u = D.PREP.german.units[lvl]; // диапазон уроков по 45 минут; в плане берём верхнюю границу
      hoursRange = [hrs(u[0] * D.PREP.german.unitMin / 60), hrs(u[1] * D.PREP.german.unitMin / 60)];
      h = hoursRange[1]; w = weeksOf(h); note = D.PREP.german.note; src = D.PREP.german.src;
    }
    gaps.push({ id: 'local_' + key, skill: loc.lang, from: T('с нуля (допущение)', 'from scratch (assumption)', 'noldan (taxmin)'), to: loc.need[st.degree], target: lvl,
      hours: h, hoursRange, weeks: w, hoursPerWeek, optional: false, check: true, note, src });
  });
  // SAT
  const sats = reqs.map(rq => rq.items.find(i => i.id === 'sat')).filter(Boolean);
  if (sats.length) {
    const target = Math.max(...sats.map(i => i.value));
    const from = st.sat === null ? D.PREP.sat.baseline : st.sat;
    if (from < target) {
      const h = hrs(Math.max(D.PREP.sat.minHours, ((target - from) / D.PREP.sat.pointsPerGain) * D.PREP.sat.hoursPerGain));
      gaps.push({ id: 'sat', skill: T('SAT', 'SAT', 'SAT'), from: st.sat === null ? T('не сдавали (допущение: ≈ 1000)', 'not taken (assumption: ≈ 1000)', 'topshirilmagan (taxmin: ≈ 1000)') : T(`SAT ${st.sat}`, `SAT ${st.sat}`, `SAT ${st.sat}`), to: `SAT ${target}`, target,
        hours: h, weeks: Math.max(D.PREP.sat.minWeeks, weeksOf(h)), hoursPerWeek, optional: true, check: true, note: D.PREP.sat.note, src: D.PREP.sat.src });
    }
  }
  // UCAT
  if (reqs.some(rq => rq.items.some(i => i.id === 'ucat' && i.status === 'no'))) gaps.push({ id: 'ucat', skill: T('UCAT', 'UCAT', 'UCAT'), from: T('нет результата', 'no result', 'natija yoʻq'), to: 'UCAT',
    target: null, hours: null, weeks: null, hoursPerWeek, optional: false, check: true, note: T('Норму часов не нашли — смотрите официальные материалы ucat.ac.uk и сроки записи.', 'We found no hours norm — see the official materials on ucat.ac.uk and the booking dates.', 'Soat normasini topmadik — ucat.ac.uk dagi rasmiy materiallar va yozilish sanalarini koʻring.'), src: ['https://www.ucat.ac.uk'] });
  // документы, письмо
  gaps.push({ id: 'documents', skill: T('Документы: перевод, апостиль, справки', 'Documents: translation, apostille, certificates', 'Hujjatlar: tarjima, apostil, maʼlumotnomalar'), from: T('не готовы (допущение)', 'not ready (assumption)', 'tayyor emas (taxmin)'), to: T('полный пакет', 'full set', 'toʻliq paket'),
    target: null, hours: null, weeks: D.PREP.docs.weeks[1], hoursPerWeek: null, optional: false, check: true, note: D.PREP.docs.note, src: D.PREP.docs.src, parallel: true });
  if (reqs.some(rq => rq.items.find(i => i.id === 'docs').list.some(d => d.id === 'essay')) || st.degree === 'master') gaps.push({ id: 'letter', skill: T('Мотивационное письмо и рекомендации', 'Motivation letter and recommendations', 'Motivatsion xat va tavsiyalar'),
    from: T('не написано (допущение)', 'not written (assumption)', 'yozilmagan (taxmin)'), to: T('готово 2–3 черновика и 2 рекомендации', '2–3 drafts and 2 recommendations ready', '2–3 qoralama va 2 tavsiya tayyor'), target: null,
    hours: null, weeks: D.PREP.letter.weeks[1], hoursPerWeek: null, optional: false, check: true, note: D.PREP.letter.note, src: D.PREP.letter.src, parallel: true });
  if (D.PORTFOLIO_FIELDS.includes(st.field)) gaps.push({ id: 'portfolio', skill: T('Портфолио', 'Portfolio', 'Portfolyo'), from: T('не собрано (допущение)', 'not assembled (assumption)', 'yigʻilmagan (taxmin)'), to: T('портфолио по требованиям вуза', 'portfolio per university requirements', 'oliygoh talabiga muvofiq portfolyo'),
    target: null, hours: null, weeks: 8, hoursPerWeek: null, optional: false, check: true, note: T('Срок — наше допущение; требования к портфолио у каждого вуза свои.', 'The duration is our assumption; portfolio requirements differ per university.', 'Muddat — bizning taxmin; portfolyo talablari har bir oliygohda boshqacha.'), src: [], parallel: true });
  return gaps;
}

// ---------- сборка ----------
function buildRoadmap(input, now = new Date()) {
  if (!(now instanceof Date) || isNaN(now)) throw bad('now');
  // «сегодня» — по Ташкенту (UTC+5), а не по UTC: после 19:00 UTC в Ташкенте уже следующий день
  const tk = new Date(now.getTime() + 5 * 36e5);
  const today = D0(tk.getUTCFullYear(), tk.getUTCMonth() + 1, tk.getUTCDate());
  const st = normalize(input, today);
  const reqs = st.countries.map(cc => buildRequirement(cc, st, today));
  const intakeDates = reqs.map(rq => new Date(rq.intake + 'T00:00:00Z'));
  const intakeStartMin = intakeDates.reduce(minD);
  const intakeStartMax = intakeDates.reduce(maxD);
  const warnings = [];
  const warn = (code, text, extra) => warnings.push(Object.assign({ code, severity: 'warn', text }, extra || {}));
  const info = (code, text) => warnings.push({ code, severity: 'info', text });

  // ограничения по этапу
  if (st.degree === 'master' && !['bachelor4', 'graduate', 'work'].includes(st.stage)) warn('master_without_bachelor', T('Для магистратуры нужен диплом бакалавра: сначала закончите бакалавриат, а карта рассчитана на подачу в указанный срок', 'A master’s needs a bachelor’s degree: finish it first; this map assumes you apply by the chosen date', 'Magistratura uchun bakalavr diplomi kerak: avval uni tugating; xarita tanlangan muddatda topshirishni nazarda tutadi'));
  if (st.degree === 'bachelor' && ['school9', 'school10', 'school11'].includes(st.stage)) {
    const left = { school9: 2, school10: 1, school11: 0 }[st.stage];
    const yearEnd = today.getUTCMonth() + 1 >= 9 ? today.getUTCFullYear() + 1 : today.getUTCFullYear();
    const cert = D0(yearEnd + left, 6, 30);
    if (cert > intakeStartMin) warn('cert_after_intake', tt(l => ({ ru: `Аттестат вы получите примерно ${iso(cert)} — позже начала учёбы (${iso(intakeStartMin)}). Выберите поступление на год-два позже`, en: `You get the certificate around ${iso(cert)} — after the start of studies (${iso(intakeStartMin)}). Choose entry a year or two later`, uz: `Attestatni taxminan ${iso(cert)} da olasiz — oʻqish boshlanishidan (${iso(intakeStartMin)}) keyin. Bir-ikki yil keyingi qabulni tanlang` })[l]));
  }
  if (st.countries.includes('UZ')) info('uz_home', T('Узбекистан — не обучение за рубежом: виза и гранты по нему не считаются', 'Uzbekistan is not study abroad: visa and grants are not counted for it', 'Oʻzbekiston — chet elda oʻqish emas: u uchun viza va grantlar hisoblanmaydi'));

  // сроки подачи
  const applyDls = reqs.map(rq => ({ cc: rq.cc, date: new Date(rq.applyDeadline + 'T00:00:00Z') }));
  const future = applyDls.filter(x => x.date >= addD(today, 14));
  const nextYearTxt = iso(D0(st.intakeYear + 1, st.intakeKind === 'sep' ? 9 : 2, 1)).slice(0, 7);
  applyDls.filter(x => x.date < today).forEach(x => warn('deadline_passed', tt(l => ({ ru: `Срок подачи в ${nm(x.cc, 'ru')} (${iso(x.date)}) уже прошёл — реальнее следующий год (${nextYearTxt})`, en: `The ${nm(x.cc, 'en')} deadline (${iso(x.date)}) has passed — next year is more realistic (${nextYearTxt})`, uz: `${nm(x.cc, 'uz')} ga topshirish muddati (${iso(x.date)}) oʻtib ketgan — keyingi yil (${nextYearTxt}) real` })[l]), { cc: x.cc, suggestedIntake: nextYearTxt }));
  const minApplyRaw = applyDls.map(x => x.date).reduce(minD);
  let minApply = future.length ? future.map(x => x.date).reduce(minD) : addD(today, 14);
  if (!future.length) warn('intake_too_soon', tt(l => ({ ru: `До начала учёбы слишком мало времени: сроки подачи во все выбранные страны уже прошли или наступят меньше чем через 2 недели. Реальнее поступление ${nextYearTxt}`, en: `Too little time before the start: the deadlines in all selected countries have passed or are less than 2 weeks away. Entry in ${nextYearTxt} is more realistic`, uz: `Oʻqish boshlanishigacha vaqt juda kam: tanlangan barcha davlatlarda topshirish muddati oʻtgan yoki 2 haftadan kam qolgan. ${nextYearTxt} da qabul real` })[l]), { suggestedIntake: nextYearTxt });

  // гранты
  const allGrants = evalGrants(st, today, cc => new Date(reqs.find(r => r.cc === cc).intake + 'T00:00:00Z'));
  const grants = st.grant === 'no' ? [] : allGrants;
  const eligible = grants.filter(g => g.status === 'eligible');
  const maybeGrants = grants.filter(g => g.status === 'maybe');
  if (st.grant === 'need' && !eligible.length && !maybeGrants.length) warn('no_grant', T('Подходящих грантов под ваши данные нет или срок набора прошёл: без гранта нужен бюджет на обучение и жизнь (см. «Стоимость»)', 'No grants fit your data, or the call has passed: without a grant you need a budget for tuition and living (see “Cost”)', 'Maʼlumotlaringizga mos grant yoʻq yoki qabul muddati oʻtgan: grantsiz oʻqish va yashash byudjeti kerak («Narx» boʻlimiga qarang)'));

  // пробелы
  const gaps = buildGaps(st, reqs, st.hours);
  const seq = gaps.filter(g => !g.parallel && g.weeks);
  const seqWeeks = seq.filter(g => !g.optional).reduce((s, g) => s + g.weeks, 0);
  const testBy = maxD(addD(minApply, -21), addD(today, 14));
  const weeksToTest = Math.max(0, Math.floor(daysBetween(today, testBy) / 7));
  if (seqWeeks > weeksToTest) {
    warn('prep_too_short', tt(l => ({ ru: `На подготовку нужно около ${seqWeeks} нед. при ${st.hours} ч в неделю, а до экзамена перед подачей остаётся около ${weeksToTest}. Увеличьте часы в неделю или выберите поступление ${nextYearTxt}`, en: `Preparation needs about ${seqWeeks} weeks at ${st.hours} h a week, but about ${weeksToTest} remain before the exam ahead of applying. Add hours per week or choose entry in ${nextYearTxt}`, uz: `Tayyorgarlik haftasiga ${st.hours} soatda taxminan ${seqWeeks} hafta talab qiladi, topshirishdan oldingi imtihongacha esa taxminan ${weeksToTest} hafta qoladi. Haftalik soatni oshiring yoki ${nextYearTxt} qabulini tanlang` })[l]), { neededWeeks: seqWeeks, availableWeeks: weeksToTest, suggestedIntake: nextYearTxt });
  }
  const visas = reqs.map(rq => rq.visa).filter(Boolean);
  const before = visas.length ? Math.max(...visas.map(v => v.startBeforeWeeks)) : 0;
  const visaProcMax = visas.length ? Math.max(...visas.map(v => v.procWeeks[1])) : 0;
  const totalNeedDays = (seqWeeks + 4) * 7 + 21 + before * 7;
  if (daysBetween(today, intakeStartMin) < totalNeedDays && future.length) warn('intake_tight', tt(l => ({ ru: `До начала учёбы ${Math.floor(daysBetween(today, intakeStartMin) / 7)} нед., а подготовка, подача и виза вместе занимают около ${Math.ceil(totalNeedDays / 7)} нед. — график очень плотный, реальнее следующий год (${nextYearTxt})`, en: `${Math.floor(daysBetween(today, intakeStartMin) / 7)} weeks remain before the start, while preparation, applying and the visa take about ${Math.ceil(totalNeedDays / 7)} weeks together — very tight; next year (${nextYearTxt}) is more realistic`, uz: `Oʻqish boshlanishigacha ${Math.floor(daysBetween(today, intakeStartMin) / 7)} hafta, tayyorgarlik, topshirish va viza esa birgalikda taxminan ${Math.ceil(totalNeedDays / 7)} hafta — juda zich, keyingi yil (${nextYearTxt}) real` })[l]), { suggestedIntake: nextYearTxt });
  if (st.hours < 5 && gaps.some(g => g.hours && g.hours >= 200)) warn('hours_low', T('Мало часов в неделю для большого объёма подготовки: при 2–4 часах срок вырастает в разы', 'Few hours a week for a large amount of preparation: at 2–4 hours the timeline grows many times over', 'Katta tayyorgarlik uchun haftasiga soat kam: 2–4 soatda muddat bir necha barobar oshadi'));
  if (reqs.some(rq => rq.items.some(i => i.id === 'certificate' && i.status === 'no'))) info('prep_year', T('В части стран после 11 классов нужен подготовительный год — он удлиняет путь на год; его стоимость и сроки уточняйте у вуза', 'In some countries a preparatory year is needed after grade 11 — it adds a year; ask the university for cost and dates', 'Ayrim davlatlarda 11-sinfdan keyin tayyorlov yili kerak — yoʻl bir yilga uzayadi; narx va muddatni oliygohdan soʻrang'));
  info('data_check', T('Цифры в карте — ориентиры 2026 года из открытых официальных источников; всё, что отмечено «уточнить», проверяйте на сайте вуза или программы', 'Figures in the map are 2026 benchmarks from open official sources; anything marked “check” should be confirmed on the university or programme site', 'Xaritadagi raqamlar — ochiq rasmiy manbalardan 2026-yil mezonlari; «aniqlang» deb belgilangan hamma narsani oliygoh yoki dastur saytida tekshiring'));

  // ---------- этапы ----------
  const stages = [];
  const clamp = (a, b) => { const A = maxD(a, today); const B = maxD(b, A); return [A, B]; };
  const addStage = (key, title, a, b, tasks) => {
    const [A, B] = clamp(a, b);
    stages.push({ key, title, from: iso(A), to: iso(B), tasks: tasks.map(t => { const o = Object.assign({ done: false }, t); if (o.due && o.due < iso(A)) o.due = iso(A); if (!o.link) delete o.link; if (!o.due) delete o.due; return o; }) });
  };
  const cn = l => st.countries.map(c => nm(c, l)).join(', ');

  addStage('research', T('Выбор вузов и проверка требований', 'Choose universities and check requirements', 'Oliygohlarni tanlash va talablarni tekshirish'), today, addD(today, 14), [
    { title: T('Выберите по 2–3 вуза в каждой стране', 'Pick 2–3 universities in each country', 'Har bir davlatda 2–3 ta oliygoh tanlang'), detail: tt(l => ({ ru: `Страны: ${cn('ru')}. Используйте рекомендации сайта по направлению`, en: `Countries: ${cn('en')}. Use the site’s recommendations for your field`, uz: `Davlatlar: ${cn('uz')}. Yoʻnalishingiz boʻyicha sayt tavsiyalaridan foydalaning` })[l]) },
    { title: T('Сверьте требования с официальными сайтами вузов', 'Check requirements on the official university websites', 'Talablarni oliygohlarning rasmiy saytlarida tekshiring'), detail: T('Всё, что в разделе «Требования» отмечено «уточнить», подтвердите на сайте', 'Anything marked “check” in the Requirements section — confirm on the site', '«Talablar» boʻlimida «aniqlang» deb belgilangan hamma narsani saytda tasdiqlang'), link: reqs[0].src },
    { title: T('Составьте бюджет: обучение + жизнь + виза', 'Make a budget: tuition + living + visa', 'Byudjet tuzing: oʻqish + yashash + viza'), detail: T('Цифры по странам — в разделе «Стоимость»', 'Country figures are in the Cost section', 'Davlatlar boʻyicha raqamlar «Narx» boʻlimida') },
  ]);

  // язык и экзамены — последовательно
  let cursor = today;
  gaps.filter(g => !g.parallel).forEach(g => {
    const w = g.weeks;
    if (!w) {
      addStage('prep_' + g.id, tt(l => ({ ru: `Подготовка: ${g.skill.ru}`, en: `Preparation: ${g.skill.en}`, uz: `Tayyorgarlik: ${g.skill.uz}` })[l]), cursor, minD(addD(cursor, 56), testBy), [
        { title: tt(l => ({ ru: `${g.skill.ru}: найдите курс или материалы`, en: `${g.skill.en}: find a course or materials`, uz: `${g.skill.uz}: kurs yoki materiallarni toping` })[l]), detail: g.note, link: g.src[0] }]);
      return;
    }
    const endRaw = addD(cursor, w * 7);
    const to = minD(endRaw, testBy);
    if (g.optional && endRaw > testBy) { warn('optional_skipped', tt(l => ({ ru: `${g.skill.ru} (по желанию) не вписывается в сроки — пропустите или сдавайте позже`, en: `${g.skill.en} (optional) does not fit the timeline — skip it or take it later`, uz: `${g.skill.uz} (ixtiyoriy) muddatga sigʻmaydi — oʻtkazib yuboring yoki keyinroq topshiring` })[l])); return; }
    addStage('prep_' + g.id, tt(l => ({ ru: `Подготовка: ${g.skill.ru}${g.optional ? ' (по желанию)' : ''}`, en: `Preparation: ${g.skill.en}${g.optional ? ' (optional)' : ''}`, uz: `Tayyorgarlik: ${g.skill.uz}${g.optional ? ' (ixtiyoriy)' : ''}` })[l]), cursor, to, [
      { title: tt(l => ({ ru: `Дойти с «${typeof g.from === 'string' ? g.from : g.from.ru}» до «${g.to}»`, en: `Go from “${typeof g.from === 'string' ? g.from : g.from.en}” to “${g.to}”`, uz: `«${typeof g.from === 'string' ? g.from : g.from.uz}» dan «${g.to}» gacha` })[l]),
        detail: tt(l => { const hh = g.hoursRange ? `${g.hoursRange[0]}–${g.hoursRange[1]}` : g.hours; return ({ ru: `Около ${hh} ч всего${g.hoursRange ? ' (в плане — верхняя граница)' : ''}: ${g.hoursPerWeek} ч в неделю ≈ ${w} нед. ${g.note.ru}`, en: `About ${hh} h in total${g.hoursRange ? ' (the plan uses the upper end)' : ''}: ${g.hoursPerWeek} h a week ≈ ${w} weeks. ${g.note.en}`, uz: `Jami taxminan ${hh} soat${g.hoursRange ? ' (rejada yuqori chegara)' : ''}: haftasiga ${g.hoursPerWeek} soat ≈ ${w} hafta. ${g.note.uz}` })[l]; }), link: g.src[0] },
      { title: T('Пробный тест каждые 2 недели', 'A mock test every 2 weeks', 'Har 2 haftada sinov testi'), detail: T('Следите за ростом балла и корректируйте нагрузку', 'Track your score and adjust the load', 'Ballingizni kuzating va yukni moslang') },
      { title: tt(l => ({ ru: `Запишитесь на официальный экзамен: результат нужен до ${iso(testBy)}`, en: `Book the official exam: the result is needed by ${iso(testBy)}`, uz: `Rasmiy imtihonga yoziling: natija ${iso(testBy)} gacha kerak` })[l]), detail: g.id === 'english' ? D.PREP.ielts.note : g.note, link: g.id === 'english' ? D.EXAMS.ielts.url : g.id === 'sat' ? D.EXAMS.sat.url : g.src[0] },
    ]);
    cursor = to;
  });

  // документы
  const docsWeeks = D.PREP.docs.weeks[1];
  const docsFrom = maxD(today, addD(minApply, -(docsWeeks * 7 + 14 + 14)));
  const docsTo = addD(minApply, -14);
  const docsTasks = [
    { title: T('Заказать нотариальный перевод и апостиль', 'Order the notarised translation and apostille', 'Notarial tarjima va apostilga buyurtma bering'), detail: D.PREP.docs.note, due: iso(addD(docsFrom, 7)), link: 'https://www.adliya.uz' },
  ];
  const needEssay = reqs.some(rq => rq.items.find(i => i.id === 'docs').list.some(d => d.id === 'essay')) || st.degree === 'master';
  if (needEssay) {
    docsTasks.push({ title: T('Написать мотивационное письмо (2–3 черновика)', 'Write the motivation letter (2–3 drafts)', 'Motivatsion xat yozing (2–3 qoralama)'), detail: D.PREP.letter.note, due: iso(addD(docsTo, -7)) });
    docsTasks.push({ title: T('Попросить две рекомендации', 'Ask for two recommendation letters', 'Ikki tavsiya xatini soʻrang'), detail: T('Дайте рекомендателям минимум 4 недели', 'Give referees at least 4 weeks', 'Tavsiyachilarga kamida 4 hafta bering'), due: iso(maxD(docsFrom, addD(docsTo, -28))) });
  }
  if (D.PORTFOLIO_FIELDS.includes(st.field)) docsTasks.push({ title: T('Собрать портфолио по требованиям вуза', 'Assemble the portfolio per university requirements', 'Portfolyoni oliygoh talablariga muvofiq yigʻing'), detail: T('Требования к форме и объёму у каждого вуза свои', 'Format and size requirements differ per university', 'Shakl va hajm talablari har bir oliygohda boshqacha') });
  docsTasks.push({ title: T('Подготовить подтверждение финансов', 'Prepare proof of funds', 'Moliyaviy taʼminot tasdigʻini tayyorlang'), detail: T('Выписка со счёта или письмо спонсора', 'Bank statement or a sponsor’s letter', 'Bank hisobi yoki homiy xati') });
  addStage('documents', T('Документы', 'Documents', 'Hujjatlar'), docsFrom, docsTo, docsTasks);

  // подача
  const applyTasks = reqs.filter(rq => new Date(rq.applyDeadline + 'T00:00:00Z') >= today).map(rq => {
    const dl = new Date(rq.applyDeadline + 'T00:00:00Z');
    return { title: tt(l => ({ ru: `Подать заявку: ${nm(rq.cc, 'ru')} (до ${iso(dl)})`, en: `Apply: ${nm(rq.cc, 'en')} (by ${iso(dl)})`, uz: `Ariza topshirish: ${nm(rq.cc, 'uz')} (${iso(dl)} gacha)` })[l]),
      detail: (D.DL_NOTE[rq.cc] || T('Точную дату уточнить на сайте вуза', 'Check the exact date on the university website', 'Aniq sanani oliygoh saytida aniqlang')), due: iso(dl), link: rq.src };
  });
  if (!applyTasks.length) applyTasks.push({ title: T('Все сроки этого года прошли — подавайте в следующем наборе', 'All deadlines for this year have passed — apply in the next intake', 'Bu yilgi barcha muddatlar oʻtgan — keyingi qabulda topshiring'), detail: T('Используйте время на подготовку: язык, документы, гранты', 'Use the time to prepare: language, documents, grants', 'Vaqtdan tayyorgarlikka foydalaning: til, hujjatlar, grantlar') });
  addStage('apply', T('Подача заявок', 'Applications', 'Arizalar topshirish'), addD(minApply, -28), reqs.map(rq => new Date(rq.applyDeadline + 'T00:00:00Z')).filter(d => d >= today).reduce(maxD, minApply), applyTasks);

  // гранты
  const grantList = eligible.concat(maybeGrants);
  if (grantList.length) {
    const dls = grantList.filter(g => g.deadline).map(g => new Date(g.deadline + 'T00:00:00Z'));
    const gFrom = dls.length ? addD(dls.reduce(minD), -56) : today;
    addStage('grants', T('Гранты', 'Grants', 'Grantlar'), gFrom, dls.length ? dls.reduce(maxD) : addD(today, 60), grantList.map(g => ({
      title: tt(l => ({ ru: `Подать на грант: ${g.name.ru}${g.deadline ? ` (${g.deadlineApprox ? 'примерно ' : ''}до ${g.deadline})` : ''}`, en: `Apply for the grant: ${g.name.en}${g.deadline ? ` (${g.deadlineApprox ? 'about ' : ''}by ${g.deadline})` : ''}`, uz: `Grantga ariza: ${g.name.uz}${g.deadline ? ` (${g.deadlineApprox ? 'taxminan ' : ''}${g.deadline} gacha)` : ''}` })[l]),
      detail: g.deadlineText ? tt(l => g.deadlineText[l] + '. ' + g.note[l]) : g.note, due: g.deadline || undefined, link: g.url })));
  }

  // ожидание, виза, приезд
  const latestApply = reqs.map(rq => new Date(rq.applyDeadline + 'T00:00:00Z')).reduce(maxD);
  const visaStartRaw = addD(intakeStartMin, -before * 7);
  const visaTo = addD(intakeStartMin, -14);
  const visaFrom = minD(maxD(visaStartRaw, addD(latestApply, 14)), visaTo);
  if (visas.length) {
    if (visaStartRaw < addD(latestApply, 14)) warn('visa_tight', T('Визу придётся начинать сразу после ответа вуза — запас по времени мал', 'You will have to start the visa right after the university’s reply — little time in reserve', 'Vizani oliygoh javobidan darhol keyin boshlashga toʻgʻri keladi — vaqt zaxirasi kam'));
    addStage('wait', T('Ожидание ответа вузов', 'Waiting for replies', 'Oliygoh javobini kutish'), latestApply, visaFrom, [
      { title: T('Следите за почтой и кабинетом вуза', 'Watch your email and the university portal', 'Pochta va oliygoh kabinetini kuzating'), detail: T('Вузы могут просить допдокументы или собеседование', 'Universities may ask for extra documents or an interview', 'Oliygohlar qoʻshimcha hujjat yoki suhbat soʻrashi mumkin') },
      { title: T('Подтвердите место (депозит), когда получите предложение', 'Confirm your place (deposit) when you get an offer', 'Taklif olgach joyni tasdiqlang (depozit)'), detail: T('Депозит и срок ответа указаны в письме о зачислении', 'The deposit and reply date are in the offer letter', 'Depozit va javob muddati qabul xatida') },
    ]);
    addStage('visa', T('Студенческая виза', 'Student visa', 'Talaba vizasi'), visaFrom, visaTo, visas.flatMap(v => {
      const cc = v.cc;
      const ws = `${v.procWeeks[0]}–${v.procWeeks[1]}`;
      if (v.exempt) return [
        { title: tt(l => ({ ru: `${nm(cc, 'ru')}: ${v.type.ru}`, en: `${nm(cc, 'en')}: ${v.type.en}`, uz: `${nm(cc, 'uz')}: ${v.type.uz}` })[l]),
          detail: tt(l => ({ ru: `Как оформить: ${v.where.ru}`, en: `How to arrange it: ${v.where.en}`, uz: `Qanday rasmiylashtirish: ${v.where.uz}` })[l]), link: v.url },
        { title: tt(l => ({ ru: `${nm(cc, 'ru')}: соберите документы для въезда и учёта`, en: `${nm(cc, 'en')}: gather the entry and registration documents`, uz: `${nm(cc, 'uz')}: kirish va hisobga turish hujjatlarini yigʻing` })[l]),
          detail: tt(l => ({ ru: v.docs.map(d => d.ru).join('; '), en: v.docs.map(d => d.en).join('; '), uz: v.docs.map(d => d.uz).join('; ') })[l]), link: v.url },
      ];
      return [
        { title: tt(l => ({ ru: `${nm(cc, 'ru')}: ${v.type.ru}`, en: `${nm(cc, 'en')}: ${v.type.en}`, uz: `${nm(cc, 'uz')}: ${v.type.uz}` })[l]),
          detail: tt(l => ({ ru: `Куда подавать: ${v.where.ru}. Срок рассмотрения обычно ${ws} нед.; начинайте за ${v.startBeforeWeeks} нед. до старта`, en: `Where to apply: ${v.where.en}. Typical processing ${ws} weeks; start ${v.startBeforeWeeks} weeks before the start`, uz: `Qayerga topshirish: ${v.where.uz}. Koʻrib chiqish odatda ${ws} hafta; boshlanishdan ${v.startBeforeWeeks} hafta oldin boshlang` })[l]), link: v.url },
        { title: tt(l => ({ ru: `${nm(cc, 'ru')}: соберите документы для визы`, en: `${nm(cc, 'en')}: gather the visa documents`, uz: `${nm(cc, 'uz')}: viza hujjatlarini yigʻing` })[l]),
          detail: tt(l => ({ ru: v.docs.map(d => d.ru).join('; '), en: v.docs.map(d => d.en).join('; '), uz: v.docs.map(d => d.uz).join('; ') })[l]), link: v.url },
        ...(v.funds ? [{ title: tt(l => ({ ru: `${nm(cc, 'ru')}: подтвердите средства`, en: `${nm(cc, 'en')}: prove your funds`, uz: `${nm(cc, 'uz')}: mablagʻni tasdiqlang` })[l]), detail: v.funds, link: v.url }] : []),
        ...(v.exempt ? [] : [{ title: tt(l => ({ ru: `${nm(cc, 'ru')}: оплатить сбор и подать`, en: `${nm(cc, 'en')}: pay the fee and apply`, uz: `${nm(cc, 'uz')}: yigʻimni toʻlab topshiring` })[l]), detail: v.fee, link: v.url }]),
      ];
    }));
  }
  addStage('arrival', T('Подготовка к отъезду и приезд', 'Getting ready to leave and arrival', 'Ketishga tayyorgarlik va yetib borish'), visas.length ? visaTo : addD(intakeStartMin, -28), intakeStartMax, [
    { title: T('Купить билеты и оформить жильё', 'Buy tickets and arrange housing', 'Chipta oling va turar joyni rasmiylashtiring'), detail: T('Общежитие часто нужно бронировать сразу после зачисления', 'Dorms often have to be booked right after admission', 'Yotoqxonani koʻpincha qabuldan keyin darhol band qilish kerak') },
    { title: T('Собрать копии документов и оригиналы для вуза', 'Pack copies of documents and the originals for the university', 'Hujjat nusxalari va oliygoh uchun asllarini yigʻing'), detail: T('Страховка, письмо о зачислении, паспорт, виза', 'Insurance, admission letter, passport, visa', 'Sugʻurta, qabul xati, pasport, viza') },
  ]);
  stages.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));

  // ---------- сроки ----------
  const deadlines = [];
  const addDl = (kind, date, title, url, approx, check) => { if (date >= today) deadlines.push({ kind, date: iso(date), title, url: url || null, approx: !!approx, check: !!check }); };
  reqs.forEach(rq => addDl('apply', new Date(rq.applyDeadline + 'T00:00:00Z'), tt(l => ({ ru: `Подача: ${nm(rq.cc, 'ru')}`, en: `Application: ${nm(rq.cc, 'en')}`, uz: `Topshirish: ${nm(rq.cc, 'uz')}` })[l]), rq.src, true, true));
  grants.filter(g => g.status !== 'ineligible' && g.deadline).forEach(g => addDl('grant', new Date(g.deadline + 'T00:00:00Z'), g.name, g.url, g.deadlineApprox, g.check));
  addDl('exam', testBy, T('Результат языкового экзамена нужен не позже', 'Language exam result needed by', 'Til imtihoni natijasi eng kechi bilan'), D.EXAMS.ielts.url, true, true);
  if (gaps.some(g => g.id === 'sat' && !warnings.some(w => w.code === 'optional_skipped'))) {
    let y = today.getUTCFullYear(), m = today.getUTCMonth() + 1, n = 0;
    while (n < 2 && y <= today.getUTCFullYear() + 1) { m++; if (m > 12) { m = 1; y++; } if (D.EXAMS.sat.months.includes(m) && D0(y, m, 1) <= testBy) { addDl('exam', D0(y, m, 1), tt(l => ({ ru: `SAT: сессия в ${y}-${String(m).padStart(2, '0')} (точный день — на сайте College Board)`, en: `SAT: session in ${y}-${String(m).padStart(2, '0')} (exact day on the College Board site)`, uz: `SAT: ${y}-${String(m).padStart(2, '0')} sessiyasi (aniq kun College Board saytida)` })[l]), D.EXAMS.sat.url, true, true); n++; } }
  }
  if (visas.length) addDl('visa', visaFrom, T('Начать подачу на визу', 'Start the visa application', 'Viza topshirishni boshlash'), visas[0].url, true, true);
  deadlines.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // ---------- сводка ----------
  const weeksToIntake = Math.floor(daysBetween(today, intakeStartMin) / 7);
  const feasibility = warnings.some(w => ['intake_too_soon', 'cert_after_intake', 'master_without_bachelor'].includes(w.code)) ? 'late'
    : warnings.some(w => ['prep_too_short', 'intake_tight', 'deadline_passed', 'visa_tight'].includes(w.code)) ? 'tight' : 'ok';
  const engGap = gaps.find(g => g.id === 'english');
  const summary = {
    degree: st.degree, field: st.field, countries: st.countries.map(cc => ({ cc, name: D.NAMES[cc] })), intake: st.clean.intake, intakeStart: iso(intakeStartMin),
    weeksToIntake, earliestApplyDeadline: iso(minApplyRaw), hoursPerWeek: st.hours, englishNow: st.enKind === 'none' ? null : st.ielts, englishTarget: engGap ? engGap.target : null,
    prepWeeks: seqWeeks, prepHours: gaps.filter(g => !g.optional && g.hours).reduce((s, g) => s + g.hours, 0), gapsCount: gaps.length,
    grantsEligible: eligible.length, grantsMaybe: maybeGrants.length, grantsTotal: grants.length, feasibility,
  };

  // ---------- источники ----------
  const sources = []; const seen = new Set();
  const addSrc = (url, what, year, check) => { if (url && !seen.has(url)) { seen.add(url); sources.push({ url, what, year: year || 2026, check: !!check }); } };
  reqs.forEach(rq => { addSrc(rq.src, tt(l => ({ ru: `Приём: ${nm(rq.cc, 'ru')}`, en: `Admissions: ${nm(rq.cc, 'en')}`, uz: `Qabul: ${nm(rq.cc, 'uz')}` })[l]), 2026, true); if (rq.visa) addSrc(rq.visa.url, tt(l => ({ ru: `Виза: ${nm(rq.cc, 'ru')}`, en: `Visa: ${nm(rq.cc, 'en')}`, uz: `Viza: ${nm(rq.cc, 'uz')}` })[l]), rq.visa.year, rq.visa.check); if (rq.visa) addSrc(rq.visa.src, tt(l => ({ ru: `Виза, требования: ${nm(rq.cc, 'ru')}`, en: `Visa, requirements: ${nm(rq.cc, 'en')}`, uz: `Viza, talablar: ${nm(rq.cc, 'uz')}` })[l]), rq.visa.year, rq.visa.check); });
  grants.forEach(g => addSrc(g.src, g.name, g.year, g.check));
  gaps.forEach(g => (g.src || []).forEach(u => addSrc(u, g.skill, 2026, true)));

  return { version: VERSION, created_at: now.toISOString(), input: st.clean, summary, requirements: reqs, grants, gaps: gaps.map(g => (typeof g.to === 'string' ? Object.assign({}, g, { to: T(g.to, g.to, g.to) }) : g)), stages, deadlines, warnings, sources };
}

module.exports = { buildRoadmap, FIELD_IDS, VERSION };
