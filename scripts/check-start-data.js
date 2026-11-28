// Проверка public/js/start-data.js: страны, топ-3, общий шаблон требований и курсы для нескольких пар страна × направление.
// Запуск: node scripts/check-start-data.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'public', 'js');
const ctx = { window: {}, console };
vm.createContext(ctx);
const read = f => fs.readFileSync(path.join(js, f), 'utf8');
// const-переменные не попадают в ctx сами — выносим нужные вручную
vm.runInContext(read('data.js') + '\n' + read('abroad.js').replace(/^const GRANT_INFO/m, 'var GRANT_INFO') + '\n' + read('unis-data.js') +
  ';this.UNIS=UNIS;this.FIELDS=FIELDS;this.AREAS=AREAS;this.COUNTRIES=COUNTRIES;this.uniFits=uniFits;this.findUni=findUni;', ctx, { filename: 'base' });
// start-data.js читает UNIS/FIELDS/AREAS/COUNTRIES как глобальные
vm.runInContext(read('start-data.js'), ctx, { filename: 'start-data.js' });

const S = ctx.window.START;
const t = v => (v && typeof v === 'object' ? v.ru : v);
let bad = 0;
const fail = m => { bad++; console.log('ОШИБКА:', m); };

const cl = S.countries();
console.log('Стран с вузами:', cl.length, '|', cl.map(c => `${c.cc}(${c.count})`).join(' '));

// все три языка заполнены во всех текстах
const walk = (o, p) => {
  if (!o || typeof o !== 'object') return;
  if ('ru' in o && 'en' in o) { if (!o.ru && o.ru !== '' || !('uz' in o)) fail('нет uz: ' + p); return; }
  for (const k of Object.keys(o)) walk(o[k], p + '.' + k);
};

const pairs = [['US', 'it'], ['DE', 'eng'], ['KR', 'med'], ['GB', 'biz'], ['UZ', 'law'], ['TR', 'design']];
for (const [cc, f] of pairs) {
  const r = S.top3(cc, f);
  console.log(`\n=== ${cc} × ${f}: профильных ${r.profileCount} из ${r.total} ===`);
  if (r.unis.length !== Math.min(3, r.total)) fail(`${cc}/${f}: вузов ${r.unis.length}`);
  r.unis.forEach(u => console.log(`  ${u.profile ? '+' : '-'} ${u.name} [${u.fit}] $${u.tuitionUsd} | ${t(u.summary)}`));
  if (r.note) console.log('  примечание:', t(r.note));
  walk({ n: r.note, c: r.countryName, u: r.unis.map(u => u.summary) }, cc); // fieldName берётся из data.js (узбекский — в uz.js)
}

// общий шаблон для вузов из нескольких стран
const picks = [['US', 'it'], ['DE', 'it'], ['KR', 'it']].flatMap(([cc, f]) => S.top3(cc, f).unis);
const tpl = S.requirementsTemplate(picks, { fieldId: 'it' });
console.log('\n=== Шаблон для', picks.map(u => u.name).join('; '));
tpl.items.forEach(i => console.log(` [${i.group}] ${t(i.title)}  <- ${i.unis.length} из ${tpl.unis.length}: ${i.unis.slice(0, 3).join(', ')}${i.unis.length > 3 ? '…' : ''}${i.check ? '  (уточнить)' : ''}`));
tpl.deadlines.forEach(d => console.log(` срок ${d.cc}: ${t(d.text)}${d.check ? ' (уточнить)' : ''}`));
console.log(' стоимость:', t(tpl.cost.text));
walk(tpl, 'tpl');

// проверки логики: IELTS = максимум, документы без повторов
const ielts = tpl.items.find(i => i.id === 'ielts');
const maxI = Math.max(...picks.map(u => S.top3(u.cc, 'it') && ctx.findUni(u.name, u.cc)[2]).filter(Boolean));
if (!ielts || ielts.value !== maxI) fail('IELTS не максимум');
const ids = tpl.items.map(i => i.id);
if (new Set(ids).size !== ids.length) fail('повтор пунктов шаблона');

const cf = S.coursesFor(tpl);
console.log('\n=== Курсы');
const price = c => c.priceUzs == null ? 'цена не опубликована' : c.priceUzs.toLocaleString('ru') + (c.priceUzsMax ? '–' + c.priceUzsMax.toLocaleString('ru') : '') + ' сум' + (c.pricePer ? '/' + c.pricePer : '');
cf.forEach(g => { console.log(` ${t(g.itemTitle)} -> ${g.courseKey}`); g.courses.forEach(c => console.log(`    ${c.id} ${t(c.center.name)} (${t(c.center.city)}): ${t(c.title)}, ${t(c.duration) || '—'}, ${price(c)}, ${t(c.formatLabel) || '—'}`)); });
walk(cf, 'courses');

