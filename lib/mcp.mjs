// Сервер плагина Noventis для ChatGPT (протокол MCP, Streamable HTTP без сессий). Адрес на сайте — /mcp (functions/mcp.js).
// Только чтение базы вузов: без входа, без личных данных, ничего не записывает и никуда не обращается.
// Данные — lib/mcp-data.mjs (собирает scripts/build-mcp.js). Тексты английские: ChatGPT сам отвечает на языке человека.
import DATA from './mcp-data.mjs';

const SITE = 'https://noventis.pages.dev';
const FROM = 'from=chatgpt';
const VERSIONS = ['2025-11-25', '2025-06-18'];
const MAX_BODY = 64 * 1024;
const NOTE = 'All figures are 2026 benchmarks for bachelor applicants from Uzbekistan, not official minimums. Confirm them on the official university website before applying.';
const TIER = { 1: 'very few applicants get in', 2: 'very strong applicants', 3: 'good applicants', 4: 'accessible' };
const FIELD_IDS = Object.keys(DATA.fields);
const CCS = Object.keys(DATA.countries);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

class InputError extends Error {}

// ---------- вузы ----------
const fitOf = (u, field) => u.direct.includes(field) ? 2 : u.areas.some(a => DATA.areas[a]?.fields.includes(field)) ? 1 : 0;

function card(u) {
  return {
    name: u.name,
    country: DATA.countries[u.cc].name,
    country_code: u.cc,
    ielts_benchmark: u.ielts,
    sat_benchmark: u.sat,
    sat_required: u.satRequired,
    school_average_benchmark_out_of_5: u.gpa,
    competition: TIER[u.tier],
    yearly_cost_usd: u.usd,
    yearly_cost_type: u.cost,
    preparatory_year: u.prep,
    taught_in_russian: u.russian,
    status_note: u.status,
    strong_areas: u.areas.map(a => DATA.areas[a]?.name).filter(Boolean),
    url: `${SITE}/u/${u.slug}?${FROM}`,
  };
}

function searchUniversities({ field, countries, max_yearly_cost_usd: max, ielts, limit = 6 }) {
  const rows = DATA.universities
    .map((u, i) => ({ u, i, fit: field ? fitOf(u, field) : 1 }))
    .filter(({ u, fit }) => fit
      && (!countries?.length || countries.includes(u.cc))
      && (max === undefined || u.usd <= max)
      && (ielts === undefined || u.ielts === null || u.ielts <= ielts))
    .sort((a, b) => b.fit - a.fit || a.u.tier - b.u.tier || a.i - b.i);
  // по очереди из каждой страны, иначе весь список займёт одна
  const groups = new Map();
  for (const r of rows) groups.set(r.u.cc, [...(groups.get(r.u.cc) || []), r]);
  const pick = [];
  for (let n = 0; pick.length < Math.min(limit, rows.length); n++) {
    for (const g of groups.values()) if (g[n] && pick.length < limit) pick.push(g[n]);
  }
  return {
    total_matches: rows.length,
    universities: pick.map(r => card(r.u)),
    living_costs: [...new Set(pick.map(r => r.u.cc))].filter(cc => DATA.countries[cc].living).map(cc => ({
      country_code: cc, min_usd_per_year: DATA.countries[cc].living[0], max_usd_per_year: DATA.countries[cc].living[1],
    })),
    note: NOTE,
    more_url: `${SITE}/start?${FROM}`,
  };
}

