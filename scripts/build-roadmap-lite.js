// Собирает public/js/roadmap-lite.js — маленький файл для страницы /roadmap:
// направления (id + название), группы направлений и список стран с вузами. Берётся из data.js / unis-data.js / start-data.js,
// чтобы страница не тянула ~270 КБ ради одного выпадающего списка.
// Запуск: node scripts/build-roadmap-lite.js        (перезаписать файл)
//         node scripts/build-roadmap-lite.js --check (только проверить, что файл не разошёлся с данными; код выхода 1 при расхождении)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'public', 'js');
const read = f => fs.readFileSync(path.join(js, f), 'utf8');
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(read('data.js') + '\n' + read('abroad.js').replace(/^const GRANT_INFO/m, 'var GRANT_INFO') + '\n' + read('unis-data.js') +
  ';this.UNIS=UNIS;this.FIELDS=FIELDS;this.AREAS=AREAS;this.COUNTRIES=COUNTRIES;this.uniFits=uniFits;this.findUni=findUni;', ctx, { filename: 'base' });
vm.runInContext(read('start-data.js'), ctx, { filename: 'start-data.js' });

const names = {};
for (const id of Object.keys(ctx.FIELDS)) names[id] = { ru: ctx.FIELDS[id].name.ru, en: ctx.FIELDS[id].name.en };
const areas = Object.values(ctx.AREAS).map(a => ({ t: { ru: a.t.ru, en: a.t.en }, f: a.f.slice() }));
const countries = ctx.window.START.countries().map(c => ({ cc: c.cc, name: { ru: c.name.ru, en: c.name.en, uz: c.name.uz } }));

const out = '// АВТОГЕНЕРАЦИЯ: node scripts/build-roadmap-lite.js — не править руками.\n' +
  '// Минимум данных для /roadmap: направления, их группы, страны с вузами (вместо data.js + unis-data.js + start-data.js + abroad.js).\n' +
  'const L = (ru, en) => ({ ru, en }); // common.js ждёт L из data.js\n' +
  'const FIELDS = ' + JSON.stringify(Object.fromEntries(Object.entries(names).map(([k, v]) => [k, { name: v }]))) + ';\n' +
  'const AREAS = ' + JSON.stringify(areas) + ';\n' +
  'const RM_COUNTRIES = ' + JSON.stringify(countries) + ';\n';

const file = path.join(js, 'roadmap-lite.js');
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (cur !== out) { console.log('roadmap-lite.js разошёлся с данными — запустите node scripts/build-roadmap-lite.js'); process.exit(1); }
  console.log('roadmap-lite.js актуален');
} else {
  fs.writeFileSync(file, out);
  console.log('записано', file, out.length, 'байт; направлений', Object.keys(names).length, 'стран', countries.length);
}
