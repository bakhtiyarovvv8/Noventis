// Тесты API. Запуск: npm test
// Поднимают сервер на временной копии базы — рабочие данные не трогают.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');

const KEY = 'test-proxy-key';
const servers = [];

async function startServer(port, env = {}, dbFileArg) {
  const dbFile = dbFileArg || path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'noventis-')), 'test.db');
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(port), TURSO_DATABASE_URL: 'file:' + dbFile.replace(/\\/g, '/'), PROXY_KEY: '', NODE_ENV: '', ...env },
    stdio: 'ignore',
  });
  servers.push(proc);
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://localhost:${port}/api/health`); return `http://localhost:${port}`; }
    catch { await new Promise(r => setTimeout(r, 100)); }
  }
  throw new Error('сервер не запустился');
}

const call = async (base, p, { method = 'GET', body, cookie = '', headers = {} } = {}) => {
  const r = await fetch(base + p, {
    method, headers: { 'content-type': 'application/json', cookie, ...headers },
    body: typeof body === 'string' ? body : body && JSON.stringify(body),
  });
  let data = null; try { data = await r.json(); } catch { }
  return { status: r.status, data, cookie: (r.headers.get('set-cookie') || '').split(';')[0], rawCookie: r.headers.get('set-cookie') || '' };
};
const uniq = p => `${p}${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.uz`;

const ADMIN = 'test-admin-token-1234567890';
let LOCAL, PROXIED, LEADS;
before(async () => {
  LOCAL = await startServer(3301, { ADMIN_TOKEN: '' });
  // админ-аккаунт должен существовать до внесения в ADMIN_EMAILS: сначала регистрируем без списка, потом перезапускаем с ним на той же базе
  const leadsDb = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'noventis-')), 'leads.db');
  const pre = await startServer(3303, { PROXY_KEY: KEY, ADMIN_TOKEN: ADMIN, ADMIN_EMAILS: '' }, leadsDb);
  const r = await call(pre, '/api/register', { method: 'POST', headers: via('203.0.113.49'), body: { name: 'Босс', email: 'boss@test.uz', password: '12345678' } });
  assert.equal(r.status, 201);
  const proc = servers.pop();
  await new Promise(res => { proc.once('exit', res); proc.kill(); });
  LEADS = await startServer(3303, { PROXY_KEY: KEY, ADMIN_TOKEN: ADMIN, ADMIN_EMAILS: ' Boss@Test.uz , other@test.uz', VISIT_CAP_PER_MIN: '100000' }, leadsDb);
  PROXIED = await startServer(3302, { PROXY_KEY: KEY, NODE_ENV: 'production' });
});
after(() => servers.forEach(p => p.kill()));

// через «Cloudflare»: с секретом и IP посетителя
const via = ip => ({ 'x-noventis-proxy-key': KEY, 'x-noventis-client-ip': ip });

test('без входа: /api/me → user=null, закрытые адреса → 401', async () => {
  assert.equal((await call(LOCAL, '/api/me')).data.user, null);
  assert.equal((await call(LOCAL, '/api/results')).status, 401);
  assert.equal((await call(LOCAL, '/api/results/1')).status, 401);
  assert.equal((await call(LOCAL, '/api/results', { method: 'POST', body: { category: 'work' } })).status, 401);
});

test('чужие результаты не видны и не удаляются', async () => {
  const a = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест А', email: uniq('a'), password: '12345678' } });
  const b = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест Б', email: uniq('b'), password: '12345678' } });
  assert.equal(a.status, 201); assert.equal(b.status, 201);
  const saved = await call(LOCAL, '/api/results', { method: 'POST', cookie: a.cookie, body: { category: 'work', answers: { q: 1 }, summary: { top: 'it' } } });
  assert.equal(saved.status, 201);
  const id = saved.data.id;
  assert.equal((await call(LOCAL, `/api/results/${id}`, { cookie: a.cookie })).data.summary.top, 'it');
  assert.equal((await call(LOCAL, `/api/results/${id}`, { cookie: b.cookie })).status, 404);
  await call(LOCAL, `/api/results/${id}`, { method: 'DELETE', cookie: b.cookie });
  assert.equal((await call(LOCAL, `/api/results/${id}`, { cookie: a.cookie })).status, 200, 'Б не должен удалить результат А');
  assert.equal((await call(LOCAL, '/api/results', { cookie: b.cookie })).data.results.length, 0);
});

test('избранные вузы: свои, без дублей, только http(s)-ссылки', async () => {
  assert.equal((await call(LOCAL, '/api/favorites')).status, 401);
  const a = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест А', email: uniq('fa'), password: '12345678' } });
  const b = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест Б', email: uniq('fb'), password: '12345678' } });
  const uni = { name: 'Inha University in Tashkent', place: 'UZ', web: 'https://inha.uz' };
  assert.equal((await call(LOCAL, '/api/favorites', { method: 'POST', cookie: a.cookie, body: uni })).status, 201);
  await call(LOCAL, '/api/favorites', { method: 'POST', cookie: a.cookie, body: uni });
  await call(LOCAL, '/api/favorites', { method: 'POST', cookie: a.cookie, body: { name: 'KAIST', place: 'kr', web: 'javascript:alert(1)' } });
  const list = (await call(LOCAL, '/api/favorites', { cookie: a.cookie })).data.favorites;
  assert.equal(list.length, 2);
  assert.equal(list.find(f => f.name === 'KAIST').web, '');
  assert.equal((await call(LOCAL, '/api/favorites', { cookie: b.cookie })).data.favorites.length, 0);
  await call(LOCAL, '/api/favorites', { method: 'DELETE', cookie: b.cookie, body: uni });
  assert.equal((await call(LOCAL, '/api/favorites', { cookie: a.cookie })).data.favorites.length, 2, 'Б не удаляет избранное А');
  await call(LOCAL, '/api/favorites', { method: 'DELETE', cookie: a.cookie, body: uni });
  assert.equal((await call(LOCAL, '/api/favorites', { cookie: a.cookie })).data.favorites.length, 1);
  assert.equal((await call(LOCAL, '/api/favorites', { method: 'POST', cookie: a.cookie, body: { name: '', place: 'UZ' } })).status, 400);
});

