// Проверка дерева адаптивного теста (public/js/adaptive-tree.js).
// Запуск: node scripts/check-tree.js — код выхода 1, если есть ошибки.
// Проверяет: ссылки next, id направлений (только из FIELDS), тексты ru/en/uz, отсутствие циклов,
// длину путей (12–18 отвеченных вопросов), окончание каждого пути, достижимость каждого направления как итога №1,
// пропуски («Не знаю, пропустить» → '@skip' → замещающий вопрос → '@resume'): половина случайных прохождений пропускает вопросы.
// Родительский режим (adaptive-parent.js): текст для каждого узла и варианта на ru/en/uz, без «ты», первого лица и рода; те же v/веса/переходы.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = p => fs.readFileSync(path.join(__dirname, '..', 'public', 'js', p), 'utf8');
const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(js('data.js') + ';window.FIELDS = FIELDS; window.AREAS = AREAS;', ctx);
vm.runInContext(js('adaptive-tree.js'), ctx);
const { FIELDS } = ctx;
const A = ctx.ADAPTIVE;
const { NODES, GROUPS, DUELS } = A;
const FIDS = Object.keys(FIELDS);
const MIN = 12, MAX = 18;

const errors = [];
const err = m => errors.push(m);
const RULES = ['@lead', '@final', '@resume', '@end'];
const SKIP = A.SKIP;
if (SKIP !== '@skip') err(`ADAPTIVE.SKIP = ${SKIP}, ожидалось '@skip'`);
for (const [id, n] of Object.entries(NODES)) {
  if (n.skippable && !NODES[n.skip]) err(`${id}: skip → «${n.skip}» не существует`);
  if (n.skip && !n.skippable) err(`${id}: есть skip, но нет skippable`);
}

// ---- 1. Статика: тексты, ключи весов, ссылки ----
const txt = (o, where) => { if (!o || ['ru', 'en', 'uz'].some(l => typeof o[l] !== 'string' || !o[l].trim())) err(`${where}: нет текста ru/en/uz`); };
for (const [id, n] of Object.entries(NODES)) {
  txt(n.q, `${id}.q`);
  if (n.hint) txt(n.hint, `${id}.hint`);
  if (!n.dynamic && !n.options.length) err(`${id}: нет вариантов`);
  const seen = new Set();
  for (const o of n.dynamic ? [n.extra] : n.options) {
    if (seen.has(o.v)) err(`${id}: повтор v=${o.v}`);
    seen.add(o.v);
    txt(o.t, `${id}.${o.v}`);
    for (const [f, w] of Object.entries(o.w || {})) {
      if (!FIELDS[f]) err(`${id}.${o.v}: нет направления «${f}» в FIELDS`);
      if (typeof w !== 'number' || w <= 0) err(`${id}.${o.v}: вес ${f}=${w}`);
    }
    if (o.next && !NODES[o.next] && !RULES.includes(o.next)) err(`${id}.${o.v}: next → «${o.next}» не существует`);
  }
  if (!n.next && n.options.some(o => !o.next)) err(`${id}: нет next`);
  if (n.next && !NODES[n.next] && !RULES.includes(n.next)) err(`${id}: next → «${n.next}» не существует`);
}
for (const [k, g] of Object.entries(GROUPS)) {
  g.fields.forEach(f => FIELDS[f] || err(`GROUPS.${k}: нет «${f}»`));
  g.nodes.forEach(id => NODES[id] || err(`GROUPS.${k}: нет узла ${id}`));
}
for (const [k, fs] of Object.entries(DUELS)) fs.forEach(f => FIELDS[f] || err(`DUELS.${k}: нет «${f}»`));
const inGroups = new Set(Object.values(GROUPS).flatMap(g => g.fields));
FIDS.filter(f => !inGroups.has(f)).forEach(f => err(`направление ${f} не входит ни в одну группу`));

