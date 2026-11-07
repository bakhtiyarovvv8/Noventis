'use strict';
// Проверка дорожной карты: node scripts/check-roadmap.js
// Прогоняет ~20 профилей на фиксированной дате, проверяет: нет исключений, нет пустых текстов ru/en/uz, даты по порядку,
// все ссылки https, у грантов/стран есть src или check, результат детерминирован, плохой ввод даёт bad_input:*.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { buildRoadmap, FIELD_IDS } = require('../lib/roadmap');
const D = require('../lib/roadmap-data');

const NOW = new Date('2026-11-07T10:00:00Z');
let errors = 0;
const fail = m => { errors++; console.log('ОШИБКА: ' + m); };

// ---- сверка с данными сайта ----
const pub = p => fs.readFileSync(path.join(__dirname, '..', 'public', 'js', p), 'utf8');
const c1 = {}; vm.createContext(c1); vm.runInContext(pub('data.js') + '\n;this.F=FIELDS', c1);
const siteFields = Object.keys(c1.F);
if (siteFields.join() !== FIELD_IDS.join()) fail('FIELD_IDS не совпадает с FIELDS из public/js/data.js');
const c2 = {}; vm.createContext(c2); vm.runInContext(pub('unis-data.js') + '\n;this.U=UNIS', c2);
const siteCc = [...new Set(c2.U.map(u => u[1]))];
siteCc.forEach(cc => {
  if (!D.NAMES[cc]) fail('нет названия страны ' + cc);
  if (!D.ROWS.find(r => r[0] === cc)) fail('нет строки страны ' + cc);
  if (!D.SRC[cc]) fail('нет src для страны ' + cc);
  if (!D.COST[cc]) fail('нет стоимости ' + cc);
  const r = D.ROWS.find(x => x[0] === cc);
  if (r && cc !== 'UZ' && !D.VISA[r[11]]) fail('нет визы для ' + cc);
  if (r && cc !== 'UZ' && (!D.VISA[r[11]].url || !D.VISA[r[11]].url.startsWith('https://'))) fail('виза без https-ссылки: ' + cc);
  if (r && cc !== 'UZ' && D.VISA[r[11]].check !== true && !D.VISA[r[11]].src) fail('виза без src/check: ' + cc);
});
D.ROWS.forEach(r => { if (!siteCc.includes(r[0])) fail('лишняя страна в данных: ' + r[0]); });
D.GRANTS.forEach(g => {
  if (!g.src && !g.check) fail('грант без src и check: ' + g.id);
  if (!/^https:\/\//.test(g.url) || !/^https:\/\//.test(g.src)) fail('грант без https: ' + g.id);
  if (!g.year) fail('грант без year: ' + g.id);
});
console.log(`Данные: стран ${D.ROWS.length}, грантов ${D.GRANTS.length}, виз ${Object.keys(D.VISA).length} типов`);

// ---- обход результата ----
function walk(o, p, out) {
  if (o === null || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach((x, i) => walk(x, p + '[' + i + ']', out)); return; }
  const k = Object.keys(o);
  if (k.length === 3 && k.includes('ru') && k.includes('en') && k.includes('uz')) {
    LANG.forEach(l => {
      if (typeof o[l] !== 'string' || !o[l].trim()) out.push('пустой текст ' + l + ' в ' + p);
      else if (/undefined|NaN|\[object/.test(o[l])) out.push('мусор в тексте ' + l + ' в ' + p + ': ' + o[l].slice(0, 80));
    });
    return;
  }
  k.forEach(key => {
    const v = o[key];
    if (['url', 'link', 'src'].includes(key)) {
      if (typeof v === 'string' && !/^https:\/\//.test(v)) out.push('ссылка не https: ' + p + '.' + key + ' = ' + v);
      if (Array.isArray(v)) v.forEach(u => { if (!/^https:\/\//.test(u)) out.push('ссылка не https: ' + p + '.' + key + ' = ' + u); });
    }
    walk(v, p + '.' + key, out);
  });
}
const LANG = ['ru', 'en', 'uz'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const base = () => ({
  age: 17, degree: 'bachelor', field: 'it', grant: 'want', countries: ['DE'],
  level: { english: { kind: 'none' }, gpa: { value: 4.5, scale: 5 }, stage: 'school11', work_years: 0, sat: null, certs: [] },
  intake: '2027-09', hours: 8,
});
const mk = o => { const b = base(); const r = Object.assign(b, o); if (o.level) r.level = Object.assign(base().level, o.level); return r; };
const profiles = [
  ['школьник 15, без английского, Германия', mk({ age: 15, level: { stage: 'school9' }, intake: '2028-09', hours: 6 })],
  ['магистр 26, IELTS 6.5, UK, Chevening', mk({ age: 26, degree: 'master', grant: 'need', countries: ['GB'], level: { english: { kind: 'ielts', score: 6.5 }, stage: 'graduate', work_years: 3 } })],
  ['30+ лет: магистр 34, гранты с возрастом', mk({ age: 34, degree: 'master', grant: 'need', countries: ['JP', 'KR', 'TR', 'CN'], level: { english: { kind: 'ielts', score: 7 }, stage: 'work', work_years: 8 } })],
  ['intake слишком скоро (2027-02)', mk({ countries: ['US', 'GB'], intake: '2027-02', level: { english: { kind: 'ielts', score: 6 } } })],
  ['США бакалавр, SAT 1300, TOEFL 90', mk({ age: 17, countries: ['US'], level: { english: { kind: 'toefl', score: 90 }, sat: 1300, stage: 'school11' }, hours: 15 })],
  ['три страны Европы, магистр, Erasmus', mk({ age: 24, degree: 'master', field: 'data', grant: 'want', countries: ['NL', 'SE', 'FR'], level: { english: { kind: 'ielts', score: 6 }, stage: 'bachelor4', work_years: 0 }, intake: '2027-09' })],
  ['без гранта, Канада+Австралия', mk({ age: 19, grant: 'no', countries: ['CA', 'AU'], level: { english: { kind: 'duolingo', score: 115 }, stage: 'college' } })],
  ['Венгрия SH, школьник 11', mk({ age: 17, countries: ['HU'], grant: 'need', level: { english: { kind: 'ielts', score: 6 } } })],
  ['Корея GKS, возраст 26 (старше)', mk({ age: 26, countries: ['KR'], grant: 'need', level: { stage: 'bachelor2', english: { kind: 'ielts', score: 6 } } })],
  ['Турция Bursları, возраст 22 бакалавр', mk({ age: 22, countries: ['TR'], grant: 'need', level: { stage: 'college' } })],
  ['Россия и Казахстан, школьник', mk({ countries: ['RU', 'KZ'], grant: 'want' })],
  ['Узбекистан внутри', mk({ countries: ['UZ'], grant: 'no' })],
  ['пять стран, CEFR B2, дизайн', mk({ field: 'design', countries: ['IT', 'ES', 'PL', 'CZ', 'AT'], level: { english: { kind: 'cefr', score: 'B2' } }, hours: 10 })],
  ['медицина Великобритания', mk({ field: 'med', countries: ['GB'], level: { english: { kind: 'ielts', score: 7 } }, intake: '2028-09' })],
  ['бизнес магистр США GMAT', mk({ age: 29, degree: 'master', field: 'fin', countries: ['US', 'SG'], level: { english: { kind: 'ielts', score: 7.5 }, stage: 'work', work_years: 4, certs: ['GMAT 700'] }, grant: 'want' })],
  ['магистр, ещё в бакалавриате 2 курс', mk({ age: 20, degree: 'master', countries: ['DE'], level: { stage: 'bachelor2' }, grant: 'want' })],
  ['школьник 9 класс, аттестат позже intake', mk({ age: 15, level: { stage: 'school9' }, intake: '2027-09' })],
  ['2 часа в неделю, большой пробел', mk({ countries: ['GB', 'AU'], hours: 2, level: { english: { kind: 'none' } }, intake: '2028-02' })],
  ['Япония MEXT бакалавр 19 лет', mk({ age: 19, countries: ['JP'], grant: 'need', level: { english: { kind: 'ielts', score: 6.5 }, stage: 'school11' } })],
  ['Швейцария+Бельгия+Финляндия магистр', mk({ age: 27, degree: 'master', countries: ['CH', 'BE', 'FI'], level: { english: { kind: 'ielts', score: 7 }, stage: 'graduate', work_years: 1 }, grant: 'want' })],
  ['Австралия Awards: опыта нет', mk({ age: 25, degree: 'master', countries: ['AU'], grant: 'need', level: { english: { kind: 'ielts', score: 6.5 }, stage: 'graduate', work_years: 0 }, intake: '2027-09' })],
  ['El-Yurt Umidi: 40 лет магистр', mk({ age: 40, degree: 'master', countries: ['DE', 'NZ'], grant: 'need', level: { stage: 'work', work_years: 15, english: { kind: 'ielts', score: 6 } } })],
  ['все страны в одной (макс. 5), февраль 2028', mk({ countries: ['AE', 'QA', 'SA', 'MY', 'HK'], intake: '2028-02', hours: 40 })],
];

const results = [];
profiles.forEach(([name, input]) => {
  let r;
  try { r = buildRoadmap(input, NOW); } catch (e) { fail(`"${name}": исключение ${e.message}`); return; }
  const issues = [];
  walk(r, 'plan', issues);
  // даты
  let prev = '';
  r.stages.forEach(s => {
    if (!ISO.test(s.from) || !ISO.test(s.to)) issues.push('кривая дата этапа ' + s.key);
    if (s.from > s.to) issues.push(`этап ${s.key}: from > to (${s.from} > ${s.to})`);
    if (s.from < prev) issues.push('этапы не по порядку: ' + s.key);
    if (s.from < '2026-11-07') issues.push('этап раньше сегодняшней даты: ' + s.key);
    prev = s.from;
    if (!s.tasks.length) issues.push('этап без задач ' + s.key);
    s.tasks.forEach(t => { if (t.done !== false) issues.push('task.done не false'); if (t.due && !ISO.test(t.due)) issues.push('кривой due'); });
  });
  let pd = '';
  r.deadlines.forEach(d => { if (!ISO.test(d.date)) issues.push('кривая дата срока'); if (d.date < pd) issues.push('сроки не по порядку'); pd = d.date; });
  if (!r.requirements.length) issues.push('нет требований');
  r.requirements.forEach(rq => {
    if (!rq.src || !rq.year) issues.push('страна без src/year ' + rq.cc);
    if (rq.cc !== 'UZ' && !rq.visa) issues.push('нет визы ' + rq.cc);
    if (rq.visa && (!rq.visa.url || !rq.visa.year)) issues.push('виза без url/year ' + rq.cc);
    rq.items.forEach(i => { if (!['ok', 'no', 'unknown'].includes(i.status)) issues.push('статус ' + i.id); });
  });
  r.grants.forEach(g => { if (!g.src && !g.check) issues.push('грант без src/check ' + g.id); if (!g.reasons.length) issues.push('грант без причины ' + g.id); });
  if (!r.stages.some(s => s.key === 'visa') && r.requirements.some(q => q.visa)) issues.push('нет этапа visa');
  if (!r.sources.length) issues.push('нет источников');
  if (JSON.stringify(buildRoadmap(input, NOW)) !== JSON.stringify(r)) issues.push('недетерминированный результат');
  issues.forEach(i => fail(`"${name}": ${i}`));
  results.push([name, r, issues.length]);
});

// ---- плохой ввод ----
const badCases = [
  ['age', { age: 13 }], ['age', { age: 61 }], ['age', { age: 20.5 }], ['degree', { degree: 'phd' }], ['field', { field: 'zzz' }], ['grant', { grant: 'maybe' }],
  ['countries', { countries: [] }], ['countries', { countries: ['DE', 'FR', 'IT', 'ES', 'NL', 'PL'] }], ['countries', { countries: ['XX'] }],
  ['intake', { intake: '2027-05' }], ['intake', { intake: '2025-09' }], ['hours', { hours: 1 }], ['hours', { hours: 61 }],
  ['level.english', { level: Object.assign(base().level, { english: { kind: 'ielts', score: 12 } }) }],
  ['level.gpa', { level: Object.assign(base().level, { gpa: { value: 6, scale: 5 } }) }],
  ['level.stage', { level: Object.assign(base().level, { stage: 'phd' }) }],
  ['level.sat', { level: Object.assign(base().level, { sat: 2000 }) }],
  ['input', null],
];
badCases.forEach(([f, o]) => {
  try { buildRoadmap(o === null ? null : Object.assign(base(), o), NOW); fail('нет ошибки для bad_input:' + f); } catch (e) {
    if (e.code !== 'bad_input:' + f) fail(`ждали bad_input:${f}, получили ${e.code || e.message}`);
  }
});

// ---- точечные проверки (исправления после проверки смотрителем) ----
const assert = (cond, msg) => { if (!cond) fail(msg); };
const run = o => buildRoadmap(mk(o), NOW);
const grantOf = (r, id) => r.grants.find(g => g.id === id);

// данные: у каждого гранта со сроком есть связка «подача -> старт»; убранный и недопустимые не вернулись
D.GRANTS.forEach(g => Object.keys(g.dl).forEach(deg => {
  if (!g.start[deg]) fail(`грант ${g.id}: нет start для ${deg} (связка подача -> старт)`);
  const rules = [];
  if (g.ageMax[deg] !== undefined) rules.push('ageMax.' + deg);
  if (g.gpaMin[deg]) rules.push('gpaMin.' + deg);
  if (g.workYears) rules.push('workYears');
  rules.forEach(k => { if (g.v.includes(k) && !g.src) fail(`грант ${g.id}: ${k} помечен проверенным без src`); });
}));
assert(!D.GRANTS.some(g => g.id === 'au_awards'), 'Australia Awards должен быть убран (участие Узбекистана не подтверждено)');
assert(D.GRANTS.find(g => g.id === 'gks').gpaMin.bachelor && !D.GRANTS.find(g => g.id === 'gks').v.includes('gpaMin.bachelor'), 'GKS: порог по шкале учитывается мягко (не в v)');
assert(!D.GRANTS.find(g => g.id === 'csc').v.some(k => /^ageMax/.test(k)), 'CSC: граничный возраст не подтверждён -> ageMax не в v');
assert(/studyinkorea\.go\.kr/.test(D.GRANTS.find(g => g.id === 'gks').src), 'GKS: src должен быть studyinkorea.go.kr / NIIED');
// п.1: 'deadline' в v допустим только если у гранта есть объявленный цикл (ann) — иначе срок вычислен нами
D.GRANTS.forEach(g => { if (g.v.includes('deadline') && !Object.keys(g.ann).length) fail(`грант ${g.id}: 'deadline' в v без объявленного цикла ann`); });
// все ссылки в данных — https (сетевую проверку не делаем)
(function urls(o, p) {
  if (typeof o === 'string') { if (/^https?:\/\//.test(o) && !/^https:\/\//.test(o)) fail('ссылка не https: ' + p + ' = ' + o); return; }
  if (o === null || typeof o !== 'object') return;
  Object.keys(o).forEach(k => urls(o[k], p + '.' + k));
})(D, 'D');
['VISA', 'GRANTS', 'EXAMS'].forEach(name => {
  const arr = Array.isArray(D[name]) ? D[name] : Object.values(D[name]);
  arr.forEach(x => ['url', 'src'].forEach(k => { if (x[k] !== undefined && !/^https:\/\//.test(x[k])) fail(`${name}.${x.id || ''}.${k}: нет https`); }));
});
Object.keys(D.SRC).forEach(cc => { if (!/^https:\/\//.test(D.SRC[cc])) fail('SRC.' + cc + ': нет https'); });
assert(D.GRANTS.find(g => g.id === 'daad').workYears === null, 'DAAD: опыт 2 года — не жёсткий фильтр');
Object.keys(D.VISA).forEach(k => { const v = D.VISA[k]; if (/vfsglobal/.test(v.url)) fail('виза ' + k + ': ссылка на VFS вместо официального сайта'); if (typeof v.verified !== 'boolean') fail('виза ' + k + ': нет verified'); });
assert(/vistoperitalia\.esteri\.it/.test(D.VISA.SCH_IT.url), 'Италия: виза должна вести на vistoperitalia.esteri.it');
assert(/konzuliszolgalat\.kormany\.hu/.test(D.VISA.SCH_HU.url), 'Венгрия: виза должна вести на konzuliszolgalat.kormany.hu');
assert(/23 448/.test(D.VISA.CA.funds.text.ru) && /financial-support/.test(D.VISA.CA.src), 'Канада: 23 448 CAD и ссылка canada.ca/financial-support');
const usOrder = D.VISA.US.where.ru;
assert(usOrder.indexOf('I-20') < usOrder.indexOf('SEVIS') && usOrder.indexOf('SEVIS') < usOrder.indexOf('DS-160'), 'США: порядок I-20 -> SEVIS -> DS-160');
assert(D.VISA.RU.exempt === true && D.VISA.KZ.exempt === true, 'Россия и Казахстан: безвизовый режим для граждан Узбекистана');

// «не подходите» только при verified; без подтверждения — maybe с мягким текстом
const t25 = run({ age: 25, countries: ['CN', 'KR', 'JP', 'TR'], grant: 'need', level: { english: { kind: 'ielts', score: 6.5 }, stage: 'school11' } });
t25.grants.forEach(g => {
  if (g.status === 'ineligible') g.reasons.forEach(rs => { if (!rs.verified) fail(`${g.id}: «не подходите» по непроверенному правилу (${rs.code})`); });
  if (g.status === 'maybe') assert(g.reasons.some(rs => /_unverified$/.test(rs.code) || rs.code === 'age_by_deadline' || rs.code === 'verify_on_site'), `${g.id}: maybe без мягкой причины`);
  assert(typeof g.verified === 'boolean' && Array.isArray(g.verifiedFields), `${g.id}: нет verified/verifiedFields`);
});
assert(grantOf(t25, 'gks').status === 'ineligible' && grantOf(t25, 'gks').verifiedFields.includes('ageMax.bachelor'), '25 лет: GKS бакалавриат — «не подходите» (возраст подтверждён)');
assert(grantOf(t25, 'mext').status === 'ineligible', '25 лет: MEXT бакалавриат — «не подходите» (возраст подтверждён)');
assert(grantOf(t25, 'csc').status !== 'ineligible', '25 лет: CSC бакалавриат допускает 25 и младше — не «не подходите»');
assert(grantOf(t25, 'turkiye').status === 'maybe' && /открытых источников/.test(grantOf(t25, 'turkiye').reasons.map(x => x.text.ru).join(' ')), '25 лет: Türkiye Bursları — maybe с текстом «по данным из открытых источников» (правило не подтверждено)');
const t26 = run({ age: 26, countries: ['CN'], grant: 'need', level: { stage: 'school11' } });
assert(grantOf(t26, 'csc').status === 'maybe' && grantOf(t26, 'csc').reasons.some(x => x.code === 'age_unverified'), '26 лет: CSC бакалавриат — maybe с мягкой причиной (граница возраста не подтверждена, п.5)');
assert(grantOf(t25, 'csc').status === 'maybe', '25 лет: CSC — maybe (граничный возраст)');
const m1 = run({ age: 27, degree: 'master', countries: ['GB', 'DE'], grant: 'need', intake: '2028-09', level: { stage: 'graduate', work_years: 1, english: { kind: 'ielts', score: 7 } } });
assert(grantOf(m1, 'chevening').status === 'ineligible', 'Chevening: опыт 1 год — «не подходите» (2 года подтверждено)');
assert(grantOf(m1, 'daad').status === 'maybe' && grantOf(m1, 'daad').reasons.some(x => x.code === 'experience_partial') && grantOf(m1, 'daad').reasons.some(x => x.code === 'verify_on_site'), 'DAAD: опыт < 2 лет не отсекает, есть пояснение про EPOS; условия не проверены -> maybe (п.3)');

// связка подача -> старт
const ds = run({ age: 20, countries: ['IT'], grant: 'need', intake: '2027-09', level: { stage: 'bachelor1' } });
const dsu = grantOf(ds, 'it_dsu');
assert(dsu && dsu.status !== 'passed' && dsu.status !== 'ineligible' && dsu.deadline === '2027-09-07' && dsu.start === '2027-09-01', 'DSU на сентябрь 2027: срок 2027-09-07, не «прошёл»');
const ds2 = run({ age: 20, countries: ['IT'], grant: 'need', intake: '2028-09', level: { stage: 'bachelor1' } });
assert(grantOf(ds2, 'it_dsu').deadline === '2028-09-07' && grantOf(ds2, 'it_dsu').status !== 'passed', 'DSU на сентябрь следующего года не «прошёл»');
const mx = run({ age: 19, countries: ['JP'], grant: 'need', intake: '2027-09', level: { english: { kind: 'ielts', score: 6.5 }, stage: 'school11' } });
const mext = grantOf(mx, 'mext');
assert(mext.start === '2028-04-01' && mext.startAligned === false && mext.deadline === '2027-05-31' && mext.status !== 'passed', 'MEXT бакалавриат: подача весной 2027 -> старт апрель 2028 (не совпадает с сентябрём 2027)');
assert(mext.reasons.some(x => x.code === 'start_differs' && /апреле/.test(x.text.ru)), 'MEXT: честный текст, что программа стартует в апреле');
const cv = run({ age: 27, degree: 'master', countries: ['GB'], grant: 'need', intake: '2027-09', level: { stage: 'graduate', work_years: 3, english: { kind: 'ielts', score: 7 } } });
assert(grantOf(cv, 'chevening').status === 'passed' && grantOf(cv, 'chevening').start === '2027-09-01' && grantOf(cv, 'chevening').verified === true && grantOf(cv, 'chevening').deadlineApprox === false && grantOf(cv, 'chevening').deadline === '2026-10-06', 'Chevening: объявленный цикл подача 2026-10-06 -> старт 2027-09; срок прошёл; подтверждён (п.1)');
const cv2 = run({ age: 27, degree: 'master', countries: ['GB'], grant: 'need', intake: '2028-09', level: { stage: 'graduate', work_years: 3, english: { kind: 'ielts', score: 7 } } });
const cvg2 = grantOf(cv2, 'chevening');
assert(cvg2.deadline === '2027-10-06' && cvg2.deadlineApprox === true && cvg2.verified === false && cvg2.status === 'maybe', 'Chevening на сентябрь 2028: срок 2027-10-06 вычислен нами -> approx, не подтверждён, не eligible (п.1)');
// п.1/3: ни у одного гранта вычисленный (не объявленный) срок не помечен подтверждённым; eligible только при verified
[ds, ds2, mx, cv, cv2, m1, t25, t26].forEach(r => r.grants.forEach(g => {
  if (g.deadlineApprox === false && !(D.GRANTS.find(x => x.id === g.id).v.includes('deadline'))) fail(`${g.id}: срок подтверждён без 'deadline' в v`);
  if (g.status === 'eligible' && g.verified !== true) fail(`${g.id}: eligible без проверенных условий (п.3)`);
}));
const trk = run({ age: 19, countries: ['TR'], grant: 'need', intake: '2028-09', level: { stage: 'college' } });
assert(grantOf(trk, 'turkiye').deadline === '2028-02-20' && grantOf(trk, 'turkiye').deadlineApprox === true, 'Türkiye Bursları: 2028-02-20 вычислен нами -> approx (п.1)');
// п.2: El-Yurt Umidi, второй конкурс 2026 (приём до 2026-11-15), правила из СМИ -> только maybe
const ey = run({ age: 20, countries: ['DE'], grant: 'need', intake: '2027-09', level: { stage: 'college' } });
const eyg = grantOf(ey, 'eyuf');
assert(eyg && eyg.deadline === '2026-11-15' && eyg.status === 'maybe' && eyg.deadlineApprox === true && eyg.verified === false, 'El-Yurt: цикл 2026-11-15 есть, статус maybe (источник — СМИ)');
const ey2 = run({ age: 31, countries: ['DE'], grant: 'need', intake: '2027-09', level: { stage: 'college' } });
assert(grantOf(ey2, 'eyuf').status === 'maybe' && grantOf(ey2, 'eyuf').reasons.some(x => x.code === 'age_unverified'), 'El-Yurt: бакалавриат 31 год — maybe с мягкой причиной, не ineligible');
const ey3 = run({ age: 21, degree: 'master', countries: ['DE'], grant: 'need', intake: '2027-09', level: { stage: 'graduate', work_years: 0 } });
const eg3 = grantOf(ey3, 'eyuf');
assert(eg3.status === 'maybe' && eg3.reasons.some(x => x.code === 'age_min_unverified') && eg3.reasons.some(x => x.code === 'experience_unverified'), 'El-Yurt магистратура: возраст 22+ и стаж 1 год — мягкие причины');
// п.3: гранты без проверенных правил не получают «подходите»
const noV = run({ age: 17, countries: ['HU', 'RU', 'KZ', 'IT'], grant: 'need', intake: '2027-09', level: { stage: 'school11' } });
['sh', 'ru_quota', 'nu_kz', 'it_dsu'].forEach(id => { const g = grantOf(noV, id); if (g && g.status === 'eligible') fail(`${id}: «подходите» без проверенных условий`); });
const euR = run({ age: 24, degree: 'master', countries: ['NL'], grant: 'need', intake: '2027-09', level: { stage: 'graduate' } });
assert(grantOf(euR, 'erasmus').status !== 'eligible' && grantOf(euR, 'erasmus').reasons.some(x => x.code === 'verify_on_site'), 'Erasmus: maybe с «проверьте условия на сайте программы»');

// у всех грантов, требований и виз есть явное verified: boolean
[t25, m1, ds, mx, cv].forEach(r => {
  r.grants.forEach(g => assert(typeof g.verified === 'boolean', 'грант без verified ' + g.id));
  r.requirements.forEach(q => {
    assert(typeof q.verified === 'boolean', 'страна без verified ' + q.cc);
    q.items.forEach(i => assert(typeof i.verified === 'boolean', `требование ${q.cc}/${i.id} без verified`));
    if (q.visa) assert(typeof q.visa.verified === 'boolean' && Array.isArray(q.visa.verifiedFields), 'виза без verified ' + q.cc);
  });
});
const caR = run({ countries: ['CA'], level: { english: { kind: 'ielts', score: 6.5 } } });
assert(caR.requirements[0].visa.verifiedFields.includes('funds') && caR.requirements[0].items.find(i => i.id === 'funds').verified === true, 'Канада: сумма средств помечена проверенной');
const krR = run({ countries: ['KR'] });
assert(krR.requirements[0].visa.verified === false && krR.requirements[0].items.find(i => i.id === 'funds').verified === false, 'Корея: виза не проверена -> verified:false');
const ruR = run({ countries: ['RU'] });
assert(ruR.requirements[0].visa.exempt === true && !ruR.requirements[0].visa.docs.some(d => /Анкета на визу/.test(d.ru)), 'Россия: безвизовый режим, в документах нет визовой анкеты');

// «сегодня» — по Ташкенту (UTC+5): 20:00 UTC 7 ноября = 01:00 8 ноября в Ташкенте
const lateUtc = buildRoadmap(mk({}), new Date('2026-11-07T20:00:00Z'));
assert(lateUtc.stages[0].from === '2026-11-08', 'сегодня по Ташкенту: ждали 2026-11-08, получили ' + lateUtc.stages[0].from);
const earlyUtc = buildRoadmap(mk({}), new Date('2026-11-07T18:00:00Z'));
assert(earlyUtc.stages[0].from === '2026-11-07', 'сегодня по Ташкенту: 18:00 UTC ещё 7 ноября, получили ' + earlyUtc.stages[0].from);

console.log(`Профилей: ${results.length}/${profiles.length}, плохих вводов проверено: ${badCases.length}`);
results.forEach(([n, r, bad]) => console.log(`${bad ? 'x' : 'ok'}  ${n}  -> этапов ${r.stages.length}, пробелов ${r.gaps.length}, грантов ${r.grants.filter(g => g.status === 'eligible').length}/${r.grants.length}, предупреждений ${r.warnings.filter(w => w.severity === 'warn').length}, ${r.summary.feasibility}`));

// ---- два коротких примера ----
function show(r) {
  const l = 'ru';
  console.log(`\n=== ${r.input.age} лет, ${r.input.degree}, ${r.input.field}, ${r.input.countries.join('+')}, старт ${r.summary.intakeStart} (${r.summary.weeksToIntake} нед.), ${r.input.hours} ч/нед. [${r.summary.feasibility}] ===`);
  r.requirements.forEach(q => console.log(' ' + q.cc + ': ' + q.items.filter(i => ['english', 'local_language', 'certificate', 'diploma', 'gpa', 'deadline'].includes(i.id)).map(i => ({ ok: '✓', no: '✗', unknown: '?' })[i.status] + i.id).join(' ') + ' | виза: ' + (q.visa ? q.visa.type[l] + ', ' + q.visa.procWeeks.join('–') + ' нед.' : '—')));
  r.gaps.forEach(g => console.log(` пробел: ${g.skill[l]} -> ${g.to[l]}${g.weeks ? ', ' + g.weeks + ' нед.' : ''}${g.hours ? ' / ' + g.hours + ' ч' : ''}`));
  r.grants.forEach(g => console.log(` грант ${g.id}: ${g.status}${g.status === 'eligible' ? ' до ' + g.deadline : ' — ' + g.reasons[0].text[l]}`));
  console.log(' этапы: ' + r.stages.map(s => `${s.key} ${s.from}..${s.to}`).join(' | '));
  r.warnings.filter(w => w.severity === 'warn').forEach(w => console.log(' ! ' + w.text[l]));
}
show(results[0][1]);
show(results[1][1]);

console.log(errors ? `\nИТОГО: ошибок ${errors}` : '\nИТОГО: всё чисто');
process.exit(errors ? 1 : 0);