test('план и календарь: только свои данные, без дублей, проверка дат', async () => {
  const a = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест А', email: uniq('pa'), password: '12345678' } });
  const b = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест Б', email: uniq('pb'), password: '12345678' } });
  assert.equal((await call(LOCAL, '/api/plan')).status, 401);
  assert.equal((await call(LOCAL, '/api/plan', { cookie: a.cookie })).data.plan, null);
  const plan = { uni: ['KAIST', 'KR'], field: 'it', deadline: '2027-05-31', weeks: [{ tasks: [{ t: 'IELTS', done: false }] }] };
  assert.equal((await call(LOCAL, '/api/plan', { method: 'PUT', cookie: a.cookie, body: { plan } })).status, 200);
  assert.equal((await call(LOCAL, '/api/plan', { cookie: a.cookie })).data.plan.field, 'it');
  assert.equal((await call(LOCAL, '/api/plan', { cookie: b.cookie })).data.plan, null, 'чужой план не виден');
  assert.equal((await call(LOCAL, '/api/plan', { method: 'PUT', cookie: a.cookie, body: { plan: { weeks: 'x' } } })).status, 400);

  const ev = { title: 'Подача в KAIST', date: '2027-05-31', kind: 'deadline', url: 'javascript:alert(1)' };
  assert.equal((await call(LOCAL, '/api/events', { method: 'POST', cookie: a.cookie, body: { items: [ev, ev, { title: 'IELTS', date: '2027-02-10', kind: 'exam' }] } })).status, 201);
  const list = (await call(LOCAL, '/api/events', { cookie: a.cookie })).data.events;
  assert.equal(list.length, 2, 'одинаковые события не дублируются');
  assert.equal(list[0].title, 'IELTS', 'сортировка по дате');
  assert.equal(list[1].url, '', 'только http(s)-ссылки');
  assert.equal((await call(LOCAL, '/api/events', { cookie: b.cookie })).data.events.length, 0);
  assert.equal((await call(LOCAL, '/api/events', { method: 'POST', cookie: a.cookie, body: { items: [{ title: 'x', date: '31.05.2027' }] } })).status, 400);
  await call(LOCAL, `/api/events/${list[0].id}`, { method: 'DELETE', cookie: b.cookie });
  assert.equal((await call(LOCAL, '/api/events', { cookie: a.cookie })).data.events.length, 2, 'Б не удаляет события А');
  await call(LOCAL, `/api/events/${list[0].id}`, { method: 'DELETE', cookie: a.cookie });
  assert.equal((await call(LOCAL, '/api/events', { cookie: a.cookie })).data.events.length, 1);
});

test('сохранённые расчёты: только свои, проверка типа', async () => {
  const a = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест А', email: uniq('ca'), password: '12345678' } });
  const b = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест Б', email: uniq('cb'), password: '12345678' } });
  assert.equal((await call(LOCAL, '/api/calcs')).status, 401);
  const s = await call(LOCAL, '/api/calcs', { method: 'POST', cookie: a.cookie, body: { kind: 'cost', data: { cc: 'KR', total: 40000 } } });
  assert.equal(s.status, 201);
  assert.equal((await call(LOCAL, '/api/calcs', { method: 'POST', cookie: a.cookie, body: { kind: 'hack', data: {} } })).status, 400);
  assert.equal((await call(LOCAL, '/api/calcs', { method: 'POST', cookie: a.cookie, body: { kind: 'cost', data: [1] } })).status, 400);
  assert.equal((await call(LOCAL, '/api/calcs', { cookie: a.cookie })).data.calcs[0].data.cc, 'KR');
  assert.equal((await call(LOCAL, '/api/calcs', { cookie: b.cookie })).data.calcs.length, 0);
  await call(LOCAL, `/api/calcs/${s.data.id}`, { method: 'DELETE', cookie: b.cookie });
  assert.equal((await call(LOCAL, '/api/calcs', { cookie: a.cookie })).data.calcs.length, 1, 'Б не удаляет расчёт А');
  await call(LOCAL, `/api/calcs/${s.data.id}`, { method: 'DELETE', cookie: a.cookie });
  assert.equal((await call(LOCAL, '/api/calcs', { cookie: a.cookie })).data.calcs.length, 0);
});

test('проверка входящих данных: 400 вместо падения', async () => {
  assert.equal((await call(LOCAL, '/api/login', { method: 'POST', body: '{oops' })).status, 400);
  assert.equal((await call(LOCAL, '/api/register', { method: 'POST', body: { name: { a: 1 }, email: 5, password: [1] } })).status, 400);
  const a = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Тест', email: uniq('v'), password: '12345678' } });
  assert.equal((await call(LOCAL, '/api/results', { method: 'POST', cookie: a.cookie, body: { category: 'hack' } })).status, 400);
  assert.equal((await call(LOCAL, '/api/results', { method: 'POST', cookie: a.cookie, body: { category: 'work', answers: 'x' } })).status, 400);
});

test('лимит входа считается по IP + email: один IP с разными email не блокируется', async () => {
  const school = '203.0.113.10';
  const victim = uniq('victim');
  let last;
  for (let i = 0; i < 11; i++)
    last = await call(PROXIED, '/api/login', { method: 'POST', headers: via(school), body: { email: victim, password: 'wrongpass' } });
  assert.equal(last.status, 429, '11-я попытка на один email с одного IP → 429');

  // другой ученик в той же школе (тот же IP) спокойно входит со своим email
  const other = await call(PROXIED, '/api/login', { method: 'POST', headers: via(school), body: { email: uniq('other'), password: 'wrongpass' } });
  assert.equal(other.status, 401, 'другой email с того же IP — обычный ответ, не 429');

  // тот же email с другого IP — тоже не заблокирован
  const elsewhere = await call(PROXIED, '/api/login', { method: 'POST', headers: via('198.51.100.20'), body: { email: victim, password: 'wrongpass' } });
  assert.equal(elsewhere.status, 401);

  // регистрация на тот же IP с новым email работает
  const reg = await call(PROXIED, '/api/register', { method: 'POST', headers: via(school), body: { name: 'Новичок', email: uniq('new'), password: '12345678' } });
  assert.equal(reg.status, 201);
});

test('лимит входа не обойти, меняя регистр букв в email', async () => {
  const ip = '203.0.113.11';
  const email = uniq('case');
  for (let i = 0; i < 10; i++)
    await call(PROXIED, '/api/login', { method: 'POST', headers: via(ip), body: { email, password: 'wrongpass' } });
  const r = await call(PROXIED, '/api/login', { method: 'POST', headers: via(ip), body: { email: email.toUpperCase(), password: 'wrongpass' } });
  assert.equal(r.status, 429);
});

test('общий лимит 300 запросов считается по IP', async () => {
  const ip = '203.0.113.12';
  let last;
  for (let i = 0; i < 301; i++) last = await call(PROXIED, '/api/me', { headers: via(ip) });
  assert.equal(last.status, 429, '301-й запрос с одного IP → 429');
  assert.equal((await call(PROXIED, '/api/me', { headers: via('203.0.113.13') })).status, 200, 'другой IP не затронут');
});