// ---- 2. Граф со всеми возможными переходами правил: циклы и длины ----
// Ребро: [куда, сколько вопросов засчитать за текущий узел]. Пропуск — ребро к замещающему вопросу с ценой 0
// (пропущенный вопрос заменяется другим, длина пути считается по отвеченным вопросам).
// '@resume' раскрывается в продолжения всех узлов, которые пропуском ведут в этот замещающий вопрос.
const ruleTargets = nx => {
  if (nx === '@end') return [null];
  if (nx === '@lead') return Object.values(GROUPS).map(g => g.nodes[0]);
  if (nx === '@final') return [...Object.keys(DUELS), 'd_pick'];
  return [nx];
};
const answerTargets = id => { // куда можно пойти после ответа на узел id
  const n = NODES[id], out = new Set();
  const add = nx => {
    if (nx === '@resume') {
      const from = Object.values(NODES).filter(m => m.skip === id);
      if (!from.length) err(`${id}: next '@resume', но ни один узел не ведёт сюда пропуском`);
      from.forEach(m => ruleTargets(m.next || '@lead').forEach(t => out.add(t)));
    } else ruleTargets(nx).forEach(t => out.add(t));
  };
  (n.dynamic ? [] : n.options).forEach(o => add(o.next || n.next));
  if ((n.dynamic || n.type === 'multi') && n.next) add(n.next);
  return [...out];
};
const edges = id => {
  const out = answerTargets(id).map(t => [t, 1]);
  if (NODES[id].skippable) out.push([NODES[id].skip, 0]);
  return out;
};
const memo = {}, state = {};
function span(id) { // [min, max] отвеченных вопросов от узла до конца
  if (id === null) return [0, 0];
  if (state[id] === 1) { err(`цикл через ${id}`); return [0, 0]; }
  if (memo[id]) return memo[id];
  state[id] = 1;
  let lo = Infinity, hi = 0;
  for (const [nx, c] of edges(id)) { const [a, b] = span(nx); lo = Math.min(lo, a + c); hi = Math.max(hi, b + c); }
  state[id] = 2;
  return (memo[id] = [lo, hi]);
}
const [lo, hi] = span('start');
if (lo < MIN || hi > MAX) err(`длина пути ${lo}–${hi}, нужно ${MIN}–${MAX}`);
const reach = new Set(), stack = ['start'];
while (stack.length) { const id = stack.pop(); if (id === null || reach.has(id)) continue; reach.add(id); edges(id).forEach(([x]) => stack.push(x)); }
Object.keys(NODES).filter(id => !reach.has(id)).forEach(id => err(`узел ${id} недостижим`));