// реальные центры Ташкента: обязательные поля, без demo, ссылки-контакты в правильном виде, цены только числом или null
const centers = S.CENTERS, courses = S.COURSES;
console.log(`\n=== Центры: ${centers.length}, курсов: ${courses.length}`);
if (centers.length < 15 || centers.length > 25) fail('центров должно быть 15–25, сейчас ' + centers.length);
const cid = new Set(centers.map(c => c.id));
if (cid.size !== centers.length) fail('повтор id центров');
if (new Set(courses.map(c => c.id)).size !== courses.length) fail('повтор id курсов');
const urlOk = u => !u || /^https?:\/\/\S+$/.test(u);
const phoneOk = p => /^\+998 \d{2} \d{3} \d{2} \d{2}$/.test(p);
for (const c of centers) {
  const n = t(c.name);
  if (c.demo || c.is_demo) fail(n + ': осталась пометка demo');
  if (/demo|пример/i.test(JSON.stringify(c))) fail(n + ': демо-текст в данных центра');
  if (!n) fail(c.id + ': нет названия');
  if (t(c.city) !== 'Ташкент') fail(n + ': город не Ташкент');
  if (!c.src) fail(n + ': нет src');
  if (c.checked !== '2026-11') fail(n + ': checked != 2026-11');
  if (!['official', 'directory'].includes(c.srcType)) fail(n + ': srcType');
  if (!Array.isArray(c.phones) || !c.phones.every(phoneOk)) fail(n + ': формат телефона (+998 XX XXX XX XX)');
  if (c.phone !== (c.phones[0] || '')) fail(n + ': phone != phones[0]');
  for (const k of ['instagram', 'telegram', 'website']) if (!urlOk(c[k])) fail(n + ': ' + k + ' не ссылка');
  if (c.instagram && !c.instagram.includes('instagram.com/')) fail(n + ': instagram не с instagram.com');
  if (!c.phone && !c.instagram && !c.telegram && !c.website) fail(n + ': нет ни одного контакта');
  if (!courses.some(x => x.centerId === c.id)) fail(n + ': нет курсов');
  walk(c, 'center.' + c.id);
  console.log(`  ${c.id} ${n} | ${c.phone || 'без телефона'} | ${c.instagram ? 'IG' : '-'} ${c.website ? 'site' : '-'} | ${c.srcType}`);
}
const keys = new Set(['ielts', 'sat', 'german', 'foundation', 'topik', 'hsk', 'docs', 'english']);
for (const c of courses) {
  if (c.demo || c.is_demo) fail(c.id + ': demo');
  if (!cid.has(c.centerId)) fail(c.id + ': нет центра ' + c.centerId);
  if (!keys.has(c.key)) fail(c.id + ': неизвестный key ' + c.key);
  if (c.priceUzs != null && !(Number.isFinite(c.priceUzs) && c.priceUzs > 0)) fail(c.id + ': цена не число');
  if (c.priceUzsMax != null && !(c.priceUzs != null && c.priceUzsMax > c.priceUzs)) fail(c.id + ': priceUzsMax');
  if (c.pricePer && !['month', 'course'].includes(c.pricePer)) fail(c.id + ': pricePer');
  if (c.priceUzs == null && (c.priceUzsMax != null || c.pricePer)) fail(c.id + ': pricePer/Max без цены');
  if (c.format && !S.FORMAT[c.format]) fail(c.id + ': format');
  walk(c, 'course.' + c.id);
}
const ck = {}; courses.forEach(c => { ck[c.key] = (ck[c.key] || 0) + 1; });
console.log(' курсов по пунктам:', JSON.stringify(ck), '| с ценой:', courses.filter(c => c.priceUzs != null).length);
// ключи, для которых нет реальных курсов (пункт шаблона просто без курсов): motivation, portfolio, uzbmb, ucat, toefl, russian, japanese, business, trading, aviaeng
console.log(' пункты без курсов:', ['toefl', 'motivation', 'portfolio', 'uzbmb', 'ucat', 'russian', 'japanese', 'business', 'trading', 'aviaeng'].filter(k => !ck[k]).join(', '));
// IELTS-подбор по шаблону не падает на курсах без target
const ie = S.coursesFor({ items: [{ id: 'ielts', title: { ru: 'x' }, value: 7.5, courseKeys: ['ielts'] }] });
if (!ie.length || !ie[0].courses.length) fail('coursesFor(ielts) пусто');

// все страны: top3 не падает и отдаёт до 3 вузов
for (const c of cl) for (const f of ['it', 'med', 'design', 'law']) {
  const r = S.top3(c.cc, f);
  if (r.unis.length !== Math.min(3, c.count)) fail(`${c.cc}/${f}: ${r.unis.length}`);
}
console.log(bad ? `\nОшибок: ${bad}` : '\nВсё в порядке');
process.exit(bad ? 1 : 0);