test('за Cloudflare: без секрета или с неверным — 403, подделать IP нельзя', async () => {
  assert.equal((await call(PROXIED, '/api/me')).status, 403);
  assert.equal((await call(PROXIED, '/api/me', { headers: { 'x-noventis-proxy-key': 'wrong', 'x-noventis-client-ip': '1.1.1.1' } })).status, 403);
  assert.equal((await call(PROXIED, '/api/health', { headers: via('203.0.113.14') })).status, 200);
});

const lead = (o = {}) => ({ name: 'Али Валиев', phone: '+998 90 123-45-67', city: 'Ташкент', course_id: 'k01', center_id: 'c1',
  course_title: 'IELTS', center_name: 'Центр', field: 'it', test_summary: { top: [{ f: 'it', p: 80 }] }, countries: ['KR'], unis: ['KAIST'], ...o });
const postLead = (ip, o, extra = {}) => call(LEADS, '/api/leads', { method: 'POST', headers: via(ip), body: lead(o), ...extra });
const adm = { 'x-admin-token': ADMIN };

test('заявка: создаётся, телефон нормализуется, JSON сохраняется', async () => {
  const r = await postLead('203.0.113.30');
  assert.equal(r.status, 201);
  const list = await call(LEADS, '/api/admin/leads', { headers: { ...via('203.0.113.30'), ...adm } });
  const l = list.data.leads.find(x => x.id === r.data.id);
  assert.equal(l.phone, '+998901234567');
  assert.equal(l.status, 'new');
  assert.equal(l.test_summary.top[0].p, 80);
  assert.equal(l.user_id, null);
});

test('заявка: ошибки проверки полей', async () => {
  const ip = '203.0.113.31';
  const bad = async (o, code, status = 400) => {
    const r = await postLead(ip, o);
    assert.equal(r.status, status); assert.equal(r.data.error, code);
  };
  await bad({ name: 'А' }, 'name_invalid');
  await bad({ name: 'x'.repeat(61) }, 'name_invalid');
  await bad({ phone: '+7 900 123 45 67' }, 'phone_invalid');
  await bad({ phone: '+99890123' }, 'phone_invalid');
  await bad({ phone: 12345 }, 'phone_invalid');
  await bad({ city: '' }, 'city_invalid');
  await bad({ course_id: '' }, 'course_required');
  await bad({ center_id: undefined }, 'center_required');
  await bad({ unis: ['x'.repeat(5000)] }, 'field_too_large');
  await bad({ countries: 'KR' }, 'field_too_large');
});

test('заявка: лимит 5 в час на IP+телефон, дубль телефон+курс → 429', async () => {
  const ip = '203.0.113.32';
  const first = await postLead(ip, { phone: '+998901110000' });
  assert.equal(first.status, 201);
  const dup = await postLead(ip, { phone: '+998 90 111 00 00' });
  assert.equal(dup.status, 429); assert.equal(dup.data.error, 'duplicate_lead'); assert.ok(dup.data.message);
  assert.doesNotMatch(dup.data.message, /свяжемся/);
  const more = [['k02', 'c1'], ['k04', 'c1'], ['k03', 'c4'], ['k18', 'c4']];
  for (const [course_id, center_id] of more) assert.equal((await postLead(ip, { phone: '+998901110000', course_id, center_id })).status, 201);
  const over = await postLead(ip, { phone: '+998901110000', course_id: 'k05', center_id: 'c2' });
  assert.equal(over.status, 429); assert.equal(over.data.error, 'too_many_leads');
  assert.equal((await postLead(ip, { phone: '+998903330000' })).status, 201, 'другой телефон с того же IP можно');
  assert.equal((await postLead('203.0.113.33', { phone: '+998901110000', course_id: 'k05', center_id: 'c2' })).status, 201, 'другой IP не затронут');
});

test('заявка: неверный курс/центр → 400, названия берутся с сервера', async () => {
  const ip = '203.0.113.40';
  for (const o of [{ course_id: 'nope' }, { center_id: 'c999' }, { course_id: 'k01', center_id: 'c2' }, { course_id: { a: 1 } }]) {
    const r = await postLead(ip, { phone: '+998906660000', ...o });
    assert.equal(r.status, 400); assert.ok(['course_invalid', 'course_required'].includes(r.data.error));
  }
  const r = await postLead(ip, { phone: '+998906660001', course_title: 'ПОДДЕЛКА', center_name: 'ФЕЙК', field: 'bogus' });
  assert.equal(r.status, 201);
  const l = (await call(LEADS, '/api/admin/leads', { headers: { ...via(ip), ...adm } })).data.leads.find(x => x.id === r.data.id);
  assert.match(l.course_title, /IELTS/); assert.match(l.center_name, /Demo Lingua/);
  assert.equal(l.field, ''); assert.equal(l.is_demo, 1);
});

test('заявка: имя и город из невидимых символов → 400', async () => {
  const ip = '203.0.113.41';
  const r1 = await postLead(ip, { name: '​​​﻿  ' });
  assert.equal(r1.status, 400); assert.equal(r1.data.error, 'name_invalid');
  const r2 = await postLead(ip, { city: '⁠‍\u0007 ' });
  assert.equal(r2.status, 400); assert.equal(r2.data.error, 'city_invalid');
});

test('заявка вошедшего привязана к нему и видна в /api/leads/mine, чужие не видны', async () => {
  assert.equal((await call(LEADS, '/api/leads/mine', { headers: via('203.0.113.34') })).status, 401);
  const a = await call(LEADS, '/api/register', { method: 'POST', headers: via('203.0.113.34'), body: { name: 'Тест А', email: uniq('la'), password: '12345678' } });
  const b = await call(LEADS, '/api/register', { method: 'POST', headers: via('203.0.113.34'), body: { name: 'Тест Б', email: uniq('lb'), password: '12345678' } });
  assert.equal((await postLead('203.0.113.34', { phone: '+998904440000' }, { cookie: a.cookie })).status, 201);
  await postLead('203.0.113.35', { phone: '+998904440001' });
  const mine = await call(LEADS, '/api/leads/mine', { headers: via('203.0.113.34'), cookie: a.cookie });
  assert.equal(mine.data.leads.length, 1);
  assert.equal(mine.data.leads[0].phone, '+998904440000');
  assert.equal(mine.data.leads[0].ip, undefined);
  assert.equal((await call(LEADS, '/api/leads/mine', { headers: via('203.0.113.34'), cookie: b.cookie })).data.leads.length, 0);
});

