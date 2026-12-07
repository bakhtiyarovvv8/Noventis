// Тесты плагина ChatGPT (lib/mcp.mjs). Запуск: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { handleMessage, handleRequest } from '../lib/mcp.mjs';
import DATA from '../lib/mcp-data.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { build, OUT } = createRequire(import.meta.url)('../scripts/build-mcp.js');
const rpc = (method, params, id = 1) => handleMessage({ jsonrpc: '2.0', id, method, params });
const tools = rpc('tools/list').result.tools;

// проверка ответа по объявленной outputSchema
function valid(v, s, at = '$') {
  const types = [].concat(s.type);
  const t = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
  assert.ok(types.includes(t), `${at}: ${t}, ожидали ${types}`);
  if (s.enum) assert.ok(s.enum.includes(v), `${at}: ${v}`);
  if (t === 'array') v.forEach((x, i) => valid(x, s.items, `${at}[${i}]`));
  if (t === 'object') {
    for (const k of s.required) assert.ok(k in v, `${at}: нет ${k}`);
    for (const k of Object.keys(v)) { assert.ok(s.properties[k], `${at}: лишнее ${k}`); valid(v[k], s.properties[k], `${at}.${k}`); }
  }
}
const use = (name, args) => {
  const r = rpc('tools/call', { name, arguments: args }).result;
  assert.ok(!r.isError, r.content[0].text);
  valid(r.structuredContent, tools.find(t => t.name === name).outputSchema);
  return r.structuredContent;
};

test('lib/mcp-data.mjs совпадает с базой сайта (иначе npm run gen:mcp)', () => {
  assert.equal(fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'), build());
});

test('initialize, ping, уведомления, неизвестный метод', () => {
  assert.equal(rpc('initialize', { protocolVersion: '2025-06-18' }).result.protocolVersion, '2025-06-18');
  assert.equal(rpc('initialize', { protocolVersion: '1999-01-01' }).result.protocolVersion, '2025-11-25');
  assert.deepEqual(rpc('ping', undefined, 0), { jsonrpc: '2.0', id: 0, result: {} });
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.equal(rpc('resources/list').error.code, -32601);
  for (const bad of [null, [], 'x', { id: 1, method: 'ping' }, { jsonrpc: '2.0', id: null, method: 'ping' }]) assert.equal(handleMessage(bad).error.code, -32600);
});

test('инструменты только читают', () => {
  assert.deepEqual(tools.map(t => t.name), ['search_universities', 'get_university', 'list_fields']);
  for (const t of tools) {
    assert.equal(t.annotations.readOnlyHint, true); assert.equal(t.annotations.destructiveHint, false); assert.equal(t.annotations.openWorldHint, false);
  }
});

test('поиск: страна, направление, бюджет, IELTS, лимит', () => {
  const r = use('search_universities', { field: 'it', countries: ['DE', 'KR'], max_yearly_cost_usd: 5000, ielts: 6.5 });
  assert.ok(r.universities.length > 0 && r.universities.length <= 6);
  for (const u of r.universities) {
    assert.ok(['DE', 'KR'].includes(u.country_code)); assert.ok(u.yearly_cost_usd <= 5000); assert.ok(u.ielts_benchmark === null || u.ielts_benchmark <= 6.5);
  }
  assert.equal(use('search_universities', { limit: 2 }).universities.length, 2);
  assert.equal(use('search_universities', {}).total_matches, DATA.universities.length);
  assert.ok(new Set(use('search_universities', { field: 'it' }).universities.map(u => u.country_code)).size > 1, 'не одна страна');
  assert.equal(use('search_universities', { countries: ['US'], max_yearly_cost_usd: 1, ielts: 0 }).universities.length, 0);
  assert.equal(use('search_universities', { field: 'it', ielts: null }).universities.length, 6);
});

test('каждое направление что-то находит', () => {
  for (const field of Object.keys(DATA.fields)) assert.ok(use('search_universities', { field }).total_matches > 0, field);
});

test('каждый вуз открывается по имени и стране, его страница есть на сайте', () => {
  for (const u of DATA.universities) {
    const r = use('get_university', { name: u.name, country: u.cc });
    assert.equal(r.found, true, u.name); assert.equal(r.university.name, u.name);
    assert.ok(r.requirements.length > 0, u.name);
    const slug = new URL(r.university.url).pathname.slice(3);
    for (const a of u.alt) assert.equal(use('get_university', { name: a, country: u.cc }).university?.name, u.name, a);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'u', slug + '.html')), slug);
  }
});

test('Германия: семестровый взнос не выдаётся за плату за обучение', () => {
  assert.equal(use('get_university', { name: 'rwth' }).university.yearly_cost_type, 'semester_fee');
  for (const name of ['TU Munchen', 'University of Stuttgart', 'Constructor University']) assert.equal(use('get_university', { name, country: 'DE' }).university.yearly_cost_type, 'tuition');
});

