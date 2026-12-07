// Данные для плагина ChatGPT: lib/mcp-data.mjs из той же базы, что и сайт (data.js, abroad.js, unis-data.js, start-data.js), тексты — английские.
// Запуск: npm run gen:mcp — после любой правки вузов, направлений или требований. test/mcp.test.mjs падает, если файл устарел.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const JS = path.join(__dirname, '..', 'public', 'js');
const OUT = path.join(__dirname, '..', 'lib', 'mcp-data.mjs');

// российские вузы в базе записаны кириллицей — для ChatGPT даём английское название, ищем по обоим
const EN_NAMES = {
  'МГИМО': 'MGIMO University', 'МГУ им. Ломоносова': 'Lomonosov Moscow State University (MSU)', 'ВШЭ': 'HSE University (Higher School of Economics)',
  'МФТИ': 'Moscow Institute of Physics and Technology (MIPT)', 'ИТМО': 'ITMO University', 'МГТУ им. Баумана': 'Bauman Moscow State Technical University',
  'СПбГУ': 'Saint Petersburg State University (SPbU)', 'Сеченовский университет': 'Sechenov University', 'НГУ (Новосибирск)': 'Novosibirsk State University (NSU)',
  'Губкинский университет': 'Gubkin University', 'РЭУ им. Плеханова': 'Plekhanov Russian University of Economics', 'РУДН': 'RUDN University',
  'УрФУ': 'Ural Federal University (UrFU)', 'Казанский федеральный университет': 'Kazan Federal University', 'Томский политехнический университет': 'Tomsk Polytechnic University',
};
// другие привычные названия: люди пишут «TUM», а в базе «TU München»
const ALIASES = {
  'MIT': ['Massachusetts Institute of Technology'], 'Caltech': ['California Institute of Technology'], 'University of Pennsylvania': ['UPenn'],
  'UC Berkeley': ['University of California, Berkeley'], 'UCLA': ['University of California, Los Angeles'], 'UC San Diego': ['UCSD', 'University of California, San Diego'],
  'New York University': ['NYU'], 'Georgia Tech': ['Georgia Institute of Technology'], 'Penn State': ['Pennsylvania State University'], 'Carnegie Mellon University': ['CMU'],
  'University of Illinois Urbana-Champaign': ['UIUC'], 'University of British Columbia': ['UBC'],
  'London School of Economics': ['LSE', 'London School of Economics and Political Science'], 'UCL': ['University College London'], 'King’s College London': ['KCL'],
  'TU München': ['TUM', 'Technical University of Munich', 'TU Munich'], 'LMU München': ['LMU Munich', 'Ludwig Maximilian University of Munich', 'University of Munich'],
  'Karlsruhe Institute of Technology': ['KIT'], 'TU Berlin': ['Technical University of Berlin', 'Technische Universität Berlin'],
  'Free University of Berlin': ['Freie Universität Berlin', 'FU Berlin'], 'TU Dresden': ['Technical University of Dresden', 'Dresden University of Technology'],
  'TU Wien': ['Vienna University of Technology', 'TU Vienna'], 'ETH Zürich': ['Swiss Federal Institute of Technology Zurich'], 'TU Delft': ['Delft University of Technology'],
  'Politecnico di Milano': ['Polytechnic University of Milan'], 'Politecnico di Torino': ['Polytechnic University of Turin'], 'Seoul National University': ['SNU'],
  'Sungkyunkwan University': ['SKKU'], 'Hankuk University of Foreign Studies': ['HUFS'], 'HKUST': ['Hong Kong University of Science and Technology'],
  'University of Hong Kong': ['HKU'], 'Hong Kong PolyU': ['Hong Kong Polytechnic University'], 'NUS Singapore': ['National University of Singapore', 'NUS'],
  'Nanyang Technological University': ['NTU'], 'Universiti Malaya': ['University of Malaya'],
  'UNSW Sydney': ['University of New South Wales', 'UNSW'], 'Australian National University': ['ANU'], 'University of Technology Sydney': ['UTS'],
  'Kazakh-British Technical University': ['KBTU'], 'Westminster International University in Tashkent': ['WIUT'], 'Inha University in Tashkent': ['IUT'],
  'Turin Polytechnic University in Tashkent': ['TTPU'], 'Management Development Institute of Singapore, Tashkent': ['MDIST', 'MDIS Tashkent'],
  'University of World Economy and Diplomacy': ['UWED'], 'Tashkent University of Information Technologies': ['TUIT', 'ТУИТ'], 'Tashkent State University of Law': ['TSUL'],
  'National University of Uzbekistan': ['NUUz', 'НУУз'],
  'RWTH Aachen': ['RWTH', 'RWTH Aachen University', 'Aachen University'], 'Imperial College London': ['Imperial', 'Imperial College'], 'KTH Royal Institute of Technology': ['KTH'],
  'Michigan State University': ['MSU'], 'WU Vienna University of Economics and Business': ['WU Vienna', 'Vienna University of Economics and Business'],
  'Middle East Technical University (ODTÜ)': ['METU', 'ODTÜ', 'Middle East Technical University'], 'İTÜ — Istanbul Technical University': ['ITU', 'Istanbul Technical University'],
  'ELTE — Eötvös Loránd University': ['ELTE', 'Eötvös Loránd University'],
  'University College Dublin': ['UCD'], 'Universiti Teknologi Malaysia': ['UTM'], 'Universiti Putra Malaysia': ['UPM'], 'Budapest University of Technology and Economics': ['BME'],
  'Tashkent State University of Economics': ['TSUE'], 'Humboldt University of Berlin': ['HU Berlin'], 'Central Asian University': ['Akfa University'],
  'Tashkent Medical Academy': ['TMA', 'Tashkent State Medical University'], 'University of Adelaide': ['Adelaide University'],
  // российские: имя в базе — кириллицей
  'МГИМО': ['MGIMO'], 'МГУ им. Ломоносова': ['МГУ', 'MSU', 'Lomonosov Moscow State University', 'Moscow State University'], 'ВШЭ': ['HSE', 'HSE University', 'Higher School of Economics'],
  'МФТИ': ['MIPT', 'Moscow Institute of Physics and Technology'], 'МГТУ им. Баумана': ['МГТУ', 'Бауманка', 'Bauman University'],
  'СПбГУ': ['SPbU', 'Saint Petersburg State University', 'St Petersburg State University'], 'НГУ (Новосибирск)': ['НГУ', 'NSU', 'Novosibirsk State University'],
  'РЭУ им. Плеханова': ['РЭУ', 'Plekhanov University'], 'УрФУ': ['UrFU', 'Ural Federal University'],
};
// вузы, которые объединили или переименовали (сверка 2026-12): закрытые не показываем, у остальных — пояснение
const CLOSED = new Set(['Akfa University', 'Tashkent State Dental Institute', 'Tashkent Pediatric Medical Institute']);
const STATUS = {
  'Tashkent Medical Academy': 'In 2025 it was merged with the dental and pediatric institutes into Tashkent State Medical University. The figures are for the former academy: confirm them with the new university.',
  'University of Adelaide': 'Since January 2026 it is part of Adelaide University. The figures are for the former university: confirm them with the new one.',
};