test('админ-заявки: без токена 403, с токеном — список, фильтр, смена статуса, CSV', async () => {
  const ip = '203.0.113.36';
  assert.equal((await call(LOCAL, '/api/admin/leads', { headers: adm })).status, 403, 'ADMIN_TOKEN не задан → всегда 403');
  assert.equal((await call(LEADS, '/api/admin/leads', { headers: via(ip) })).status, 403);
  assert.equal((await call(LEADS, '/api/admin/leads', { headers: { ...via(ip), 'x-admin-token': 'wrong' } })).status, 403);
  assert.equal((await call(LEADS, '/api/admin/leads.csv', { headers: via(ip) })).status, 403);
  assert.equal((await call(LEADS, '/api/admin/leads/1', { method: 'PATCH', headers: via(ip), body: { status: 'sent' } })).status, 403);

  const created = await postLead(ip, { phone: '+998905550000', name: '=HYPERLINK("x")' });
  const h = { ...via(ip), ...adm };
  const list = await call(LEADS, '/api/admin/leads?limit=1000', { headers: h });
  assert.equal(list.status, 200); assert.equal(list.data.limit, 100); assert.ok(list.data.total >= 1);
  assert.equal((await call(LEADS, '/api/admin/leads?status=bogus', { headers: h })).status, 400);

  assert.equal((await call(LEADS, `/api/admin/leads/${created.data.id}`, { method: 'PATCH', headers: h, body: { status: 'bogus' } })).status, 400);
  assert.equal((await call(LEADS, `/api/admin/leads/${created.data.id}`, { method: 'PATCH', headers: h, body: { status: 'sent' } })).status, 200);
  assert.equal((await call(LEADS, '/api/admin/leads/999999', { method: 'PATCH', headers: h, body: { status: 'sent' } })).status, 404);
  const sent = await call(LEADS, '/api/admin/leads?status=sent', { headers: h });
  assert.ok(sent.data.leads.some(l => l.id === created.data.id));
  assert.ok(sent.data.leads.every(l => l.status === 'sent'));

  const r = await fetch(LEADS + '/api/admin/leads.csv', { headers: h });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/csv/);
  const csv = await r.text();
  assert.match(csv, /^﻿?id,created_at,status,name,phone/);
  assert.ok(csv.includes('+998905550000'));
  assert.ok(csv.includes("\"'=HYPERLINK(\"\"x\"\")\""), 'формулы в CSV обезврежены');
  await postLead(ip, { phone: '+998905550001', name: ' =1+1' });
  const csv2 = await (await fetch(LEADS + '/api/admin/leads.csv', { headers: h })).text();
  assert.ok(csv2.includes("'=1+1"), 'формула с ведущим пробелом обезврежена');
});