test('объединённые вузы — с пояснением, закрытых нет', () => {
  assert.match(use('get_university', { name: 'TMA' }).university.status_note, /merged/);
  assert.match(rpc('tools/call', { name: 'get_university', arguments: { name: 'TMA' } }).result.content[0].text, /merged/);
  assert.ok(!DATA.universities.some(u => u.name === 'Akfa University' || u.name === 'Tashkent State Dental Institute'));
});

test('неизвестный и неоднозначный вуз — без выдуманных данных', () => {
  for (const name of ['Hogwarts School', 'university of', '???', 'Ташкент']) {
    const r = use('get_university', { name });
    assert.equal(r.found, false); assert.equal(r.suggestions.length, 0, name); assert.equal(r.university, undefined);
  }
  const near = use('get_university', { name: 'Stanford University California' });
  assert.equal(near.found, false); assert.ok(near.suggestions.some(u => u.name === 'Stanford University'));
  for (const [q, n] of [['Sabanci', 'Sabancı University'], ['Kings College London', 'King’s College London'], ['tum', 'TU München']]) assert.equal(use('get_university', { name: q }).university?.name, n);
  const many = use('get_university', { name: 'Tashkent State' });
  assert.equal(many.found, false); assert.ok(many.suggestions.length > 1);
});

test('похожее название — не тот же вуз', () => {
  for (const name of ['York University', 'University of York', 'University of Georgia', 'University of Massachusetts', 'Shanghai University', 'University of Sharjah', 'Tomsk University',
    'Georgetown University', 'Heriot-Watt University', 'Webster University', 'Paris University', 'Washington University', 'The Washington University', 'University of New York', 'University of Northwestern', 'Tokyo University of Science', 'University of Wales', 'University of Law', 'City University', 'Paris', 'Law', 'Public', 'Business School', 'федеральный университет', 'Inha', 'MSU', 'Westminster']) {
    assert.equal(use('get_university', { name }).found, false, name);
  }
  for (const [name, want] of [['Oxford University', 'University of Oxford'], ['harvard', 'Harvard University'], ['МГУ', 'Lomonosov Moscow State University (MSU)'], ['University of Washington', 'University of Washington'],
    ['Akfa University', 'Central Asian University'], ['Tashkent State Medical University', 'Tashkent Medical Academy'],
    ['Inha University', 'Inha University'], ['Imperial', 'Imperial College London'], ['Istanbul Technical University', 'İTÜ — Istanbul Technical University']]) {
    assert.equal(use('get_university', { name }).university?.name, want, name);
  }
});

test('направления и ссылка на тест', () => {
  const r = use('list_fields', {});
  assert.equal(new Set(r.areas.flatMap(a => a.fields.map(f => f.id))).size, Object.keys(DATA.fields).length);
  assert.match(r.test_url, /\/test\?from=chatgpt$/);
});

test('неверный ввод → isError, неизвестный инструмент → ошибка', () => {
  for (const [name, args] of [
    ['search_universities', { field: 'magic' }], ['search_universities', { field: '__proto__' }], ['search_universities', { countries: 'DE' }], ['search_universities', { countries: ['XX'] }],
    ['search_universities', { limit: 11 }], ['search_universities', { limit: 1.5 }], ['search_universities', { ielts: '7' }], ['search_universities', { max_yearly_cost_usd: -1 }],
    ['search_universities', { foo: 1 }], ['search_universities', []], ['get_university', {}], ['get_university', { name: null }], ['get_university', { name: 'a'.repeat(151) }],
  ]) assert.equal(rpc('tools/call', { name, arguments: args }).result.isError, true, JSON.stringify(args));
  for (const name of ['nope', 'toString', '__proto__', undefined]) assert.equal(rpc('tools/call', { name }).error.code, -32602);
});

test('HTTP: POST, GET, OPTIONS, битый JSON, большой запрос', async () => {
  const url = 'https://noventis.pages.dev/mcp';
  const post = body => handleRequest(new Request(url, { method: 'POST', body }));
  const r = await post(JSON.stringify({ jsonrpc: '2.0', id: 'a', method: 'ping' }));
  assert.equal(r.status, 200); assert.equal((await r.json()).id, 'a');
  const n = await post(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }));
  assert.equal(n.status, 202); assert.equal(await n.text(), '');
  assert.equal((await post('{')).status, 400);
  assert.equal((await post('[]')).status, 400);
  assert.equal((await post('x'.repeat(70000))).status, 413);
  assert.equal((await handleRequest(new Request(url))).status, 405);
  assert.equal((await handleRequest(new Request(url, { method: 'OPTIONS' }))).status, 204);
});
