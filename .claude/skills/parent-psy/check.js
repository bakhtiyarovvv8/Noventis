// Проверка теста для родителя: прогоняет PSY.result() на типичных «портретах» ребёнка и печатает итог.
// Запуск из корня проекта: node .claude/skills/parent-psy/check.js
// Ничего не меняет. Показывает: топ-типы RIASEC, «плоский» профиль, области/направления, шкалы готовности, страны по бюджету, гранты.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.join(__dirname, '..', '..', '..', 'public', 'js');
const ctx = { console };
vm.createContext(ctx);
for (const f of ['data.js', 'abroad.js', 'parent-psy.js']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8') + (f === 'data.js' ? ';this.FIELDS=FIELDS;this.AREAS=AREAS;' : f === 'abroad.js' ? ';this.COUNTRIES=COUNTRIES;this.GRANT_INFO=GRANT_INFO;' : ''), ctx, { filename: f });
const PSY = ctx.PSY;
const all = v => Object.fromEntries(PSY.QUESTIONS.filter(q => q.type === 'freq').map(q => [q.id, v]));
const base = { english: 'mid', grades: 'good', budget: '15', regions: ['eu', 'asia'], prio: ['quality'], worry: ['money'], decide: 'together', sure: 'some' };
const types = (hi) => Object.fromEntries(PSY.QUESTIONS.filter(q => q.r).map(q => [q.id, hi.includes(q.r) ? '3' : '0']));

const CASES = {
  'Практик (R)': { ...all('1'), ...types(['R']), ...base },
  'Исследователь (I)': { ...all('1'), ...types(['I']), ...base },
  'Творец (A)': { ...all('1'), ...types(['A']), ...base },
  'Помощник (S)': { ...all('1'), ...types(['S']), ...base },
  'Лидер (E)': { ...all('1'), ...types(['E']), ...base },
  'Организатор (C)': { ...all('1'), ...types(['C']), ...base },
  'Всё «не знаю»': { ...all('na'), ...base },
  'Всё «иногда» (плоский)': { ...all('1'), ...base },
  'Готов к отъезду': { ...all('1'), ...types(['I', 'E']), rd_self: '3', rd_life: '3', rd_grit: '3', rd_calm: '3', rd_new: '3', rd_own: '3', ...base },
  'Только грант, вся Азия+Европа': { ...all('2'), ...base, budget: 'grant', regions: ['asia', 'eu', 'me'] },
  'Бюджет до $3 000, только UZ': { ...all('2'), ...base, budget: '3', regions: ['uz'] },
};

let problems = 0;
for (const [name, ans] of Object.entries(CASES)) {
  const r = PSY.result(ans);
  const top = r.top.map(x => `${x.k} ${x.pct}%`).join(', ') || '—';
  console.log(`\n${name}`);
  console.log(`  топ: ${top}${r.flat ? ' · ПЛОСКИЙ' : ''} · «не знаю»: ${r.unknown}`);
  console.log(`  области: ${r.areas.join(', ') || '—'} · направления: ${r.fields.slice(0, 5).join(', ') || '—'}`);
  console.log(`  готовность: ${r.scales.map(s => `${s.s}=${s.lvl || '—'}`).join(' ')}`);
  console.log(`  страны: ${r.fit.slice(0, 6).map(x => `${x.cc} $${x.from}`).join(', ') || '—'} · гранты: ${r.grants.map(g => g.cc + ':' + g.grants.join('/')).join(' ') || '—'}`);
  // ожидания: одиночный тип должен выйти первым и не быть «плоским»
  const m = name.match(/\(([RIASEC])\)/);
  if (m && (!r.top[0] || r.top[0].k !== m[1] || r.flat)) { problems++; console.log('  ⚠ ожидался тип ' + m[1] + ' первым и не плоский профиль'); }
}
// тексты: у каждого вопроса и варианта есть ru/en/uz
const miss = [];
const chk = (o, where) => { if (!o || !o.ru || !o.en || !o.uz) miss.push(where); };
PSY.QUESTIONS.forEach(q => { chk(q.q, q.id); (q.options || []).forEach(o => chk(o.t, q.id + ':' + o.v)); if (q.hint) chk(q.hint, q.id + ':hint'); });
PSY.FREQ.forEach(o => chk(o.t, 'FREQ:' + o.v));
Object.entries(PSY.WORRY).forEach(([k, v]) => chk(v, 'WORRY:' + k));
Object.entries(PSY.SCALES).forEach(([k, s]) => { chk(s.n, k); Object.entries(s.tip).forEach(([l, v]) => chk(v, k + ':' + l)); });
if (miss.length) { problems++; console.log('\n⚠ нет перевода: ' + miss.join(', ')); }
console.log(`\nВопросов: ${PSY.QUESTIONS.length}. Проблем: ${problems}`);
process.exit(problems ? 1 : 0);