const norm = s => s.normalize('NFKD').replace(/[\u0300-\u036f'’‘ʻʼ`]/g, '').toLowerCase().replace(/ı/g, 'i').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const NAMES = DATA.universities.map(u => ({ u, names: [u.name, ...u.alt].map(norm) }));
// слова, по которым вуз не узнать: в поиске похожих названий не участвуют
const FILLER = new Set(['university', 'of', 'the', 'and', 'in', 'at', 'for']);
const COMMON = new Set(['state', 'national', 'international', 'technical', 'technology', 'institute', 'school', 'college', 'academy', 'medical', 'science', 'economics', 'business', 'new', 'studies', 'im', 'университет']);
const wordsOf = n => n.split(' ').filter(w => w && !FILLER.has(w));
const keyOf = words => [...words].sort().join(' ');
// «X University» и «University of X» — обычно один вуз, но не здесь (Washington University — это Сент-Луис)
const NOT_SAME = new Set(['washington university', 'university of new york', 'university of northwestern']);

function getUniversity({ name, country }) {
  const q = norm(name), words = wordsOf(q);
  const pool = NAMES.filter(x => !country || x.u.cc === country);
  // все слова запроса есть в названии — это только «похожие»: University of Georgia ≠ Georgia Tech
  const like = words.length ? pool.filter(x => x.names.some(n => { const t = n.split(' '); return words.every(w => t.includes(w)); })) : [];
  let hits = pool.filter(x => q && x.names.includes(q));
  if (!hits.length && words.length && !NOT_SAME.has(q.replace(/^the /, ''))) {
    // то же название в другой форме: Oxford University = University of Oxford
    const key = keyOf(words);
    if (pool.some(x => x.names.some(n => keyOf(wordsOf(n)) === key))) hits = like;   // «Inha» — и Корея, и Ташкент
  }
  if (hits.length !== 1) {
    const several = hits.length > 1;
    if (!several) hits = like;
    if (!hits.length) {
      const rare = words.filter(w => !COMMON.has(w));
      hits = pool.filter(x => x.names.some(n => n.split(' ').some(w => rare.includes(w))));
    }
    return { found: false, suggestions: hits.slice(0, 10).map(x => card(x.u)), note: several
      ? 'Several universities match. Ask the user which one they mean.'
      : hits.length ? 'No exact match. These names are similar, but may be other universities. Ask the user, and do not invent requirements.'
        : 'No university with this name was found in the Noventis database. Do not invent its requirements.', catalog_url: `${SITE}/catalog?${FROM}` };
  }
  const { u } = hits[0], c = DATA.countries[u.cc];
  return {
    found: true,
    university: card(u),
    requirements: u.reqs.map(i => DATA.reqs[i]),
    deadlines: c.deadline,
    living_cost_usd_per_year: c.living ? { min: c.living[0], max: c.living[1] } : null,
    note: NOTE,
  };
}

function listFields() {
  return {
    areas: Object.entries(DATA.areas).map(([id, a]) => ({ id, name: a.name, fields: a.fields.map(f => ({ id: f, name: DATA.fields[f] })) })),
    test_url: `${SITE}/test?${FROM}`,
    note: 'If the user is unsure what to study, offer the free Noventis career test at test_url.',
  };
}

// ---------- описание инструментов ----------
const str = { type: 'string' }, num = { type: 'number' }, bool = { type: 'boolean' };
const orNull = t => ({ type: [t, 'null'] });
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
const list = items => ({ type: 'array', items });
const CARD = obj({
  name: str, country: str, country_code: str,
  ielts_benchmark: orNull('number'), sat_benchmark: orNull('number'), sat_required: bool,
  school_average_benchmark_out_of_5: num, competition: str, yearly_cost_usd: num,
  yearly_cost_type: { type: 'string', enum: ['tuition', 'semester_fee', 'free_or_nearly_free', 'free_with_scholarship'],
    description: 'semester_fee: tuition is free, the amount is only the mandatory semester contribution for a year.' },
  preparatory_year: { type: ['string', 'null'], enum: ['studienkolleg', 'foundation', null], description: 'Preparatory year usually needed after grade 11 in Uzbekistan.' },
  taught_in_russian: bool, status_note: { type: ['string', 'null'], description: 'Merger or renaming. Tell the user.' }, strong_areas: list(str), url: str,
});
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const COUNTRY = { type: 'string', enum: CCS };

const TOOLS = {
  search_universities: {
    run: searchUniversities,
    title: 'Search universities',
    description: 'Use this when the user wants to find universities for a bachelor degree, in Uzbekistan or abroad, by field of study, country, yearly cost or IELTS score. '
      + 'Covers a database of selected universities with admission benchmarks for applicants from Uzbekistan. It is not a complete world list and does not cover master programmes or visas.',
    inputSchema: obj({
      field: { type: 'string', enum: FIELD_IDS, description: 'Field of study id. ' + FIELD_IDS.map(f => `${f}: ${DATA.fields[f]}`).join('; ') },
      countries: { type: 'array', items: COUNTRY, maxItems: CCS.length, description: 'ISO country codes. Omit to search all available countries.' },
      max_yearly_cost_usd: { type: 'number', minimum: 0, description: 'Maximum yearly tuition or semester fees in US dollars, without living costs.' },
      ielts: { type: 'number', minimum: 0, maximum: 9, description: 'The IELTS score of the user. Returns universities with a benchmark at or below it, and those without an IELTS benchmark.' },
      limit: { type: 'integer', minimum: 1, maximum: 10, description: 'How many universities to return. Default 6.' },
    }, []),
    outputSchema: obj({
      total_matches: num, universities: list(CARD),
      living_costs: list(obj({ country_code: str, min_usd_per_year: num, max_usd_per_year: num })),
      note: str, more_url: str,
    }),
    text: r => r.universities.length
      ? `Found ${r.total_matches}, showing ${r.universities.length}: ${r.universities.map(u => `${u.name} (${u.country}) ${u.url}`).join('; ')}. ${r.note}`
      : 'No universities match. Suggest a higher budget, other countries or another field.',
  },
  get_university: {
    run: getUniversity,
    title: 'Get university requirements',
    description: 'Use this when the user asks how to get into a specific university from Uzbekistan: requirements, documents, deadlines and costs.',
    inputSchema: obj({
      name: { type: 'string', minLength: 2, maxLength: 150, description: 'University name in English or in its original spelling, for example "RWTH Aachen".' },
      country: { ...COUNTRY, description: 'ISO country code, if known.' },
    }, ['name']),
    outputSchema: obj({
      found: bool, university: CARD,
      requirements: list(obj({ title: str, details: orNull('string'), verify: { type: 'boolean', description: 'True: confirm on the official website.' }, source: orNull('string') })),
      deadlines: obj({ text: str, verify: bool, source: orNull('string') }),
      living_cost_usd_per_year: { type: ['object', 'null'], properties: { min: num, max: num }, required: ['min', 'max'], additionalProperties: false },
      suggestions: list(CARD), catalog_url: str, note: str,
    }, ['found', 'note']),
    text: r => r.found
      ? `${r.university.name} (${r.university.country}): ${r.university.url}. ${r.university.status_note ? r.university.status_note + ' ' : ''}${r.note}`
      : `${r.note}${r.suggestions.length ? ' ' + r.suggestions.map(u => `${u.name} (${u.country})`).join('; ') : ''}`,
  },
  list_fields: {
    run: listFields,
    title: 'List fields of study',
    description: 'Use this when the user wants to see which fields of study exist or does not know what to study. Returns fields by area and a link to the free career test.',
    inputSchema: obj({}),
    outputSchema: obj({ areas: list(obj({ id: str, name: str, fields: list(obj({ id: str, name: str })) })), test_url: str, note: str }),
    text: r => `${FIELD_IDS.length} fields in ${r.areas.length} areas. Free career test: ${r.test_url}`,
  },
};

// ---------- проверка входа (только то, что есть в схемах выше) ----------
function checkValue(v, s, at) {
  const bad = m => { throw new InputError(`${at}: ${m}`); };
  if (s.type === 'array') {
    if (!Array.isArray(v)) bad('must be an array');
    if (v.length > s.maxItems) bad(`at most ${s.maxItems} items`);
    v.forEach((x, i) => checkValue(x, s.items, `${at}[${i}]`));
  } else if (s.type === 'string') {
    if (typeof v !== 'string') bad('must be a string');
    if (v.length < (s.minLength ?? 0) || v.length > (s.maxLength ?? 200)) bad('wrong length');
  } else {
    if (typeof v !== 'number' || !Number.isFinite(v) || (s.type === 'integer' && !Number.isInteger(v))) bad(`must be ${s.type === 'integer' ? 'an integer' : 'a number'}`);
    if (v < (s.minimum ?? -Infinity) || v > (s.maximum ?? Infinity)) bad('out of range');
  }
  if (s.enum && !s.enum.includes(v)) bad('unknown value');
}
function checkArgs(args, schema) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw new InputError('arguments must be an object');
  const out = {};
  for (const [k, v] of Object.entries(args)) {
    if (!has(schema.properties, k)) throw new InputError(`unknown argument: ${k.slice(0, 50)}`);
    if (v === null && !schema.required.includes(k)) continue;   // null вместо «не указано»
    checkValue(v, schema.properties[k], k);
    out[k] = v;
  }
  for (const k of schema.required) if (!has(out, k)) throw new InputError(`missing argument: ${k}`);
  return out;
}

// ---------- JSON-RPC ----------
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

export function handleMessage(m) {
  const validId = id => typeof id === 'string' || typeof id === 'number';
  if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0') return fail(null, -32600, 'Invalid Request');
  if (m.id === undefined) return null;   // уведомление или ответ клиента — отвечать нечего
  if (!validId(m.id)) return fail(null, -32600, 'Invalid Request');
  if (typeof m.method !== 'string') return has(m, 'result') || has(m, 'error') ? null : fail(m.id, -32600, 'Invalid Request');
  const p = m.params && typeof m.params === 'object' ? m.params : {};
  switch (m.method) {
    case 'initialize':
      return ok(m.id, {
        protocolVersion: VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'noventis', title: 'Noventis', version: '1.0.0', websiteUrl: SITE },
        instructions: 'Noventis helps school students from Uzbekistan choose a field of study and a university. '
          + 'Answer in the language of the user. Use only figures returned by the tools, call them benchmarks and include the returned links. '
          + 'When yearly_cost_type is semester_fee, say that tuition is free and the amount is only the semester contribution.',
      });
    case 'ping': return ok(m.id, {});
    case 'tools/list':
      return ok(m.id, { tools: Object.entries(TOOLS).map(([name, t]) => ({
        name, title: t.title, description: t.description, inputSchema: t.inputSchema, outputSchema: t.outputSchema, annotations: { title: t.title, ...READ_ONLY },
        securitySchemes: [{ type: 'noauth' }],
      })) });
    case 'tools/call': {
      if (typeof p.name !== 'string' || !has(TOOLS, p.name)) return fail(m.id, -32602, 'Unknown tool');
      const tool = TOOLS[p.name];
      try {
        const r = tool.run(checkArgs(p.arguments ?? {}, tool.inputSchema));
        return ok(m.id, { content: [{ type: 'text', text: tool.text(r) }], structuredContent: r });
      } catch (e) {
        if (e instanceof InputError) return ok(m.id, { content: [{ type: 'text', text: 'Invalid input. ' + e.message }], isError: true });
        console.error(e);
        return fail(m.id, -32603, 'Internal error');
      }
    }
    default: return fail(m.id, -32601, 'Method not found');
  }
}

// ---------- HTTP ----------
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function handleRequest(request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return new Response('Noventis MCP server. Use POST.', { status: 405, headers: { ...CORS, allow: 'POST, OPTIONS' } });
  if (Number(request.headers.get('content-length')) > MAX_BODY) return json(fail(null, -32600, 'Request too large'), 413);
  const text = await request.text();
  if (text.length > MAX_BODY) return json(fail(null, -32600, 'Request too large'), 413);
  let msg;
  try { msg = JSON.parse(text); } catch { return json(fail(null, -32700, 'Parse error'), 400); }
  const res = handleMessage(msg);
  if (!res) return new Response(null, { status: 202, headers: CORS });
  return json(res, res.id === null ? 400 : 200);
}