function build() {
  const ctx = { console, Intl };
  vm.createContext(ctx);
  const run = f => vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });
  vm.runInContext("var LANG = 'en'; var window = this; var tx = v => (!v || typeof v !== 'object') ? (v ?? '') : (v.en ?? v.ru ?? '');", ctx);
  ['data.js', 'abroad.js', 'unis-data.js', 'start-data.js', 'uni-page.js'].forEach(run);
  const { UNIS, FIELDS, AREAS, COUNTRIES, uniFeeOnly, START, uniSlug, tx } =
    vm.runInContext('({ UNIS, FIELDS, AREAS, COUNTRIES, uniFeeOnly, START: window.START, uniSlug: window.uniSlug, tx })', ctx);

  for (const n of [...Object.keys(EN_NAMES), ...Object.keys(ALIASES), ...CLOSED, ...Object.keys(STATUS)]) if (!UNIS.some(u => u[0] === n)) throw new Error('нет такого вуза в базе: ' + n);

  const countries = {};
  for (const cc of new Set(UNIS.map(u => u[1]))) {
    const c = COUNTRIES.find(x => x.cc === cc);
    const tpl = START.requirementsTemplate([UNIS.find(u => u[1] === cc)]);
    const d = tpl.deadlines[0];
    countries[cc] = {
      name: tx(START.NAMES[cc]),
      living: c ? [c.live[0] * 12, c.live[1] * 12] : null,
      deadline: { text: tx(d.text), verify: !!d.check, source: d.src || null },
    };
  }

  const areas = Object.fromEntries(Object.entries(AREAS).map(([id, a]) => [id, { name: tx(a.t), fields: [...a.f] }]));
  const fields = Object.fromEntries(Object.entries(FIELDS).map(([id, f]) => [id, tx(f.name)]));

  // одинаковые требования (документы и т. п.) храним один раз: у вуза — номера в reqs
  const reqs = [], reqIdx = new Map();
  const universities = UNIS.filter(u => !CLOSED.has(u[0])).map(u => {
    const flags = u[6].split(' ').filter(Boolean);
    const items = START.requirementsTemplate([u]).items.filter(i => i.id !== 'cost').map(i => {
      const r = { title: tx(i.title), details: tx(i.text) || null, verify: !!i.check, source: i.src || null };
      const key = JSON.stringify(r);
      if (!reqIdx.has(key)) { reqIdx.set(key, reqs.length); reqs.push(r); }
      return reqIdx.get(key);
    });
    const usd = Math.round(u[7] * 1000);
    const cyr = /[а-яё]/i.test(u[0]);
    if (cyr && !EN_NAMES[u[0]]) throw new Error('нет английского названия в EN_NAMES: ' + u[0]);
    return {
      name: cyr ? EN_NAMES[u[0]] : u[0], alt: [...(cyr ? [u[0]] : []), ...(ALIASES[u[0]] || [])], cc: u[1], slug: uniSlug(u), ielts: u[2], sat: u[3], satRequired: flags.includes('sat'), gpa: u[4], tier: u[5],
      prep: flags.includes('s') ? 'studienkolleg' : flags.includes('f') ? 'foundation' : null,
      russian: flags.includes('ru'), usd, cost: !usd ? (u[1] === 'SA' ? 'free_with_scholarship' : 'free_or_nearly_free') : uniFeeOnly(u) ? 'semester_fee' : 'tuition',
      areas: u[8].split(' '), status: STATUS[u[0]] || null,
      direct: Object.keys(FIELDS).filter(f => FIELDS[f].world.some(([n]) => n === u[0]) || FIELDS[f].uz.includes(u[0])),
      reqs: items,
    };
  });

  return '// Сгенерировано scripts/build-mcp.js (npm run gen:mcp). Руками не править.\n'
    + 'export default ' + JSON.stringify({ countries, areas, fields, reqs, universities }, null, 0)
      .replace(/\},\{"name"/g, '},\n{"name"') + ';\n';
}

module.exports = { build, OUT };

if (require.main === module) {
  const text = build();
  fs.writeFileSync(OUT, text);
  console.log(`lib/mcp-data.mjs: ${(text.length / 1024).toFixed(0)} КБ`);
}