test('посещения: пишутся только реальные страницы, роль admin, статистика и пользователи', async () => {
  const ip = '203.0.113.50', h = via(ip), tok = { ...via('203.0.113.51'), ...adm };
  const mobile = { ...h, 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile Safari' };
  const visit = (body, headers = h, cookie = '') => call(LEADS, '/api/visit', { method: 'POST', headers, cookie, body });

  // обычный пользователь и админ по email (в ADMIN_EMAILS регистр и пробелы не важны)
  const user = await call(LEADS, '/api/register', { method: 'POST', headers: h, body: { name: 'Обычный', email: uniq('vu'), password: '12345678' } });
  // новая регистрация на админский адрес отказывает как обычно занятый email (в любом регистре)
  for (const e of ['boss@test.uz', 'BOSS@test.uz', 'other@test.uz']) {
    const rr = await call(LEADS, '/api/register', { method: 'POST', headers: h, body: { name: 'Захват', email: e, password: '12345678' } });
    assert.equal(rr.status, 409); assert.equal(rr.data.error, 'email_taken'); assert.equal(rr.cookie, '');
  }
  const boss = await call(LEADS, '/api/login', { method: 'POST', headers: h, body: { email: 'boss@test.uz', password: '12345678' } });
  assert.equal((await call(LEADS, '/api/me', { headers: h, cookie: user.cookie })).data.is_admin, false);
  assert.equal((await call(LEADS, '/api/me', { headers: h })).data.is_admin, false);
  assert.equal((await call(LEADS, '/api/me', { headers: h, cookie: boss.cookie })).data.is_admin, true);

  // запись: хорошая, с query/hash и слэшем, с чужим путём, с плохим vid, с мусором
  assert.equal((await visit({ path: '/start?x=1#top', vid: 'abc_DEF-123', ref: 'https://www.google.com/search?q=1', lang: 'uz' }, mobile, user.cookie)).status, 204);
  assert.equal((await visit({ path: '/test/', vid: 'abc_DEF-123', ref: 'https://noventis.pages.dev/', lang: 'zz' }, h)).status, 204);
  assert.equal((await visit({ path: '/', vid: 'other-visitor' }, h)).status, 204);
  assert.equal((await visit({ path: '/etc/passwd', vid: 'x1' })).status, 204);
  assert.equal((await visit({ path: '/server.js', vid: 'x1' })).status, 204);
  assert.equal((await visit({ path: '/start', vid: 'bad vid!' })).status, 204);
  assert.equal((await visit({ path: '/start', vid: 'a'.repeat(41) })).status, 204);
  assert.equal((await visit('не json')).status, 204);
  assert.equal((await visit({})).status, 204);

  // доступ: не-админ и аноним — 403, у ответов Cache-Control: no-store
  for (const p of ['/api/admin/stats', '/api/admin/users', '/api/admin/users/1']) {
    assert.equal((await call(LEADS, p, { headers: via('203.0.113.52') })).status, 403);
    assert.equal((await call(LEADS, p, { headers: via('203.0.113.53'), cookie: user.cookie })).status, 403, 'не-админ');
  }
  const st = await call(LEADS, '/api/admin/stats?days=7', { headers: via('203.0.113.54'), cookie: boss.cookie });
  assert.equal(st.status, 200, 'админ по сессии');
  const stTok = await call(LEADS, '/api/admin/stats?days=7', { headers: tok });
  assert.equal(stTok.status, 200, 'админ по токену');
  assert.equal((await fetch(LEADS + '/api/admin/stats', { headers: tok })).headers.get('cache-control'), 'no-store');
  assert.equal((await call(LEADS, '/api/admin/leads', { headers: via('203.0.113.54'), cookie: boss.cookie })).status, 200, 'заявки по сессии админа');

  const d = stTok.data;
  assert.equal(d.days.length, 7);
  assert.equal(d.totals.views_period, 3);
  assert.equal(d.totals.visitors_period, 2);
  assert.equal(d.totals.views_today, 3);
  assert.ok(d.totals.users >= 2);
  assert.deepEqual(d.pages.map(p => p.path).sort(), ['/', '/start', '/test']);
  assert.deepEqual(d.devices.map(x => x.device).sort(), ['desktop', 'mobile']);
  assert.deepEqual(d.refs, [{ ref: 'google.com', views: 1 }], 'свой домен не считается, только хост');
  assert.equal(d.days.at(-1).views, 3);
  assert.equal((await call(LEADS, '/api/admin/stats?days=1000', { headers: tok })).data.days.length, 365);

  // пользователи: поиск, счётчики, без секретов, действия
  await call(LEADS, '/api/results', { method: 'POST', headers: h, cookie: user.cookie,
    body: { category: 'university', answers: {}, summary: { top: [{ id: 'it', pct: 80 }], fields: [{ id: 'it', pct: 80 }] } } });
  const list = await call(LEADS, '/api/admin/users?limit=500', { headers: tok });
  assert.equal(list.status, 200); assert.equal(list.data.limit, 100);
  const me = list.data.users.find(u => u.name === 'Обычный');
  assert.equal(me.results, 1); assert.equal(me.last_field, 'it'); assert.ok(me.last_seen); assert.equal(me.leads, 0);
  assert.ok(!JSON.stringify(list.data).match(/pass_hash|salt|token/));
  for (const q of ['Обыч', 'обыч', 'ОБЫЧ', 'обычный']) {
    assert.equal((await call(LEADS, '/api/admin/users?q=' + encodeURIComponent(q), { headers: tok })).data.total, 1, 'кириллица без учёта регистра: ' + q);
  }
  assert.equal((await call(LEADS, '/api/admin/users?q=%25', { headers: tok })).data.total, 0, '% не подстановка');
  assert.equal((await call(LEADS, '/api/admin/users?q=' + encodeURIComponent('boss@'), { headers: tok })).data.total, 1);

  const det = await call(LEADS, `/api/admin/users/${me.id}`, { headers: tok });
  assert.equal(det.status, 200);
  assert.equal(det.data.user.email, me.email);
  assert.equal(det.data.results[0].field, 'it'); assert.equal(det.data.results[0].summary.top[0].id, 'it');
  assert.equal(det.data.visits.length, 1); assert.equal(det.data.visits[0].path, '/start'); assert.equal(det.data.visits[0].device, 'mobile');
  assert.ok(!JSON.stringify(det.data).match(/pass_hash|salt|token/));
  assert.equal((await call(LEADS, '/api/admin/users/99999999', { headers: tok })).status, 404);
  assert.equal((await call(LEADS, '/api/admin/stats?days=7', { headers: tok })).data.fields[0].field, 'it');
});

test('посещения: лимит 300 в час на IP+vid — лишнее молча не пишется', async () => {
  const h = via('203.0.113.60');
  for (let i = 0; i < 305; i++) await call(LEADS, '/api/visit', { method: 'POST', headers: h, body: { path: '/cost', vid: 'spam' } });
  const d = (await call(LEADS, '/api/admin/stats?days=1', { headers: { ...via('203.0.113.61'), ...adm } })).data;
  assert.equal(d.pages.find(p => p.path === '/cost').views, 300);
});

test('GET /api/me?vp=… пишет визит как POST /api/visit, ответ /api/me не меняется', async () => {
  const h = via('203.0.113.70'), tok = { ...via('203.0.113.71'), ...adm };
  const stat = async () => (await call(LEADS, '/api/admin/stats?days=1', { headers: tok })).data;
  const views = (d, p) => (d.pages.find(x => x.path === p) || { views: 0 }).views;
  const b0 = views(await stat(), '/chances');
  const user = await call(LEADS, '/api/register', { method: 'POST', headers: h, body: { name: 'Визит Мей', email: uniq('me'), password: '12345678' } });
  const q = (o) => '/api/me?' + new URLSearchParams(o);
  const r = await call(LEADS, q({ vp: '/chances', vid: 'me-vid-1', vr: 'https://yandex.ru/x', vl: 'en' }), { headers: h, cookie: user.cookie });
  assert.equal(r.status, 200); assert.deepEqual(Object.keys(r.data).sort(), ['is_admin', 'user']); assert.equal(r.data.user.name, 'Визит Мей');
  await call(LEADS, q({ vp: '/etc/passwd', vid: 'me-vid-1' }), { headers: h });   // нет в белом списке
  await call(LEADS, q({ vp: '/admin', vid: 'me-vid-1' }), { headers: h });         // /admin не считается
  await call(LEADS, q({ vp: '/chances', vid: 'bad vid!' }), { headers: h });
  await call(LEADS, q({ vp: '/chances', vid: 'me-bot' }), { headers: { ...h, 'user-agent': 'Googlebot/2.1' } });
  await new Promise(r => setTimeout(r, 300));   // /api/me пишет визит без await — даём записи завершиться
  const d = await stat();
  assert.equal(views(d, '/chances'), b0 + 1);
  assert.ok(!d.pages.some(p => p.path === '/admin' || p.path === '/etc/passwd'));
  assert.ok(d.refs.some(x => x.ref === 'yandex.ru'));
  const me = (await call(LEADS, '/api/admin/users?q=' + encodeURIComponent('Визит'), { headers: tok })).data.users[0];
  assert.equal((await call(LEADS, `/api/admin/users/${me.id}`, { headers: tok })).data.visits[0].path, '/chances', 'пользователь из той же сессии');
  // POST /api/visit на /admin тоже молча игнорируется
  await call(LEADS, '/api/visit', { method: 'POST', headers: h, body: { path: '/admin', vid: 'x-adm' } });
  assert.ok(!(await stat()).pages.some(p => p.path === '/admin'));
});

test('stats: tz UTC+5, день визита по Ташкенту', async () => {
  const d = (await call(LEADS, '/api/admin/stats?days=3', { headers: { ...via('203.0.113.72'), ...adm } })).data;
  assert.equal(d.tz, 'UTC+5');
  assert.equal(d.days.at(-1).day, new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10));
});

test('посещения: тело больше 2 КБ и общий потолок 200 в минуту (по умолчанию)', async () => {
  const S = await startServer(3304, { ADMIN_TOKEN: ADMIN });
  const post = (_ip, body) => call(S, '/api/visit', { method: 'POST', body });
  await post('a', { path: '/cost', vid: 'big', ref: 'x'.repeat(3000) }).catch(() => {});   // сервер обрывает соединение
  assert.equal((await call(S, '/api/admin/stats?days=1', { headers: adm })).data.pages.length, 0, 'тело > 2 КБ не записано');
  // без PROXY_KEY IP — адрес сокета (один), поэтому разные vid; лимит IP+vid не мешает, IP-лимит 3000 выше потолка
  for (let i = 0; i < 300; i += 100) {
    await Promise.all(Array.from({ length: 100 }, (_, k) => post('a', { path: '/cost', vid: 'v' + (i + k) })));
  }
  const d = (await call(S, '/api/admin/stats?days=1', { headers: adm })).data;
  assert.equal(d.totals.views_today, 200);
});

