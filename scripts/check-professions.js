// Проверка public/js/professions-data.js: у каждого из 73 направлений >= 6 профессий, у всех строк есть ru/en/uz,
// нет дублей id, все fields — существующие id, API работает.
// Запуск: node scripts/check-professions.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'public', 'js');
const read = f => fs.readFileSync(path.join(js, f), 'utf8');

// 43 старых + 14 новых направлений (id из FIELDS в data.js)
const FIELD_IDS = [
  'it', 'data', 'eng', 'med', 'bio', 'biz', 'fin', 'law', 'ir', 'design', 'arch', 'psy', 'media', 'cyber', 'gamedev', 'elec', 'energy', 'petro',
  'aero', 'food', 'math', 'phys', 'eco', 'dent', 'pharm', 'nurse', 'vet', 'agro', 'acc', 'marketing', 'logist', 'pubadm', 'soc', 'fineart',
  'music', 'film', 'fashion', 'hist', 'philo', 'ling', 'edu', 'tourism', 'sport',
  'startup', 'realestate', 'civil', 'trade', 'ecommerce', 'horeca', 'fintech', 'hr', 'sales', 'intlbiz', 'agribiz', 'creator', 'pm', 'aviation',
  'ux', 'indesign', 'neuro', 'bioinf', 'biomed', 'pubhealth', 'chemeng', 'materials', 'auto', 'telecom', 'urban', 'socwork', 'forensic', 'actuary', 'culinary', 'sound',
];

let bad = 0;
const fail = m => { bad++; console.log('ОШИБКА:', m); };

const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(read('professions-data.js'), ctx, { filename: 'professions-data.js' });
const P = ctx.window.PROFESSIONS;
if (!Array.isArray(P)) { console.log('window.PROFESSIONS не найден'); process.exit(1); }

// сверка с FIELDS из data.js (только чтение; файл правит psychologist)
try {
  const c2 = { window: {}, console };
  vm.createContext(c2);
  vm.runInContext(read('data.js') + ';this.FIELDS=FIELDS;', c2, { filename: 'data.js' });
  const have = Object.keys(c2.FIELDS).filter(k => !['university', 'work', 'prep'].includes(k));
  const missingInData = FIELD_IDS.filter(f => !have.includes(f));
  const extraInData = have.filter(f => !FIELD_IDS.includes(f));
  console.log(`FIELDS в data.js: ${have.length} направлений`);
  if (missingInData.length) console.log('  (ещё нет в data.js — psychologist допишет):', missingInData.join(', '));
  if (extraInData.length) fail('в data.js есть направления без профессий: ' + extraInData.join(', '));
} catch (e) { console.log('data.js не прочитан:', e.message); }

const ids = new Set();
const per = Object.fromEntries(FIELD_IDS.map(f => [f, 0]));
const has3 = o => o && typeof o === 'object' && ['ru', 'en', 'uz'].every(l => typeof o[l] === 'string' && o[l].trim().length > 0);
const SALARY_OK = v => v == null || (typeof v === 'string' && /ориентир|guide|indicative|taxminiy/i.test(v));

P.forEach(p => {
  if (!p.id) fail('нет id: ' + JSON.stringify(p.name));
  if (ids.has(p.id)) fail('дубль id: ' + p.id);
  ids.add(p.id);
  ['name', 'short', 'path'].forEach(k => { if (!has3(p[k])) fail(`${p.id}: нет ru/en/uz в ${k}`); });
  if (!Array.isArray(p.fields) || !p.fields.length) fail(p.id + ': пустой fields');
  else {
    p.fields.forEach(f => { if (!FIELD_IDS.includes(f)) fail(`${p.id}: неизвестное направление "${f}"`); });
    if (new Set(p.fields).size !== p.fields.length) fail(p.id + ': повтор в fields');
    per[p.fields[0]] = (per[p.fields[0]] || 0) + 1;
  }
  if (typeof p.office !== 'boolean') fail(p.id + ': office не true/false');
  if (!SALARY_OK(p.salaryUz) || !SALARY_OK(p.salaryWorld)) fail(p.id + ': зарплата без пометки «ориентир»');
  // узбекский: латиница по алфавиту 2026 (ö, ğ, ş, ç), без кириллицы и без старых oʻ/gʻ
  ['name', 'short'].forEach(k => {
    if (p[k] && /[А-Яа-яЁё]/.test(p[k].uz || '')) fail(`${p.id}: кириллица в uz (${k})`);
    if (p[k] && /[oOgG](?:[ʻ‘]|['`´](?!s\b))/.test(p[k].uz || '')) fail(`${p.id}: старое oʻ/gʻ вместо ö/ğ в uz (${k})`);
    if (p[k] && /\|/.test(JSON.stringify(p[k]).replace(/\\\|/g, ''))) fail(`${p.id}: символ | в тексте (${k})`);
  });
});

FIELD_IDS.forEach(f => { if ((per[f] || 0) < 6) fail(`направление ${f}: ${per[f] || 0} профессий (< 6)`); });

// API
const pf = ctx.window.professionsFor, ph = ctx.window.professionsForHybrid;
if (typeof pf !== 'function' || typeof ph !== 'function') fail('нет professionsFor / professionsForHybrid');
else {
  FIELD_IDS.forEach(f => { const l = pf(f); if (!l.length || l[0].fields[0] !== f) fail('professionsFor: первое не основное для ' + f); });
  const h = ph('pm', 'it');
  const both = h.filter(p => p.fields.includes('pm') && p.fields.includes('it'));
  const firstNon = h.findIndex(p => !(p.fields.includes('pm') && p.fields.includes('it')));
  if (!both.length) fail('hybrid pm+it: нет общих профессий');
  if (firstNon !== -1 && h.slice(firstNon).some(p => p.fields.includes('pm') && p.fields.includes('it'))) fail('hybrid: общие должны идти первыми');
  if (new Set(h.map(p => p.id)).size !== h.length) fail('hybrid: повторы');
  if (!pf('trade', { office: false }).every(p => !p.office)) fail('фильтр office:false');
}

const nonOffice = P.filter(p => !p.office).length;
console.log(`Профессий: ${P.length}, неофисных: ${nonOffice} (${Math.round(nonOffice * 100 / P.length)}%), направлений: ${FIELD_IDS.length}`);
const min = Math.min(...FIELD_IDS.map(f => per[f])), max = Math.max(...FIELD_IDS.map(f => per[f]));
console.log(`На направление (основное): от ${min} до ${max}`);
console.log(bad ? `Ошибок: ${bad}` : 'Всё чисто.');
process.exit(bad ? 1 : 0);