// ---- 3. Живые прохождения через nextQuestion ----
function walk(pick) {
  const ans = [];
  for (let node = A.nextQuestion(ans); node; node = A.nextQuestion(ans)) {
    if (ans.length > 40) { err('бесконечный путь'); break; }
    if (!NODES[node.id]) { err(`nextQuestion вернул несуществующий ${node.id}`); break; }
    const v = pick(node, ans);
    if (v === SKIP && !node.skippable) { err(`${node.id}: пропуск у непропускаемого вопроса`); break; }
    ans.push({ id: node.id, v });
  }
  return ans;
}
const answered = ans => ans.filter(a => a.v !== SKIP).length; // длина пути = отвеченные вопросы
const groupOf = ans => { const a = ans.find(x => Object.values(GROUPS).some(g => g.nodes[0] === x.id)); return a && Object.keys(GROUPS).find(k => GROUPS[k].nodes[0] === a.id); };
// mulberry32: 32-битная арифметика через Math.imul (прежний LCG терял точность за 2^53 и зацикливался)
let seed = 12345;
const rnd = () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// Вопрос с выбором до max: 1..max случайных вариантов в случайном порядке (порядок важен — ветка по первому)
const pickUpTo = node => {
  const pool = node.options.map(o => o.v), out = [];
  const k = 1 + Math.floor(rnd() * node.max);
  while (out.length < k && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
};
const randomPick = node => node.type === 'multi'
  ? (node.max ? pickUpTo(node) : node.options.filter(() => rnd() < 0.4).map(o => o.v).concat(node.options[0].v).filter((v, i, a) => a.indexOf(v) === i))
  : node.options[Math.floor(rnd() * node.options.length)].v;

// Каждое второе прохождение иногда жмёт «Не знаю, пропустить» (с вероятностью 25% на пропускаемом вопросе)
const skippingPick = (node, ans) => (node.skippable && rnd() < 0.25 ? SKIP : randomPick(node, ans));

const examples = {}; // направление → пример пути, где оно итог №1
const N = 50000, lens = {}, top1 = Object.fromEntries(FIDS.map(f => [f, 0])), groupsHit = {};
let sum = 0, skipWalks = 0, skipsTotal = 0;
for (let i = 0; i < N; i++) {
  const ans = walk(i % 2 ? skippingPick : randomPick);
  const skips = ans.filter(a => a.v === SKIP);
  if (skips.length) { skipWalks++; skipsTotal += skips.length; }
  const L = answered(ans);
  lens[L] = (lens[L] || 0) + 1; sum += L;
  if (L < MIN || L > MAX) err(`путь длиной ${L}: ${ans.map(a => a.id + (a.v === SKIP ? '(пропуск)' : '')).join(' → ')}`);
  const last = ans[ans.length - 1];
  if (!last || last.id !== 'q_lang') err(`тест оборвался не на q_lang: ${ans.map(a => a.id).join(' → ')}`);
  ans.forEach((a, k) => { if (a.v === SKIP && ans[k + 1] && ans[k + 1].id !== NODES[a.id].skip) err(`после пропуска ${a.id} пришёл ${ans[k + 1].id}, а не ${NODES[a.id].skip}`); });
  let r;
  try { r = A.result(ans); A.why(FIDS[i % FIDS.length], ans); } catch (e) { err(`result/why упал: ${e.message}`); continue; }
  if (r.top.length !== 3 || r.fields.length !== FIDS.length) err('result: неверный формат');
  if (!r.eng || !r.budget) err('result: нет eng/budget');
  if (Object.values(r.answers).includes(SKIP) || r.subjects.includes(SKIP)) err('result: в answers/subjects попал @skip');
  if (!top1[r.top[0].id]) examples[r.top[0].id] = ans.map(a => a.id).join('→');
  top1[r.top[0].id]++;
  const g = groupOf(ans);
  if (!g) err(`путь без группы: ${ans.map(a => a.id).join(' → ')}`);
  groupsHit[g] = (groupsHit[g] || 0) + 1;
}
FIDS.filter(f => !top1[f]).forEach(f => err(`при случайных ответах ${f} ни разу не стало №1`));
// Пропуск не должен давать баллов
const sc = A.scores([{ id: 'start', v: SKIP }, { id: 'q_subject', v: SKIP }]);
if (Object.values(sc).some(x => x !== 0)) err('scores: пропуск дал баллы');

// ---- 4. Целевые прохождения: каждое направление может стать итогом №1 ----
// Поиск в глубину: если у вопроса есть варианты с весом f — берём лучший из них, иначе перебираем все варианты.
const unreachable = [];
function seek(f, ans, budget) {
  const node = A.nextQuestion(ans);
  if (!node) return A.result(ans).top[0].id === f ? ans : null;
  if (budget.n-- <= 0) return null;
  if (node.type === 'multi' && !node.max) return seek(f, [...ans, { id: node.id, v: [node.options[0].v] }], budget);
  const score = o => (o.w[f] || 0) * 10 - Math.max(0, ...Object.entries(o.w).filter(([k]) => k !== f).map(([, w]) => w));
  const withF = node.options.filter(o => o.w[f] > 0);
  const cands = withF.length ? [withF.reduce((b, o) => (score(o) > score(b) ? o : b))] : node.options;
  const asV = o => (node.max ? [o.v] : o.v); // у вопросов «до 3» — один вариант массивом
  for (const o of cands) { const r = seek(f, [...ans, { id: node.id, v: asV(o) }], budget); if (r) return r; }
  return null;
}
for (const f of FIDS) {
  if (examples[f]) continue; // уже встретилось при случайных ответах
  const ans = seek(f, [], { n: 20000 });
  if (ans) examples[f] = ans.map(a => a.id).join('→');
  else unreachable.push(f);
}
unreachable.forEach(u => err(`направление недостижимо как №1: ${u}`));

// ---- 5. Родительский режим (public/js/adaptive-parent.js): тексты для каждого узла, без «ты» и без первого лица ----
let parentInfo = 'нет файла adaptive-parent.js';
if (fs.existsSync(path.join(__dirname, '..', 'public', 'js', 'adaptive-parent.js'))) {
  vm.runInContext(js('adaptive-parent.js'), ctx);
  const P = A.PARENT;
  const RU_BAD = /(^|[^а-яё])(ты|тебе|тебя|твой|твоя|твоё|твои|твоих|тобой|я|мне|меня|мой|моя|моё|мои|моим|моей|моего|моих|сын|дочь|сына|дочери|он|она)(?=[^а-яё]|$)/i;
  const EN_BAD = /\b(I|me|my|myself|I’d|I’m|son|daughter|he|she|his|her)\b/;
  const UZ_BAD = /(^|[^a-zʼöğşç])(men|mening|menga|meni|özim|sen|seni|sening|senga|öğlingiz|qizingiz)(?=[^a-zʼöğşç]|$)/i;
  const checkP = (t, where) => {
    txt(t, where);
    if (!t) return;
    if (RU_BAD.test(t.ru || '')) err(`${where}: в RU «ты»/первое лицо/род: «${t.ru}»`);
    if (EN_BAD.test(t.en || '')) err(`${where}: в EN первое лицо/род: «${t.en}»`);
    if (UZ_BAD.test(t.uz || '')) err(`${where}: в UZ первое лицо/«sen»: «${t.uz}»`);
  };
  let nQ = 0, nO = 0;
  for (const [id, n] of Object.entries(NODES)) {
    if (!n.duel && !P.Q[id]) { err(`родитель: нет текста вопроса ${id}`); continue; }
    const view = P.forParent(n);
    checkP(view.q, `родитель ${id}.q`); nQ++;
    if (view.hint) checkP(view.hint, `родитель ${id}.hint`);
    for (const o of view.options.concat(view.extra ? [view.extra] : [])) { checkP(o.t, `родитель ${id}.${o.v}`); nO++; }
    // те же v, веса и переходы
    view.options.forEach((o, i) => { if (o.v !== n.options[i].v || o.w !== n.options[i].w || o.next !== n.options[i].next) err(`родитель ${id}: вариант ${o.v} отличается от дерева`); });
    if (view.next !== n.next) err(`родитель ${id}: next отличается`);
  }
  for (const [id, p] of Object.entries(P.Q)) {
    if (!NODES[id]) { err(`родитель: лишний узел ${id}`); continue; }
    for (const v of Object.keys(p.o || {})) if (!(NODES[id].options || []).some(o => o.v === v) && !(NODES[id].extra && NODES[id].extra.v === v)) err(`родитель ${id}: нет варианта ${v}`);
  }
  FIDS.forEach(f => P.DAY[f] || err(`родитель: нет DAY.${f}`));
  Object.keys(P.DAY).forEach(f => FIELDS[f] || err(`родитель: DAY.${f} — нет в FIELDS`));
  Object.entries(P.UI).forEach(([k, t]) => txt(t, `родитель UI.${k}`));
  // Сравнимость: одинаковые ответы родителя и ребёнка дают одинаковый итог, why() отдаёт тексты для родителя
  seed = 777;
  for (let i = 0; i < 300; i++) {
    const ans = walk(randomPick);
    const r = A.result(ans);
    P.why(r.top[0].id, ans).forEach(it => txt(it.t, 'родитель why'));
  }
  parentInfo = `вопросов ${nQ}, вариантов ${nO}, своих текстов вариантов ${Object.values(P.Q).reduce((s, p) => s + Object.keys(p.o || {}).length, 0)}, DAY ${Object.keys(P.DAY).length}, UI ${Object.keys(P.UI).length}`;
}

// ---- Отчёт ----
const nGroup = Object.values(GROUPS).reduce((s, g) => s + g.nodes.length, 0);
const nSkip = Object.keys(NODES).filter(id => Object.values(NODES).some(m => m.skip === id)).length;
const nDuel = Object.keys(DUELS).length + 1;
console.log(`Узлов: ${Object.keys(NODES).length} (широких ${Object.keys(NODES).length - nGroup - nSkip - nDuel - 3}, замещающих при пропуске ${nSkip}, в группах ${nGroup}, дуэлей ${nDuel}, для вузов 3)`);
console.log(`Длина пути по графу (отвеченные вопросы): ${lo}–${hi}; случайных прохождений: ${N}, средняя ${(sum / N).toFixed(1)}, распределение ${JSON.stringify(lens)}`);
console.log(`Прохождений с пропусками: ${skipWalks}, пропусков всего: ${skipsTotal}`);
console.log(`Направлений: ${FIDS.length}, достижимы как №1 целевым путём: ${FIDS.length - unreachable.length}`);
console.log(`Группы после широких вопросов (случайные ответы): ${JSON.stringify(groupsHit)}`);
console.log(`Итог №1 при случайных ответах: ${Object.entries(top1).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' ')}`);
console.log(`Родительский режим: ${parentInfo}`);
console.log(errors.length ?`ОШИБКИ (${errors.length}):\n  ` + [...new Set(errors)].slice(0, 50).join('\n  ') : 'Ошибок нет');
process.exit(errors.length ? 1 : 0);