test('админ-заявки: в JSON и CSV нет ip', async () => {
  const ip = '203.0.113.80', h = { ...via(ip), ...adm };
  assert.equal((await postLead(ip, { phone: '+998907770000' })).status, 201);
  const list = await call(LEADS, '/api/admin/leads', { headers: h });
  assert.ok(list.data.leads.length > 0);
  assert.ok(list.data.leads.every(l => !('ip' in l)));
  assert.ok(!JSON.stringify(list.data).includes(ip));
  const csv = await (await fetch(LEADS + '/api/admin/leads.csv', { headers: h })).text();
  assert.ok(!csv.split('\r\n')[0].split(',').includes('ip'));
  assert.ok(!csv.includes(ip));
});

test('в продакшене кука входа с флагом Secure', async () => {
  const r = await call(PROXIED, '/api/register', { method: 'POST', headers: via('203.0.113.15'), body: { name: 'Тест', email: uniq('s'), password: '12345678' } });
  assert.match(r.rawCookie, /HttpOnly/);
  assert.match(r.rawCookie, /Secure/);
});

// ---------- «Дорожная карта»: заказы, оплата, вебхук Lemon, сохранённые карты ----------
test('дорожная карта: заказ click → 402 → админ ставит paid → план → 409 → чужой 404; лимит заказов', async () => {
  const crypto = require('node:crypto');
  const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'noventis-')), 'rm.db');
  // LEMON_WEBHOOK_SECRET задан, а ключа API нет → способ lemon недоступен
  const S = await startServer(3305, { ADMIN_TOKEN: ADMIN, ROADMAP_STUB: '1', CLICK_PAY_INFO: '8600 0000 0000 0000', LEMON_WEBHOOK_SECRET: 'whsec-test', LEMON_API_KEY: '', LEMON_VARIANT_ID: '555', LEMON_ALLOW_TEST: '' }, dbFile);
  const reg = p => call(S, '/api/register', { method: 'POST', body: { name: 'Тест', email: uniq(p), password: '12345678' } });
  const a = await reg('ra'), b = await reg('rb');
  const input = { countries: ['KR'], degree: 'bachelor', field: 'it' };

  // без входа — 401; цена и способы
  assert.equal((await call(S, '/api/roadmap/price')).status, 401);
  assert.equal((await call(S, '/api/roadmap/orders', { method: 'POST', body: { method: 'click' } })).status, 401);
  assert.deepEqual((await call(S, '/api/roadmap/price', { cookie: a.cookie })).data, { usd: 5, uzs: 60000, methods: ['click'] });
  assert.equal((await call(S, '/api/roadmap/orders', { method: 'POST', cookie: a.cookie, body: { method: 'lemon' } })).status, 400, 'без ключей lemon недоступен');

  const o = await call(S, '/api/roadmap/orders', { method: 'POST', cookie: a.cookie, body: { method: 'click' } });
  assert.equal(o.status, 201);
  const code = o.data.order.code;
  assert.match(code, /^NV-[A-HJKMN-Z2-9]{6}$/);
  assert.equal(o.data.pay.comment, code);
  assert.equal(o.data.pay.amount_uzs, 60000);
  assert.equal(o.data.order.status, 'pending');

  const mk = (cookie, c, inp = input) => call(S, '/api/roadmap', { method: 'POST', cookie, body: { order_code: c, input: inp } });
  assert.equal((await mk(a.cookie, code)).status, 402, 'без оплаты');
  assert.equal((await mk(b.cookie, code)).status, 404, 'чужой заказ');

  // админ подтверждает оплату; обычный пользователь не может
  assert.equal((await call(S, `/api/admin/orders/${o.data.order.id}`, { method: 'PATCH', cookie: a.cookie, body: { status: 'paid' } })).status, 403);
  const list = await call(S, '/api/admin/orders?status=pending', { headers: adm });
  assert.equal(list.status, 200);
  assert.ok(list.data.orders.some(x => x.code === code && x.email));
  assert.equal((await call(S, `/api/admin/orders/${o.data.order.id}`, { method: 'PATCH', headers: adm, body: { status: 'paid' } })).status, 200);

  // неверный ввод — 400, заказ не тратится
  const bad = await mk(a.cookie, code, { countries: [] });
  assert.equal(bad.status, 400);
  assert.match(bad.data.error, /^bad_input:/);

  // параллельные запросы: ровно один успех
  const par = await Promise.all([mk(a.cookie, code), mk(a.cookie, code), mk(a.cookie, code)]);
  assert.deepEqual(par.map(r => r.status).sort(), [201, 409, 409]);
  const made = par.find(r => r.status === 201);
  assert.equal((await mk(a.cookie, code)).status, 409);
  assert.equal(made.data.plan.stub, true);

  // свои карты и прогресс
  const rid = made.data.id;
  const mine = await call(S, '/api/roadmaps', { cookie: a.cookie });
  assert.equal(mine.data.roadmaps.length, 1);
  assert.deepEqual(mine.data.roadmaps[0].countries, ['KR']);
  assert.equal((await call(S, `/api/roadmaps/${rid}`, { cookie: a.cookie })).data.input.degree, 'bachelor');
  assert.equal((await call(S, `/api/roadmaps/${rid}`, { cookie: b.cookie })).status, 404, 'чужой план не виден');
  assert.equal((await call(S, `/api/roadmaps/${rid}`, { method: 'PATCH', cookie: b.cookie, body: { progress: { 'research:0': true } } })).status, 404);
  assert.equal((await call(S, `/api/roadmaps/${rid}`, { method: 'PATCH', cookie: a.cookie, body: { progress: { 'research:0': true } } })).status, 200);
  assert.equal((await call(S, `/api/roadmaps/${rid}`, { cookie: a.cookie })).data.progress['research:0'], true);
  assert.equal((await call(S, `/api/roadmaps/${rid}`, { method: 'PATCH', cookie: a.cookie, body: { progress: { 'research:0': 'yes' } } })).status, 400);
  assert.equal((await call(S, `/api/roadmaps/${rid}`, { method: 'PATCH', cookie: a.cookie, body: { progress: [1] } })).status, 400);
  assert.equal((await call(S, '/api/roadmap/orders', { cookie: b.cookie })).data.orders.length, 0, 'чужие заказы не видны');
  const ao = (await call(S, '/api/roadmap/orders', { cookie: a.cookie })).data.orders[0];
  assert.equal(ao.roadmap_id, rid);
  assert.ok(ao.used_at);

  // статистика
  const st = await call(S, '/api/admin/stats?days=7', { headers: adm });
  assert.equal(st.data.totals.orders_paid, 1);
  assert.equal(st.data.totals.revenue_uzs, 60000);
  assert.equal(st.data.totals.revenue_usd, 0);

  // лимит: не больше 3 неоплаченных заказов за сутки
  const codes = new Set();
  for (let i = 0; i < 3; i++) {
    const r = await call(S, '/api/roadmap/orders', { method: 'POST', cookie: b.cookie, body: { method: 'click' } });
    assert.equal(r.status, 201); codes.add(r.data.order.code);
  }
  assert.equal(codes.size, 3);
  assert.equal((await call(S, '/api/roadmap/orders', { method: 'POST', cookie: b.cookie, body: { method: 'click' } })).status, 429);

  // вебхук Lemon: заказ lemon вставляем прямо в базу (Lemon API в тестах не вызываем)
  const { createClient } = require('@libsql/client');
  const dbc = createClient({ url: 'file:' + dbFile.replace(/\\/g, '/') });
  const uid = (await call(S, '/api/me', { cookie: a.cookie })).data.user.id;
  const addLemon = c => dbc.execute({ sql: `INSERT INTO orders (code, user_id, method, amount, currency) VALUES (?, ?, 'lemon', 5, 'USD')`, args: [c, uid] });
  await addLemon('NV-KEMN22');
  const hook = (payload, sig) => {
    const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const good = crypto.createHmac('sha256', 'whsec-test').update(raw).digest('hex');
    return call(S, '/api/lemon/webhook', { method: 'POST', body: raw, headers: { 'x-signature': sig === undefined ? good : sig } });
  };
  const ev = (name, c, attrs, id = '777', meta = {}) => ({ meta: { event_name: name, custom_data: { order_code: c }, ...meta },
    data: { id, attributes: { first_order_item: { variant_id: 555 }, ...attrs } } });
  const paidEv = ev('order_created', 'NV-KEMN22', { status: 'paid', refunded: false, currency: 'USD', total: 500 });
  assert.equal((await hook(paidEv, 'deadbeef')).status, 401);
  assert.equal((await hook(paidEv, '0'.repeat(64))).status, 401);
  assert.equal((await hook(paidEv, '')).status, 401);
  const state = async c => (await dbc.execute({ sql: 'SELECT status, provider_ref FROM orders WHERE code = ?', args: [c] })).rows[0];
  assert.equal((await state('NV-KEMN22')).status, 'pending', 'с неверной подписью заказ не меняется');
  assert.equal((await hook(paidEv)).status, 200);
  assert.equal((await hook(paidEv)).status, 200, 'повтор идемпотентен');
  assert.deepEqual({ ...(await state('NV-KEMN22')) }, { status: 'paid', provider_ref: '777' });
  assert.equal((await call(S, '/api/admin/stats?days=7', { headers: adm })).data.totals.revenue_usd, 5);
  // сумма меньше цены — оплата не подтверждается
  await addLemon('NV-KEMN33');
  assert.equal((await hook(ev('order_created', 'NV-KEMN33', { status: 'paid', refunded: false, currency: 'USD', total: 100 }, '778'))).status, 200);
  assert.equal((await state('NV-KEMN33')).status, 'pending');
  // тестовое событие (test_mode) и чужой товар не засчитываются
  const okAttrs = { status: 'paid', refunded: false, currency: 'USD', total: 500 };
  assert.equal((await hook(ev('order_created', 'NV-KEMN33', okAttrs, '779', { test_mode: true }))).data.ignored, 'test_mode');
  assert.equal((await state('NV-KEMN33')).status, 'pending');
  assert.equal((await hook(ev('order_created', 'NV-KEMN33', { ...okAttrs, first_order_item: { variant_id: 999 } }, '780'))).data.ignored, 'variant_mismatch');
  assert.equal((await hook(ev('order_created', 'NV-KEMN33', { ...okAttrs, first_order_item: {} }, '780'))).data.ignored, 'variant_mismatch');
  assert.equal((await state('NV-KEMN33')).status, 'pending');
  assert.equal((await hook(ev('order_created', 'NV-KEMN33', { ...okAttrs, first_order_item: { variant_id: '555' } }, '781'))).data.status, 'paid', 'вариант строкой тоже подходит');
  assert.equal((await hook(ev('order_created', 'NV-KEMN33', okAttrs, '782'))).status, 200, 'вторая оплата: 200, ref первой остаётся');
  assert.equal((await state('NV-KEMN33')).provider_ref, '781');

  // возврат: заказ refunded, карту по нему больше не создать
  assert.equal((await hook(ev('order_refunded', 'NV-KEMN22', { status: 'refunded', refunded: true }))).status, 200);
  assert.equal((await state('NV-KEMN22')).status, 'refunded');
  assert.equal((await mk(a.cookie, 'NV-KEMN22')).status, 402);
  assert.equal((await hook('x'.repeat(120_000))).status, 413);
  dbc.close();
});

test('дорожная карта: отмена заказа, возврат к оплате, возврат денег админом, test_mode по разрешению', async () => {
  const crypto = require('node:crypto');
  const { createClient } = require('@libsql/client');
  const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'noventis-')), 'rc.db');
  const S = await startServer(3307, { ADMIN_TOKEN: ADMIN, ROADMAP_STUB: '1', CLICK_PAY_INFO: 'card-1', LEMON_WEBHOOK_SECRET: 'whsec-2', LEMON_API_KEY: '', LEMON_VARIANT_ID: '', LEMON_ALLOW_TEST: '1' }, dbFile);
  const reg = p => call(S, '/api/register', { method: 'POST', body: { name: 'Тест', email: uniq(p), password: '12345678' } });
  const a = await reg('oa'), b = await reg('ob');
  const mkOrder = async cookie => (await call(S, '/api/roadmap/orders', { method: 'POST', cookie, body: { method: 'click' } })).data.order;

  // pending click: в списке есть данные для оплаты
  const o1 = await mkOrder(a.cookie);
  const l1 = (await call(S, '/api/roadmap/orders', { cookie: a.cookie })).data.orders.find(x => x.code === o1.code);
  assert.deepEqual(l1.pay, { amount_uzs: 60000, info: 'card-1', comment: o1.code });

  // отмена: чужой 404, свой 200, повтор идемпотентен, оплаченный 409
  const cancel = (cookie, c) => call(S, `/api/roadmap/orders/${c}/cancel`, { method: 'POST', cookie });
  assert.equal((await cancel(b.cookie, o1.code)).status, 404);
  assert.equal((await call(S, `/api/roadmap/orders/${o1.code}/cancel`, { method: 'POST' })).status, 401);
  assert.equal((await cancel(a.cookie, o1.code)).status, 200);
  assert.equal((await cancel(a.cookie, o1.code)).status, 200);
  const l2 = (await call(S, '/api/roadmap/orders', { cookie: a.cookie })).data.orders.find(x => x.code === o1.code);
  assert.equal(l2.status, 'cancelled');
  assert.equal(l2.pay, undefined);

  // отменённые не считаются в лимит 3 в сутки
  const keep = [];
  for (let i = 0; i < 3; i++) { const o = await mkOrder(a.cookie); keep.push(o); }
  assert.equal((await call(S, '/api/roadmap/orders', { method: 'POST', cookie: a.cookie, body: { method: 'click' } })).status, 429);
  assert.equal((await cancel(a.cookie, keep[2].code)).status, 200);
  assert.equal((await call(S, '/api/roadmap/orders', { method: 'POST', cookie: a.cookie, body: { method: 'click' } })).status, 201, 'после отмены лимит освободился');

  // оплаченный отменить нельзя; карта; возврат админом из paid; из pending нельзя
  const idm = keep[0];
  assert.equal((await call(S, `/api/admin/orders/${idm.id}`, { method: 'PATCH', headers: adm, body: { status: 'refunded' } })).status, 409, 'refunded только из paid');
  assert.equal((await call(S, `/api/admin/orders/${idm.id}`, { method: 'PATCH', headers: adm, body: { status: 'paid' } })).status, 200);
  assert.equal((await cancel(a.cookie, idm.code)).status, 409);
  const made = await call(S, '/api/roadmap', { method: 'POST', cookie: a.cookie, body: { order_code: idm.code, input: { countries: ['KR'], degree: 'bachelor' } } });
  assert.equal(made.status, 201);
  assert.equal((await call(S, `/api/admin/orders/${idm.id}`, { method: 'PATCH', cookie: a.cookie, body: { status: 'refunded' } })).status, 403);
  assert.equal((await call(S, `/api/admin/orders/${idm.id}`, { method: 'PATCH', headers: adm, body: { status: 'refunded' } })).status, 200);
  assert.equal((await call(S, `/api/admin/orders/${idm.id}`, { method: 'PATCH', headers: adm, body: { status: 'refunded' } })).status, 200, 'идемпотентно');
  const card = await call(S, `/api/roadmaps/${made.data.id}`, { cookie: a.cookie });
  assert.equal(card.status, 200, 'карта остаётся у пользователя');
  assert.equal(card.data.refunded, true);
  assert.equal((await call(S, '/api/roadmaps', { cookie: a.cookie })).data.roadmaps[0].refunded, true);
  assert.equal((await call(S, `/api/admin/orders/${idm.id}`, { method: 'PATCH', headers: adm, body: { status: 'paid' } })).status, 409, 'из refunded обратно нельзя');

  // lemon: ссылка на оплату хранится в заказе и отдаётся для pending
  const dbc = createClient({ url: 'file:' + dbFile.replace(/\\/g, '/') });
  const uid = (await call(S, '/api/me', { cookie: b.cookie })).data.user.id;
  await dbc.execute({ sql: `INSERT INTO orders (code, user_id, method, amount, currency, checkout_url) VALUES ('NV-KMN222', ?, 'lemon', 5, 'USD', 'https://pay.example/c/1')`, args: [uid] });
  const lb = (await call(S, '/api/roadmap/orders', { cookie: b.cookie })).data.orders.find(x => x.code === 'NV-KMN222');
  assert.equal(lb.checkout_url, 'https://pay.example/c/1');
  assert.equal(lb.pay, undefined);

  // test_mode: при LEMON_ALLOW_TEST=1 засчитывается
  const raw = JSON.stringify({ meta: { event_name: 'order_created', test_mode: true, custom_data: { order_code: 'NV-KMN222' } },
    data: { id: '901', attributes: { status: 'paid', refunded: false, currency: 'USD', total: 500 } } });
  const sig = crypto.createHmac('sha256', 'whsec-2').update(raw).digest('hex');
  assert.equal((await call(S, '/api/lemon/webhook', { method: 'POST', body: raw, headers: { 'x-signature': sig } })).data.status, 'paid');
  const after = (await dbc.execute({ sql: `SELECT status FROM orders WHERE code = 'NV-KMN222'` })).rows[0];
  assert.equal(after.status, 'paid');
  dbc.close();
});

test('дорожная карта: настоящий генератор (lib/roadmap.js) — 201 со stages, неверный ввод → 400 bad_input', async () => {
  const S = await startServer(3306, { ADMIN_TOKEN: ADMIN, ROADMAP_STUB: '', CLICK_PAY_INFO: 'card' });
  const a = await call(S, '/api/register', { method: 'POST', body: { name: 'Тест', email: uniq('rg'), password: '12345678' } });
  // приём считаем от текущей даты: сентябрь этого года (до марта) или следующего
  const nowD = new Date();
  const intakeSep = `${nowD.getUTCFullYear() + (nowD.getUTCMonth() >= 2 ? 1 : 0)}-09`;
  const order = async () => {
    const o = (await call(S, '/api/roadmap/orders', { method: 'POST', cookie: a.cookie, body: { method: 'click' } })).data.order;
    await call(S, `/api/admin/orders/${o.id}`, { method: 'PATCH', headers: adm, body: { status: 'paid' } });
    return o.code;
  };
  const input = { age: 18, degree: 'bachelor', field: 'it', grant: 'want', countries: ['KR'],
    level: { english: { kind: 'ielts', score: 6 }, gpa: { value: 4, scale: 5 }, stage: 'school11' }, intake: intakeSep, hours: 6 };
  const code = await order();
  const bad = await call(S, '/api/roadmap', { method: 'POST', cookie: a.cookie, body: { order_code: code, input: { ...input, countries: ['xx'] } } });
  assert.equal(bad.status, 400);
  assert.equal(bad.data.error, 'bad_input:countries');
  assert.equal((await call(S, '/api/roadmap', { method: 'POST', cookie: a.cookie, body: { order_code: code, input: { ...input, degree: 'phd' } } })).data.error, 'bad_input:degree');
  const big = await call(S, '/api/roadmap', { method: 'POST', cookie: a.cookie, body: { order_code: code, input: { ...input, note: 'x'.repeat(5000) } } });
  assert.equal(big.status, 400, 'слишком большой input');
  const ok = await call(S, '/api/roadmap', { method: 'POST', cookie: a.cookie, body: { order_code: code, input } });
  assert.equal(ok.status, 201);
  assert.ok(Array.isArray(ok.data.plan.stages) && ok.data.plan.stages.length > 0);
  const list = (await call(S, '/api/roadmaps', { cookie: a.cookie })).data.roadmaps[0];
  assert.deepEqual([list.countries, list.degree, list.field], [['KR'], 'bachelor', 'it']);
  const key = ok.data.plan.stages[0].key + ':0';
  assert.equal((await call(S, `/api/roadmaps/${ok.data.id}`, { method: 'PATCH', cookie: a.cookie, body: { progress: { [key]: true } } })).status, 200);
});
