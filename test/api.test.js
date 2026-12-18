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
let LOCAL, PROXIED, LEADS, LEADS_DB;
before(async () => {
  LOCAL = await startServer(3301, { ADMIN_TOKEN: '' });
  // админ-аккаунт должен существовать до внесения в ADMIN_EMAILS: сначала регистрируем без списка, потом перезапускаем с ним на той же базе
  const leadsDb = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'noventis-')), 'leads.db');
  LEADS_DB = leadsDb;
  const pre = await startServer(3303, { PROXY_KEY: KEY, ADMIN_TOKEN: ADMIN, ADMIN_EMAILS: '' }, leadsDb);
  const r = await call(pre, '/api/register', { method: 'POST', headers: via('203.0.113.49'), body: { name: 'Босс', email: 'boss@test.uz', password: '12345678' } });
  assert.equal(r.status, 201);
  const proc = servers.pop();
  await new Promise(res => { proc.once('exit', res); proc.kill(); });
  LEADS = await startServer(3303, { PROXY_KEY: KEY, ADMIN_TOKEN: ADMIN, ADMIN_EMAILS: ' Boss@Test.uz , other@test.uz', VISIT_CAP_PER_MIN: '100000',
    LEAD_FORM_CENTERS: Array.from({ length: 30 }, (_, i) => 'c' + String(i + 1).padStart(2, '0')).join(',') }, leadsDb);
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

const lead = (o = {}) => ({ name: 'Али Валиев', phone: '+998 90 123-45-67', city: 'Ташкент', course_id: 'k01', center_id: 'c01',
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
  const more = [['k02', 'c01'], ['k11', 'c01'], ['k03', 'c02'], ['k06', 'c04']];
  for (const [course_id, center_id] of more) assert.equal((await postLead(ip, { phone: '+998901110000', course_id, center_id })).status, 201);
  const over = await postLead(ip, { phone: '+998901110000', course_id: 'k05', center_id: 'c04' });
  assert.equal(over.status, 429); assert.equal(over.data.error, 'too_many_leads');
  assert.equal((await postLead(ip, { phone: '+998903353000' })).status, 201, 'другой телефон с того же IP можно');
  assert.equal((await postLead('203.0.113.33', { phone: '+998901110000', course_id: 'k05', center_id: 'c04' })).status, 201, 'другой IP не затронут');
});

test('заявка: неверный курс/центр → 400, названия берутся с сервера', async () => {
  const ip = '203.0.113.40';
  for (const o of [{ course_id: 'nope' }, { center_id: 'c999' }, { course_id: 'k01', center_id: 'c02' }, { course_id: { a: 1 } }]) {
    const r = await postLead(ip, { phone: '+998906660000', ...o });
    assert.equal(r.status, 400); assert.ok(['course_invalid', 'course_required'].includes(r.data.error));
  }
  const r = await postLead(ip, { phone: '+998906660001', course_title: 'ПОДДЕЛКА', center_name: 'ФЕЙК', field: 'bogus' });
  assert.equal(r.status, 201);
  const l = (await call(LEADS, '/api/admin/leads', { headers: { ...via(ip), ...adm } })).data.leads.find(x => x.id === r.data.id);
  assert.match(l.course_title, /IELTS/); assert.match(l.center_name, /King/);
  assert.equal(l.field, ''); assert.equal(l.is_demo, 0); assert.equal(l.legacy, false);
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
  assert.equal(r.status, 200); assert.deepEqual(Object.keys(r.data).sort(), ['has_password', 'is_admin', 'user']); assert.equal(r.data.user.name, 'Визит Мей');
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
  assert.deepEqual((await call(S, '/api/roadmap/price', { cookie: a.cookie })).data, { usd: 4.99, uzs: 60000, methods: ['click'] });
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

test('Click SHOP API: подпись, Prepare → Complete, повторы, отмена, лишняя оплата', async () => {
  const crypto = require('node:crypto');
  const { createClient } = require('@libsql/client');
  const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'noventis-')), 'click.db');
  const S = await startServer(3309, { ADMIN_TOKEN: ADMIN, ROADMAP_STUB: '1', CLICK_PAY_INFO: 'card-1', CLICK_MERCHANT_ID: '46', CLICK_SERVICE_ID: '36', CLICK_SECRET_KEY: 'click-test', SITE_URL: '' }, dbFile);
  const adm = { authorization: 'Bearer ' + ADMIN };
  const a = await call(S, '/api/register', { method: 'POST', body: { name: 'Клик', email: uniq('ck'), password: '12345678' } });
  const order = async () => (await call(S, '/api/roadmap/orders', { method: 'POST', cookie: a.cookie, body: { method: 'click' } })).data;
  const dbc = createClient({ url: 'file:' + dbFile.replace(/\\/g, '/') });
  const state = async c => { const r = (await dbc.execute({ sql: 'SELECT status, provider_ref FROM orders WHERE code = ?', args: [c] })).rows[0]; return [r.status, r.provider_ref]; };
  // запрос как у Click: форма urlencoded, подпись MD5
  const hit = async (kind, o, secret = 'click-test') => {
    const action = kind === 'prepare' ? '0' : '1';
    const f = { click_trans_id: '1001', service_id: '36', click_paydoc_id: '5001', merchant_trans_id: '', amount: '60000', action, error: '0', error_note: 'Success', sign_time: '2026-12-12 12:00:00', ...o };
    f.sign_string = crypto.createHash('md5').update(f.click_trans_id + f.service_id + secret + f.merchant_trans_id + (f.action === '1' ? f.merchant_prepare_id ?? '' : '') + f.amount + f.action + f.sign_time).digest('hex');
    const r = await fetch(`${S}/api/click/${kind}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(f).toString() });
    assert.equal(r.status, 200);
    return r.json();
  };

  const o1 = await order(), c1 = o1.order.code;
  const u = new URL(o1.pay.url);
  assert.equal(u.origin + u.pathname, 'https://my.click.uz/services/pay/');
  assert.deepEqual(Object.fromEntries(u.searchParams), { service_id: '36', merchant_id: '46', amount: '60000.00', transaction_param: c1, return_url: 'https://noventis.pages.dev/roadmap?order=' + c1 });
  assert.equal(o1.pay.info, '', 'реквизиты для ручного перевода при автоматической оплате не показываем');
  assert.ok((await call(S, '/api/roadmap/orders', { cookie: a.cookie })).data.orders[0].pay.url);

  // отказы
  assert.equal((await hit('prepare', { merchant_trans_id: c1 }, 'чужой')).error, -1);
  assert.equal((await hit('prepare', { merchant_trans_id: c1, action: '1' })).error, -3);
  assert.equal((await hit('prepare', { merchant_trans_id: c1, service_id: '99' })).error, -8);
  assert.equal((await hit('prepare', { merchant_trans_id: 'NV-ZZZZZZ' })).error, -5);
  for (const error of ['', '5017', 'abc']) assert.equal((await hit('prepare', { merchant_trans_id: c1, error })).error, -8, 'error: ' + error);
  for (const amount of ['1000', '', 'abc', '60001']) assert.equal((await hit('prepare', { merchant_trans_id: c1, amount })).error, -2, amount);
  assert.equal((await hit('complete', { merchant_trans_id: c1, merchant_prepare_id: '1' })).error, -6, 'Complete без Prepare');
  assert.deepEqual(await state(c1), ['pending', null]);

  // Prepare повторяется с тем же id; Complete засчитывает один раз
  const p = await hit('prepare', { merchant_trans_id: c1, amount: '60000.00' });
  assert.deepEqual([p.error, p.error_note, p.click_trans_id, p.merchant_trans_id], [0, 'Success', 1001, c1]);
  assert.ok(Number.isInteger(p.merchant_prepare_id));
  assert.equal((await hit('prepare', { merchant_trans_id: c1 })).merchant_prepare_id, p.merchant_prepare_id);
  const pid = String(p.merchant_prepare_id);
  assert.deepEqual(await state(c1), ['pending', null], 'Prepare заказ не оплачивает');
  assert.equal((await hit('complete', { merchant_trans_id: c1, merchant_prepare_id: '999' })).error, -6);
  assert.equal((await hit('complete', { merchant_trans_id: c1, merchant_prepare_id: pid, amount: '1' })).error, -2);
  for (const error of ['', '5017']) assert.equal((await hit('complete', { merchant_trans_id: c1, merchant_prepare_id: pid, error })).error, -8, 'успех — только явный 0');
  assert.deepEqual(await state(c1), ['pending', null]);
  const par = await Promise.all([1, 2, 3].map(() => hit('complete', { merchant_trans_id: c1, merchant_prepare_id: pid })));
  assert.deepEqual(par.map(x => x.error).sort(), [-4, -4, 0]);
  assert.equal(par.find(x => x.error === 0).merchant_confirm_id, p.merchant_prepare_id);
  assert.deepEqual(await state(c1), ['paid', '1001']);
  assert.equal((await hit('prepare', { merchant_trans_id: c1, click_trans_id: '1002' })).error, -4, 'оплаченный заказ второй раз не оплатить');
  assert.equal((await call(S, '/api/roadmap', { method: 'POST', cookie: a.cookie, body: { order_code: c1, input: { countries: ['KR'] } } })).status, 201);

  // платёж сорвался: заказ ждёт, можно заплатить новым платежом
  const c2 = (await order()).order.code;
  const p2 = await hit('prepare', { merchant_trans_id: c2, click_trans_id: '2001' });
  assert.equal((await hit('complete', { merchant_trans_id: c2, click_trans_id: '2001', merchant_prepare_id: String(p2.merchant_prepare_id), error: '-5017' })).error, -9);
  assert.equal((await hit('complete', { merchant_trans_id: c2, click_trans_id: '2001', merchant_prepare_id: String(p2.merchant_prepare_id) })).error, -9, 'отменённый платёж не оживает');
  assert.deepEqual(await state(c2), ['pending', null]);
  assert.equal((await hit('prepare', { merchant_trans_id: c1, click_trans_id: '2001' })).error, -6, 'номер платежа от другого заказа');

  // два платежа одновременно: второй — лишняя оплата, видна админу
  const p3 = await hit('prepare', { merchant_trans_id: c2, click_trans_id: '2002' }), p4 = await hit('prepare', { merchant_trans_id: c2, click_trans_id: '2003' });
  assert.equal((await hit('complete', { merchant_trans_id: c2, click_trans_id: '2002', merchant_prepare_id: String(p3.merchant_prepare_id) })).error, 0);
  assert.equal((await hit('complete', { merchant_trans_id: c2, click_trans_id: '2003', merchant_prepare_id: String(p4.merchant_prepare_id) })).error, 0);
  assert.deepEqual(await state(c2), ['paid', '2002']);
  const alerts = async c => (await call(S, '/api/admin/orders', { headers: adm })).data.orders.find(x => x.code === c).click;
  assert.deepEqual(await alerts(c1), []);
  assert.deepEqual(await alerts(c2), [{ id: p4.merchant_prepare_id, trans: '2003', status: 'refund_due' }]);
  // Click аннулировал лишний платёж — заказ остаётся оплаченным; аннулировал основной — возврат
  assert.equal((await hit('complete', { merchant_trans_id: c2, click_trans_id: '2003', merchant_prepare_id: String(p4.merchant_prepare_id), error: '-1' })).error, -9);
  assert.deepEqual(await state(c2), ['paid', '2002']);
  assert.equal((await hit('complete', { merchant_trans_id: c2, click_trans_id: '2002', merchant_prepare_id: String(p3.merchant_prepare_id), error: '-1' })).error, -9);
  assert.equal((await state(c2))[0], 'refunded');

  // отменённый заказ: новый платёж не начать, но уже списанные деньги засчитываются
  const c3 = (await order()).order.code;
  const p5 = await hit('prepare', { merchant_trans_id: c3, click_trans_id: '3001' });
  assert.equal((await call(S, `/api/roadmap/orders/${c3}/cancel`, { method: 'POST', cookie: a.cookie })).status, 200);
  assert.equal((await hit('prepare', { merchant_trans_id: c3, click_trans_id: '3002' })).error, -9);
  assert.equal((await hit('complete', { merchant_trans_id: c3, click_trans_id: '3001', merchant_prepare_id: String(p5.merchant_prepare_id) })).error, 0);
  assert.deepEqual(await state(c3), ['paid', '3001']);

  // админ подтвердил вручную, пока шёл платёж: это та же оплата, а не лишняя
  const o4 = (await order()).order;
  const p6 = await hit('prepare', { merchant_trans_id: o4.code, click_trans_id: '4001' });
  assert.equal((await call(S, '/api/admin/orders/' + o4.id, { method: 'PATCH', headers: adm, body: { status: 'paid' } })).status, 200);
  assert.deepEqual(await state(o4.code), ['paid', 'manual']);
  assert.equal((await hit('complete', { merchant_trans_id: o4.code, click_trans_id: '4001', merchant_prepare_id: String(p6.merchant_prepare_id) })).error, 0);
  assert.deepEqual(await state(o4.code), ['paid', '4001']);
  assert.deepEqual(await alerts(o4.code), []);

  // аккаунт удалён: новый платёж не начать, а уже списанные деньги — к возврату. Зависший платёж виден админу через 10 минут
  const c5 = (await order()).order.code, c6 = (await order()).order.code;
  const p7 = await hit('prepare', { merchant_trans_id: c5, click_trans_id: '5001' });
  await hit('prepare', { merchant_trans_id: c6, click_trans_id: '6001' });
  assert.deepEqual(await alerts(c6), []);
  await dbc.execute(`UPDATE click_trans SET created_at = datetime('now', '-11 minutes') WHERE click_trans_id = '6001'`);
  assert.equal((await alerts(c6))[0].status, 'prepared');
  assert.equal((await call(S, '/api/account', { method: 'DELETE', cookie: a.cookie, body: { confirm: 'DELETE' } })).status, 200);
  assert.deepEqual(await state(c5), ['cancelled', null]);
  assert.equal((await hit('prepare', { merchant_trans_id: c5, click_trans_id: '5002' })).error, -9);
  assert.equal((await hit('complete', { merchant_trans_id: c5, click_trans_id: '5001', merchant_prepare_id: String(p7.merchant_prepare_id) })).error, 0);
  assert.deepEqual(await state(c5), ['cancelled', null]);
  const due = (await alerts(c5))[0];
  assert.equal(due.status, 'refund_due');
  assert.equal((await call(S, `/api/admin/click/${due.id}/refunded`, { method: 'POST' })).status, 403);
  assert.equal((await call(S, `/api/admin/click/${due.id}/refunded`, { method: 'POST', headers: adm })).status, 200);
  assert.deepEqual(await alerts(c5), []);
  assert.equal((await call(S, `/api/admin/click/${p6.merchant_prepare_id}/refunded`, { method: 'POST', headers: adm })).status, 409);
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

// ---------- центры: статистика, кабинет, правки; пары ----------
const adminH = ip => ({ ...via(ip), ...adm });
const track = (ip, body, extra = {}) => call(LEADS, '/api/track', { method: 'POST', headers: { ...via(ip), ...extra }, body });
const TRACK_CHANNELS_T = ['phone', 'instagram', 'telegram', 'website'];
// вход центру от админа → cookie центра
async function centerLogin(ip, centerId, email) {
  const made = await call(LEADS, '/api/admin/center-access', { method: 'POST', headers: adminH(ip), body: { center_id: centerId, email } });
  assert.equal(made.status, 201);
  const l = await call(LEADS, '/api/center/login', { method: 'POST', headers: via(ip), body: { email, password: made.data.password } });
  assert.equal(l.status, 200);
  assert.match(l.rawCookie, /nv_center=[0-9a-f]{64}; HttpOnly/);
  return { cookie: l.cookie, made };
}

test('старые заявки на прежних id не ломают админку, выгрузку и кабинет центра', async () => {
  const { createClient } = require('@libsql/client');
  const c = createClient({ url: 'file:' + LEADS_DB.replace(/\\/g, '/') });
  await c.execute({ sql: `INSERT INTO leads (name, phone, city, course_id, center_id, course_title, center_name, is_demo, ip)
    VALUES ('Старый Клиент', '+998901119999', 'Ташкент', 'k01', 'c1', 'IELTS (пример)', 'Demo Lingua', 1, '')`, args: [] });
  c.close();
  const ip = '203.0.113.90';
  const list = await call(LEADS, '/api/admin/leads?limit=100', { headers: adminH(ip) });
  assert.equal(list.status, 200);
  const old = list.data.leads.find(l => l.center_id === 'c1');
  assert.equal(old.legacy, true); assert.equal(old.center_name, 'Demo Lingua');
  const csv = await (await fetch(LEADS + '/api/admin/leads.csv', { headers: adminH(ip) })).text();
  assert.ok(csv.includes('Demo Lingua'));
  const cab = await centerLogin(ip, 'c01', 'old-c01@test.uz');
  const mine = await call(LEADS, '/api/center/leads', { headers: via(ip), cookie: cab.cookie });
  assert.equal(mine.status, 200);
  assert.ok(mine.data.leads.every(l => l.course_title !== 'IELTS (пример)'), 'прежние заявки центру не показываются');
});

test('track: проверка ввода, дубли и боты не считаются, счёт идёт агрегатом по дням', async () => {
  const ip = '203.0.113.91';
  const cab = await centerLogin(ip, 'c05', 'stat-c05@test.uz');
  const bad = async b => assert.equal((await track(ip, b)).status, 400);
  await bad({ type: 'x', centerId: 'c05' });
  await bad({ type: 'view', centerId: 'c999' });
  await bad({ type: 'view', centerId: 'c05', courseId: 'k01' });            // курс другого центра
  await bad({ type: 'contact', centerId: 'c05' });                           // нет канала
  await bad({ type: 'contact', centerId: 'c05', channel: 'fax' });
  assert.equal((await call(LEADS, '/api/track', { method: 'POST', headers: via(ip), body: '{oops' })).status, 400);
  assert.equal((await track(ip, { type: 'view', centerId: 'c05', courseId: 'k09' })).status, 204);
  assert.equal((await track(ip, { type: 'view', centerId: 'c05', courseId: 'k09' })).status, 204, 'повтор принимается молча');
  assert.equal((await track(ip, { type: 'view', centerId: 'c05', courseId: 'k09' }, { 'user-agent': 'Googlebot' })).status, 204);
  assert.equal((await track('203.0.113.92', { type: 'view', centerId: 'c05', courseId: 'k09' })).status, 204);   // другой IP
  assert.equal((await track(ip, { type: 'contact', centerId: 'c05', courseId: 'k09', channel: 'phone' })).status, 204);
  assert.equal((await track('203.0.113.92', { type: 'contact', centerId: 'c05', channel: 'telegram' })).status, 204);
  const st = (await call(LEADS, '/api/center/stats?days=7', { headers: via(ip), cookie: cab.cookie })).data;
  assert.equal(st.totals.views, 2, 'повтор с того же IP и бот не считаются');
  assert.equal(st.totals.contacts, 2);
  assert.deepEqual(st.channels, { phone: 1, telegram: 1 });
  assert.equal(st.byDay.length, 7);
  const today = st.byDay[6];
  assert.equal(today.views, 2); assert.equal(today.channels.phone, 1);
  const k09 = st.courses.find(c => c.course_id === 'k09');
  assert.equal(k09.views, 2); assert.equal(k09.contacts, 1);
  assert.ok(st.courses.every(c => ['k09', 'k10'].includes(c.course_id)), 'только курсы этого центра');
  // админ видит по всем центрам
  const all = (await call(LEADS, '/api/admin/center-stats', { headers: adminH(ip) })).data.centers.find(c => c.center_id === 'c05');
  assert.equal(all.views, 2); assert.equal(all.channels.phone, 1);
  assert.equal((await call(LEADS, '/api/admin/center-stats', { headers: via(ip) })).status, 403);
});

test('track: накрутка с одного IP упирается в дедупликацию, общий потолок в минуту', async () => {
  const S = await startServer(3351, { TRACK_CAP_PER_MIN: '100000', ADMIN_TOKEN: ADMIN });
  const ids = ['k01', 'k02', 'k11', 'k15', 'k27'];
  const made = await call(S, '/api/admin/center-access', { method: 'POST', headers: adm, body: { center_id: 'c01', email: 'lim@test.uz' } });
  const login = await call(S, '/api/center/login', { method: 'POST', body: { email: 'lim@test.uz', password: made.data.password } });
  for (let i = 0; i < 2; i++) await Promise.all(Array.from({ length: 30 }, (_, k) => {
    const n = i * 30 + k;
    return call(S, '/api/track', { method: 'POST', body: { type: 'contact', centerId: 'c01', courseId: ids[n % 5], channel: TRACK_CHANNELS_T[(n >> 2) % 4] } });
  }));
  const st = (await call(S, '/api/center/stats', { cookie: login.cookie })).data;
  assert.equal(st.totals.contacts, 20, 'повторы IP+курс+канал отброшены: 5 курсов × 4 канала');
  const cap = await startServer(3352, { TRACK_CAP_PER_MIN: '3', ADMIN_TOKEN: ADMIN });
  for (const ch of TRACK_CHANNELS_T) await call(cap, '/api/track', { method: 'POST', body: { type: 'contact', centerId: 'c02', channel: ch } });
  const m = await call(cap, '/api/admin/center-access', { method: 'POST', headers: adm, body: { center_id: 'c02', email: 'cap@test.uz' } });
  const l = await call(cap, '/api/center/login', { method: 'POST', body: { email: 'cap@test.uz', password: m.data.password } });
  assert.equal((await call(cap, '/api/center/stats', { cookie: l.cookie })).data.totals.contacts, 3, 'общий потолок в минуту');
});

test('кабинет центра: вход выдаёт админ, роли не смешиваются, лимит на подбор пароля', async () => {
  const ip = '203.0.113.93';
  const body = { center_id: 'c04', email: 'Acc-C04@Test.uz' };
  assert.equal((await call(LEADS, '/api/admin/center-access', { method: 'POST', headers: via(ip), body })).status, 403);
  assert.equal((await call(LEADS, '/api/admin/center-access', { method: 'POST', headers: adminH(ip), body: { ...body, center_id: 'c999' } })).status, 400);
  assert.equal((await call(LEADS, '/api/admin/center-access', { method: 'POST', headers: adminH(ip), body: { ...body, email: 'bad' } })).status, 400);
  assert.equal((await call(LEADS, '/api/admin/center-access', { method: 'POST', headers: adminH(ip), body: { ...body, password: 'short' } })).status, 400);
  const made = await call(LEADS, '/api/admin/center-access', { method: 'POST', headers: adminH(ip), body });
  assert.equal(made.status, 201); assert.equal(made.data.password.length, 12);
  assert.equal((await call(LEADS, '/api/admin/center-access', { method: 'POST', headers: adminH(ip), body })).status, 409);
  const list = await call(LEADS, '/api/admin/center-access', { headers: adminH(ip) });
  assert.ok(list.data.access.some(a => a.email === 'acc-c04@test.uz' && a.center_name === 'Profi Blackwater'));
  assert.ok(!JSON.stringify(list.data).includes('pass_hash') && !JSON.stringify(list.data).includes(made.data.password));
  // без входа и с чужой ролью
  assert.equal((await call(LEADS, '/api/center/me', { headers: via(ip) })).status, 401);
  const u = await call(LEADS, '/api/register', { method: 'POST', headers: via(ip), body: { name: 'Юзер', email: uniq('cu'), password: '12345678' } });
  assert.equal((await call(LEADS, '/api/center/me', { headers: via(ip), cookie: u.cookie })).status, 401, 'пользователь сайта — не центр');
  assert.equal((await call(LEADS, '/api/admin/center-access', { headers: via(ip), cookie: u.cookie })).status, 403);
  const login = await call(LEADS, '/api/center/login', { method: 'POST', headers: via(ip), body: { email: 'acc-c04@test.uz', password: made.data.password } });
  assert.equal(login.status, 200);
  const me = await call(LEADS, '/api/center/me', { headers: via(ip), cookie: login.cookie });
  assert.equal(me.data.center.id, 'c04'); assert.equal(me.data.email, 'acc-c04@test.uz');
  assert.equal((await call(LEADS, '/api/me', { headers: via(ip), cookie: login.cookie })).data.user, null, 'кука центра не открывает аккаунт сайта');
  // сброс пароля закрывает сессии
  const reset = await call(LEADS, `/api/admin/center-access/${made.data.id}/reset`, { method: 'POST', headers: adminH(ip) });
  assert.equal(reset.status, 200);
  assert.equal((await call(LEADS, '/api/center/me', { headers: via(ip), cookie: login.cookie })).status, 401);
  assert.equal((await call(LEADS, '/api/center/login', { method: 'POST', headers: via(ip), body: { email: 'acc-c04@test.uz', password: made.data.password } })).status, 401);
  const l2 = await call(LEADS, '/api/center/login', { method: 'POST', headers: via(ip), body: { email: 'acc-c04@test.uz', password: reset.data.password } });
  assert.equal(l2.status, 200);
  // смена пароля
  const pw = body => call(LEADS, '/api/center/password', { method: 'POST', headers: via(ip), cookie: l2.cookie, body });
  assert.equal((await pw({ password: 'wrong-pass', new_password: 'newpass-123' })).status, 401);
  assert.equal((await pw({ password: reset.data.password, new_password: 'short' })).status, 400);
  assert.equal((await pw({ password: reset.data.password, new_password: 'newpass-123' })).status, 200);
  assert.equal((await call(LEADS, '/api/center/login', { method: 'POST', headers: via(ip), body: { email: 'acc-c04@test.uz', password: 'newpass-123' } })).status, 200);
  // выход
  assert.equal((await call(LEADS, '/api/center/logout', { method: 'POST', headers: via(ip), cookie: l2.cookie })).status, 200);
  assert.equal((await call(LEADS, '/api/center/me', { headers: via(ip), cookie: l2.cookie })).status, 401);
  // подбор пароля: после 10 неудач 429
  let last;
  for (let i = 0; i < 11; i++) last = await call(LEADS, '/api/center/login', { method: 'POST', headers: via('203.0.113.94'), body: { email: 'acc-c04@test.uz', password: 'nope' + i } });
  assert.equal(last.status, 429);
  // удаление входа
  assert.equal((await call(LEADS, `/api/admin/center-access/${made.data.id}`, { method: 'DELETE', headers: adminH(ip) })).status, 200);
  assert.equal((await call(LEADS, `/api/admin/center-access/${made.data.id}`, { method: 'DELETE', headers: adminH(ip) })).status, 404);
});

test('кабинет центра: заявки только на свои курсы, CSV без ip', async () => {
  const ip = '203.0.113.95';
  const a = await centerLogin(ip, 'c05', 'lead-c05@test.uz'), b = await centerLogin(ip, 'c06', 'lead-c06@test.uz');
  const made = await postLead('203.0.113.96', { phone: '+998908880001', course_id: 'k09', center_id: 'c05' });
  assert.equal(made.status, 201);
  const mine = await call(LEADS, '/api/center/leads', { headers: via(ip), cookie: a.cookie });
  const l = mine.data.leads.find(x => x.id === made.data.id);
  assert.equal(l.phone, '+998908880001'); assert.equal(l.test_summary.top[0].p, 80);
  assert.ok(!('ip' in l) && !('user_id' in l));
  assert.ok(mine.data.leads.every(x => x.course_id === 'k09' || x.course_id === 'k10'));
  assert.ok(!(await call(LEADS, '/api/center/leads', { headers: via(ip), cookie: b.cookie })).data.leads.some(x => x.id === made.data.id), 'чужой центр заявку не видит');
  const csv = await (await fetch(LEADS + '/api/center/leads.csv', { headers: { ...via(ip), cookie: a.cookie } })).text();
  assert.ok(csv.includes('+998908880001') && !csv.includes('203.0.113.96'));
  assert.equal((await fetch(LEADS + '/api/center/leads.csv', { headers: via(ip) })).status, 401);
});

test('кабинет центра: правки контактов и курсов, проверка полей, только своё, /api/catalog-overrides', async () => {
  const ip = '203.0.113.97';
  const a = await centerLogin(ip, 'c08', 'edit-c08@test.uz');
  const put = (p, body, cookie = a.cookie) => call(LEADS, p, { method: 'PUT', headers: via(ip), cookie, body });
  assert.equal((await put('/api/center/profile', { phones: ['+998 71 200 20 61'] }, '')).status, 401);
  const prof = (await call(LEADS, '/api/center/profile', { headers: via(ip), cookie: a.cookie })).data;
  assert.equal(prof.center.id, 'c08'); assert.deepEqual(prof.courses.map(c => c.id), ['k16']);
  for (const bad of [{ phones: ['123'] }, { phones: 'x' }, { phones: Array(6).fill('+998901234567') }, { instagram: 'https://evil.com/x' },
    { instagram: 'javascript:alert(1)' }, { telegram: 'https://t.me/a b' }, { website: 'ftp://x.uz' }, { address: { ru: 'x'.repeat(301) } },
    { address: 'str' }, { name: 'Другое имя' }, { phone: '+998901234567' }, {}]) {
    assert.equal((await put('/api/center/profile', bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  const ok = await put('/api/center/profile', { phones: ['+998 71 200 20 61', '+998712002061', '+998 90 111 22 33'], telegram: 'https://t.me/teamuni', website: 'https://teamuni.uz/ru', address: { ru: 'Новый адрес' } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data.edits.phones, ['+998712002061', '+998901112233']);
  assert.equal(ok.data.edits.phone, '+998712002061');
  // свой курс — можно, чужой — 404
  assert.equal((await put('/api/center/courses/k01', { priceUzs: 1 })).status, 404);
  assert.equal((await put('/api/center/courses/nope', { priceUzs: 1 })).status, 404);
  for (const bad of [{ priceUzs: -5 }, { priceUzs: '100' }, { priceUzs: 1.5 }, { priceUzs: 2e9 }, { pricePer: 'year' }, { format: 'x' }, { title: { ru: 'x'.repeat(121) } },
    { title: { ru: '' } }, { hidden: 'yes' }, { centerId: 'c01' }, { id: 'k99' }]) {
    assert.equal((await put('/api/center/courses/k16', bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  const c1 = await put('/api/center/courses/k16', { priceUzs: 5000000, pricePer: 'month', title: { ru: 'Pre-Foundation (новая цена)', uz: 'Pre-Foundation' }, hidden: false });
  assert.equal(c1.status, 200);
  assert.equal((await put('/api/center/courses/k16', { format: 'hybrid' })).data.edits.priceUzs, 5000000, 'правки складываются');
  // публично: подмешивается фронтом
  const ov = await call(LEADS, '/api/catalog-overrides', { headers: via('203.0.113.98') });
  assert.equal(ov.status, 200);
  assert.equal(ov.data.centers.c08.website, 'https://teamuni.uz/ru');
  assert.equal(ov.data.courses.k16.priceUzs, 5000000); assert.equal(ov.data.courses.k16.format, 'hybrid');
  assert.equal(ov.data.centers.c01, undefined, 'у других центров правок нет');
  assert.ok(!JSON.stringify(ov.data).includes('edit-c08'), 'в правках нет email и служебных данных');
  // профиль показывает каталог + правки
  const prof2 = (await call(LEADS, '/api/center/profile', { headers: via(ip), cookie: a.cookie })).data;
  assert.equal(prof2.courses[0].priceUzs, 5000000); assert.equal(prof2.center.website, 'https://teamuni.uz/ru');
  // сброс
  assert.equal((await put('/api/center/courses/k16', { reset: true })).status, 200);
  assert.equal((await put('/api/center/profile', { reset: true })).status, 200);
  const ov2 = await call(LEADS, '/api/catalog-overrides', { headers: via('203.0.113.98') });
  assert.equal(ov2.data.courses.k16, undefined); assert.equal(ov2.data.centers.c08, undefined);
});

test('пара ребёнок ↔ родитель: создание, ответ родителя, чтение, лимиты и проверка ввода', async () => {
  const ip = '203.0.113.99', h = via(ip);
  const child = { name: 'Али', answers: { q1: 'a', q2: ['b', 'c'] }, summary: { top: [{ id: 'it', p: 80 }, { id: 'eng', p: 55 }] } };
  const mk = await call(LEADS, '/api/pair', { method: 'POST', headers: h, body: child });
  assert.equal(mk.status, 201);
  assert.match(mk.data.token, /^[0-9a-f]{32}$/);
  const days = (Date.parse(mk.data.expires_at) - Date.now()) / 864e5;
  assert.ok(days > 89 && days <= 90 + 1 / 864, 'срок жизни 90 дней');   // допуск ~100 мс: часы двух процессов на Windows расходятся
  const t = mk.data.token;
  const g1 = await call(LEADS, `/api/pair/${t}`, { headers: h });
  assert.equal(g1.status, 200); assert.equal(g1.data.parent, null);
  assert.deepEqual(g1.data.child.summary, child.summary); assert.deepEqual(g1.data.child.answers, child.answers); assert.equal(g1.data.child.name, 'Али');
  const par = { name: 'Папа', answers: { q1: 'b' }, summary: { top: [{ id: 'law', p: 70 }] } };
  assert.equal((await call(LEADS, `/api/pair/${t}/parent`, { method: 'POST', headers: h, body: par })).status, 200);
  assert.equal((await call(LEADS, `/api/pair/${t}/parent`, { method: 'POST', headers: h, body: par })).status, 409, 'родитель отвечает один раз');
  const g2 = await call(LEADS, `/api/pair/${t}`, { headers: h });
  assert.deepEqual(g2.data.parent.summary, par.summary); assert.deepEqual(g2.data.child.summary, child.summary);
  assert.ok(g2.data.parent_at);
  // неверные токены и ввод
  assert.equal((await call(LEADS, '/api/pair/' + 'a'.repeat(32), { headers: h })).status, 404);
  assert.equal((await call(LEADS, '/api/pair/abc', { headers: h })).status, 404);
  assert.equal((await call(LEADS, '/api/pair/' + 'a'.repeat(32) + '/parent', { method: 'POST', headers: h, body: par })).status, 404);
  assert.equal((await call(LEADS, '/api/pair', { method: 'POST', headers: h, body: { answers: {} } })).status, 400, 'нет баллов');
  assert.equal((await call(LEADS, '/api/pair', { method: 'POST', headers: h, body: { summary: [1] } })).status, 400);
  assert.equal((await call(LEADS, '/api/pair', { method: 'POST', headers: h, body: { summary: { a: 1 }, answers: 'x' } })).status, 400);
  assert.equal((await call(LEADS, '/api/pair', { method: 'POST', headers: h, body: { summary: { a: 'x'.repeat(21000) } } })).status, 413);
  const huge = await call(LEADS, '/api/pair', { method: 'POST', headers: h, body: { summary: { a: 'x'.repeat(70000) } } }).catch(() => ({ status: 413 }));   // сервер может оборвать соединение
  assert.equal(huge.status, 413, 'тело больше 60 КБ');
  // срок жизни: просроченная пара не отдаётся
  const { createClient } = require('@libsql/client');
  const mk2 = await call(LEADS, '/api/pair', { method: 'POST', headers: h, body: child });
  const c = createClient({ url: 'file:' + LEADS_DB.replace(/\\/g, '/') });
  await c.execute({ sql: 'UPDATE pairs SET expires_at = ? WHERE token = ?', args: [Date.now() - 1000, mk2.data.token] });
  c.close();
  assert.equal((await call(LEADS, `/api/pair/${mk2.data.token}`, { headers: h })).status, 404);
  assert.equal((await call(LEADS, `/api/pair/${mk2.data.token}/parent`, { method: 'POST', headers: h, body: par })).status, 404);
  // лимит создания: 15 в час на IP
  const ip2 = via('203.0.113.100');
  let last;
  for (let i = 0; i < 16; i++) last = await call(LEADS, '/api/pair', { method: 'POST', headers: ip2, body: child });
  assert.equal(last.status, 429);
});

test('заявка: без флага leadForm у центра и без LEAD_FORM_CENTERS → 403 lead_form_off', async () => {
  const r = await call(LOCAL, '/api/leads', { method: 'POST', body: lead({ phone: '+998905550000' }) });
  assert.equal(r.status, 403); assert.equal(r.data.error, 'lead_form_off');
  assert.equal((await call(LOCAL, '/api/leads', { method: 'POST', body: lead({ name: 'А' }) })).data.error, 'name_invalid', 'проверка полей идёт раньше');
});

test('правки центра: совпавшее с каталогом не хранится, пустая правка удаляет строку, админ видит список', async () => {
  const ip = '203.0.113.110';
  const a = await centerLogin(ip, 'c06', 'same-c06@test.uz');
  const put = (p, body) => call(LEADS, p, { method: 'PUT', headers: via(ip), cookie: a.cookie, body });
  const prof = (await call(LEADS, '/api/center/profile', { headers: via(ip), cookie: a.cookie })).data;
  const course = prof.courses[0];
  const edits = async () => (await call(LEADS, '/api/admin/center-edits', { headers: adminH(ip) })).data.edits.filter(e => e.center_id === 'c06');
  assert.equal((await call(LEADS, '/api/admin/center-edits', { headers: via(ip) })).status, 403);
  const same = await put('/api/center/profile', { phones: prof.center.phones });
  assert.equal(same.status, 200); assert.deepEqual(same.data.edits, {});
  assert.equal((await put(`/api/center/courses/${course.id}`, { title: course.title })).status, 200);
  assert.equal((await edits()).length, 0, 'ничего не сохранено');
  const chg = await put(`/api/center/courses/${course.id}`, { title: { ru: 'Другое название' } });
  assert.deepEqual(Object.keys(chg.data.edits), ['title']);
  const list = await edits();
  assert.equal(list.length, 1); assert.equal(list[0].course_id, course.id); assert.deepEqual(list[0].fields, ['title']);
  assert.ok(list[0].center_name && list[0].updated_at);
  const back = await put(`/api/center/courses/${course.id}`, { title: course.title });
  assert.deepEqual(back.data.edits, {});
  assert.equal((await edits()).length, 0, 'пустая правка удалила строку');
  // цены: 0 нельзя, максимум не меньше минимума
  assert.equal((await put(`/api/center/courses/${course.id}`, { priceUzs: 0 })).status, 400);
  assert.equal((await put(`/api/center/courses/${course.id}`, { priceUzs: 5000000, priceUzsMax: 4000000 })).status, 400);
  assert.equal((await put(`/api/center/courses/${course.id}`, { priceUzs: 5000000, priceUzsMax: 6000000 })).status, 200);
  assert.equal((await put(`/api/center/courses/${course.id}`, { reset: true })).status, 200);
});

test('удаление входа центра закрывает его сессии', async () => {
  const ip = '203.0.113.111';
  const a = await centerLogin(ip, 'c06', 'del-c06@test.uz');
  assert.equal((await call(LEADS, '/api/center/me', { headers: via(ip), cookie: a.cookie })).status, 200);
  assert.equal((await call(LEADS, `/api/admin/center-access/${a.made.data.id}`, { method: 'DELETE', headers: adminH(ip) })).status, 200);
  assert.equal((await call(LEADS, '/api/center/me', { headers: via(ip), cookie: a.cookie })).status, 401);
  assert.equal((await call(LEADS, '/api/center/login', { method: 'POST', headers: via(ip), body: { email: 'nobody@test.uz', password: 'whatever-123' } })).status, 401, 'неизвестный email');
});

test('pair: общий потолок в минуту на весь сервер', async () => {
  const S = await startServer(3322, { PAIR_CAP_PER_MIN: '2' });
  const body = { summary: { a: 1 } };
  assert.equal((await call(S, '/api/pair', { method: 'POST', body })).status, 201);
  assert.equal((await call(S, '/api/pair', { method: 'POST', body })).status, 201);
  assert.equal((await call(S, '/api/pair', { method: 'POST', body })).status, 429);
});

test('track: vid различает людей за одним IP; суточный потолок', async () => {
  const S = await startServer(3323, { ADMIN_TOKEN: ADMIN, TRACK_CAP_PER_DAY: '3' });
  const v = (vid, extra = {}) => call(S, '/api/track', { method: 'POST', body: { type: 'view', centerId: 'c01', vid, ...extra } });
  await v('user-a'); await v('user-a'); await v('user-b'); await v('bad vid!');   // 3-я запись; vid с пробелом считается как «без vid»
  await v('user-c', { centerId: 'c02' });   // 4-я — выше суточного потолка
  const cs = (await call(S, '/api/admin/center-stats', { headers: adm })).data.centers;
  assert.equal(cs.find(c => c.center_id === 'c01').views, 3, 'a, b и «без vid» — по одной; повтор a отброшен');
  assert.equal(cs.find(c => c.center_id === 'c02'), undefined, 'потолок 3 в сутки');
});

test('за Cloudflare новые маршруты требуют подпись прокси; функция пропускает весь /api/*', async () => {
  assert.equal((await call(PROXIED, '/api/track', { method: 'POST', body: { type: 'view', centerId: 'c01' } })).status, 403);
  assert.equal((await call(PROXIED, '/api/catalog-overrides')).status, 403);
  assert.equal((await call(PROXIED, '/api/pair', { method: 'POST', body: { summary: { a: 1 } } })).status, 403);
  assert.equal((await call(PROXIED, '/api/center/login', { method: 'POST', body: {} })).status, 403);
  assert.equal((await call(PROXIED, '/api/catalog-overrides', { headers: via('203.0.113.101') })).status, 200);
  const fn = fs.readFileSync(path.join(__dirname, '..', 'functions', 'api', '[[path]].js'), 'utf8');
  assert.ok(!/pathname\.(startsWith|match|includes)|switch\s*\(/.test(fn), 'прокси не фильтрует маршруты');
  assert.ok(fn.includes('request.arrayBuffer()') && fn.includes('url.search'), 'тело и query пересылаются');
});

test('код Noventis: клик по контакту запоминается, центр видит только свои коды; catalog-overrides отдаёт leadForm', async () => {
  const ip = '203.0.113.95';
  const cab = await centerLogin(ip, 'c06', 'code-c06@test.uz');
  const other = await centerLogin('203.0.113.96', 'c07', 'code-c07@test.uz');
  assert.equal((await track(ip, { type: 'contact', centerId: 'c06', channel: 'phone', code: 'NV-1A2B3C' })).status, 204);
  assert.equal((await track(ip, { type: 'view', centerId: 'c06', code: 'NV-FFFFFF' })).status, 204, 'показ код не запоминает');
  assert.equal((await track(ip, { type: 'contact', centerId: 'c06', channel: 'telegram', code: 'bad' })).status, 204, 'кривой код молча игнорируется');
  const chk = (cookie, c, from = ip) => call(LEADS, '/api/center/code?c=' + encodeURIComponent(c), { headers: via(from), cookie });
  const ok = await chk(cab.cookie, 'nv-1a2b3c');
  assert.equal(ok.status, 200); assert.equal(ok.data.found, true); assert.equal(ok.data.channel, 'phone');
  assert.equal((await chk(cab.cookie, 'NV-FFFFFF')).data.found, false);
  assert.equal((await chk(other.cookie, 'NV-1A2B3C', '203.0.113.96')).data.found, false, 'другой центр чужие коды не видит');
  assert.equal((await chk(cab.cookie, 'NV-12')).status, 400);
  assert.equal((await call(LEADS, '/api/center/code?c=NV-1A2B3C', { headers: via(ip) })).status, 401, 'без входа центра — 401');
  const ov = await call(LEADS, '/api/catalog-overrides', { headers: via(ip) });
  assert.ok(Array.isArray(ov.data.leadForm) && ov.data.leadForm.includes('c01'), 'центры с записью через сайт видны фронту');
});

test('конвейер: доски хранятся у своего пользователя, ввод проверяется', async () => {
  const a = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Конвейер А', email: uniq('kva'), password: '12345678' } });
  const b = await call(LOCAL, '/api/register', { method: 'POST', body: { name: 'Конвейер Б', email: uniq('kvb'), password: '12345678' } });
  assert.equal((await call(LOCAL, '/api/path')).status, 401);
  assert.equal((await call(LOCAL, '/api/path', { cookie: a.cookie })).data.path, null);
  const path = { cur: 'US|MIT', boards: { 'US|MIT': { field: 'it', at: 1700000000000, cols: { ielts: 'done', site: 'doing', junk: 'check' } } } };
  assert.equal((await call(LOCAL, '/api/path', { method: 'PUT', cookie: a.cookie, body: { path } })).status, 200);
  const got = (await call(LOCAL, '/api/path', { cookie: a.cookie })).data.path;
  assert.equal(got.boards['US|MIT'].cols.ielts, 'done'); assert.equal(got.cur, 'US|MIT');
  assert.equal((await call(LOCAL, '/api/path', { cookie: b.cookie })).data.path, null, 'чужие доски не видны');
  const bad = async p => assert.equal((await call(LOCAL, '/api/path', { method: 'PUT', cookie: a.cookie, body: { path: p } })).status, 400);
  await bad(null);
  await bad({ boards: { 'US|MIT': { cols: { ielts: 'finished' } } } });               // неизвестная колонка
  await bad({ boards: { 'mit': { cols: {} } } });                                      // ключ не «CC|вуз»
  await bad({ boards: Object.fromEntries(Array.from({ length: 11 }, (_, i) => ['US|U' + i, { cols: {} }])) });   // больше 10 досок
  await bad({ boards: { 'US|MIT': { cols: { 'bad id!': 'done' } } } });
});

// ---------- вход Google/Apple, склейка аккаунтов, пароль, удаление ----------
const http = require('node:http');
const crypto = require('node:crypto');
let OA;
async function oauthServer() {
  if (OA) return OA;
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
  const keys = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' }); res.end(JSON.stringify({ keys: [jwk] })); });
  await new Promise(r => keys.listen(3361, r));
  servers.push({ kill: () => keys.close() });
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const sign = (claims, { key = privateKey, kid = 'k1', alg = 'RS256' } = {}) => {
    const data = b64({ alg, kid, typ: 'JWT' }) + '.' + b64(claims);
    return data + '.' + crypto.sign('RSA-SHA256', Buffer.from(data), key).toString('base64url');
  };
  const base = await startServer(3362, {
    GOOGLE_CLIENT_ID: 'gid.apps.test', GOOGLE_CERTS_URL: 'http://localhost:3361/certs',
    APPLE_CLIENT_ID: 'com.noventis.web', APPLE_KEYS_URL: 'http://localhost:3361/keys', ADMIN_TOKEN: ADMIN,
  });
  const now = Math.floor(Date.now() / 1000);
  const g = (o = {}) => ({ iss: 'https://accounts.google.com', aud: 'gid.apps.test', sub: 'g-' + Math.random().toString(36).slice(2), email: uniq('g'), email_verified: true, name: 'Гугл Юзер', exp: now + 3600, ...o });
  const ap = (o = {}) => ({ iss: 'https://appleid.apple.com', aud: 'com.noventis.web', sub: 'a-' + Math.random().toString(36).slice(2), email: uniq('ap'), email_verified: 'true', exp: now + 3600, ...o });
  OA = { base, sign, g, ap, wrongKey: other.privateKey };
  return OA;
}
const googleLogin = (o, credential) => call(o.base, '/api/auth/google', { method: 'POST', body: { credential } });

test('auth/config и выключенный вход: без GOOGLE_CLIENT_ID — 503', async () => {
  const c = await call(LOCAL, '/api/auth/config');
  assert.deepEqual(c.data, { google: null, apple: null });
  assert.equal((await call(LOCAL, '/api/auth/google', { method: 'POST', body: { credential: 'x' } })).data.error, 'google_disabled');
  assert.equal((await call(LOCAL, '/api/auth/google', { method: 'POST', body: { credential: 'x' } })).status, 503);
  assert.equal((await call(LOCAL, '/api/auth/apple', { method: 'POST', body: { id_token: 'x' } })).data.error, 'apple_disabled');
  const o = await oauthServer();
  assert.deepEqual((await call(o.base, '/api/auth/config')).data, { google: 'gid.apps.test', apple: 'com.noventis.web' });
});

test('Google: проверка токена (подпись, iss, aud, exp, email_verified)', async () => {
  const o = await oauthServer();
  const bad = async (credential, what) => { const r = await googleLogin(o, credential); assert.equal(r.status, what === 'unverified' ? 400 : 401, what); assert.ok(!r.cookie, what); };
  await bad('не-токен', 'мусор');
  await bad(o.sign(o.g(), { key: o.wrongKey }), 'чужая подпись');
  await bad(o.sign(o.g(), { kid: 'nope' }), 'неизвестный kid');
  await bad(o.sign(o.g({ iss: 'https://evil.example' })), 'iss');
  await bad(o.sign(o.g({ aud: 'other-client' })), 'aud');
  await bad(o.sign(o.g({ exp: Math.floor(Date.now() / 1000) - 10 })), 'exp');
  await bad(o.sign(o.g({ email_verified: false })), 'unverified');
  await bad(o.sign(o.g(), { alg: 'none' }), 'alg');
  const ok = await googleLogin(o, o.sign(o.g({ iss: 'accounts.google.com' })));
  assert.equal(ok.status, 200); assert.ok(ok.cookie.startsWith('kj_session='));
});

test('Google: новый аккаунт без пароля, повторный вход, /api/me, пароль не пускает', async () => {
  const o = await oauthServer();
  const claims = o.g();
  const r1 = await googleLogin(o, o.sign(claims));
  const me = (await call(o.base, '/api/me?full=1', { cookie: r1.cookie })).data;
  assert.equal(me.user.email, claims.email.toLowerCase()); assert.equal(me.user.name, 'Гугл Юзер');
  assert.deepEqual(me.providers, ['google']); assert.equal(me.has_password, false);
  const r2 = await googleLogin(o, o.sign(claims));
  assert.equal((await call(o.base, '/api/me', { cookie: r2.cookie })).data.user.id, me.user.id, 'тот же пользователь');
  for (const password of ['', 'x', 'password123', 'null']) {
    const l = await call(o.base, '/api/login', { method: 'POST', body: { email: claims.email, password } });
    assert.equal(l.status, 401); assert.ok(!l.cookie);
  }
  assert.deepEqual((await call(o.base, '/api/login', { method: 'POST', body: { email: claims.email, password: 'password123' } })).data.providers, ['google']);
});

test('склейка: Google на почту с паролем — тот же пользователь; регистрация на занятую Google-почту — 409 с providers', async () => {
  const o = await oauthServer();
  const email = uniq('merge');
  const reg = await call(o.base, '/api/register', { method: 'POST', body: { name: 'Парольный', email, password: '12345678' } });
  const id = (await call(o.base, '/api/me', { cookie: reg.cookie })).data.user.id;
  const g = await googleLogin(o, o.sign(o.g({ email: email.toUpperCase() })));
  const me = (await call(o.base, '/api/me?full=1', { cookie: g.cookie })).data;
  assert.equal(me.user.id, id, 'привязано к существующему');
  // защита от захвата: старый пароль и старые сессии аннулированы, хозяин почты задаёт новый в кабинете
  assert.equal((await call(o.base, '/api/me', { cookie: reg.cookie })).data.user, null);
  assert.equal((await call(o.base, '/api/login', { method: 'POST', body: { email, password: '12345678' } })).status, 401);
  assert.deepEqual(me.providers, ['google']);
  const dup = await call(o.base, '/api/register', { method: 'POST', body: { name: 'Кто-то', email, password: '12345678' } });
  assert.equal(dup.status, 409); assert.equal(dup.data.error, 'email_taken'); assert.deepEqual(dup.data.providers, ['google']);
  // неподтверждённая почта не склеивается
  const un = await googleLogin(o, o.sign(o.g({ email: uniq('merge'), email_verified: false })));
  assert.equal(un.status, 400);
});

test('пароль: задать без старого, сменить только со старым; отвязать — не последний способ', async () => {
  const o = await oauthServer();
  const claims = o.g();
  const s = await googleLogin(o, o.sign(claims));
  const other = await googleLogin(o, o.sign(claims));   // вторая сессия
  const pw = (body, cookie) => call(o.base, '/api/account/password', { method: 'POST', cookie, body });
  assert.equal((await pw({ new_password: 'short' }, s.cookie)).status, 400);
  assert.equal((await pw({ new_password: 'newpass123' }, '')).status, 401);
  assert.equal((await call(o.base, '/api/account/identity/google', { method: 'DELETE', cookie: s.cookie })).data.error, 'last_method');
  assert.equal((await pw({ new_password: 'newpass123' }, s.cookie)).status, 200);
  assert.equal((await call(o.base, '/api/me', { cookie: other.cookie })).data.user, null, 'остальные сессии закрыты');
  const me = (await call(o.base, '/api/me?full=1', { cookie: s.cookie })).data;
  assert.equal(me.has_password, true); assert.deepEqual(me.providers, ['password', 'google']);
  assert.equal((await pw({ new_password: 'another123' }, s.cookie)).status, 401, 'без старого нельзя');
  assert.equal((await pw({ password: 'wrong', new_password: 'another123' }, s.cookie)).status, 401);
  assert.equal((await pw({ password: 'newpass123', new_password: 'another123' }, s.cookie)).status, 200);
  assert.equal((await call(o.base, '/api/login', { method: 'POST', body: { email: claims.email, password: 'another123' } })).status, 200);
  assert.equal((await call(o.base, '/api/account/identity/apple', { method: 'DELETE', cookie: s.cookie })).status, 404);
  assert.equal((await call(o.base, '/api/account/identity/facebook', { method: 'DELETE', cookie: s.cookie })).status, 400);
  const del = await call(o.base, '/api/account/identity/google', { method: 'DELETE', cookie: s.cookie });
  assert.equal(del.status, 200); assert.deepEqual(del.data.providers, ['password']);
  assert.deepEqual((await call(o.base, '/api/me?full=1', { cookie: s.cookie })).data.providers, ['password']);
});

test('Apple: вход по sub (почта скрыта/не пришла), имя из user, привязка к почте', async () => {
  const o = await oauthServer();
  const claims = o.ap();
  const r1 = await call(o.base, '/api/auth/apple', { method: 'POST', body: { id_token: o.sign(claims), user: { name: { firstName: 'Али', lastName: 'Валиев' } } } });
  assert.equal(r1.status, 200);
  const me = (await call(o.base, '/api/me?full=1', { cookie: r1.cookie })).data;
  assert.equal(me.user.name, 'Али Валиев'); assert.deepEqual(me.providers, ['apple']);
  // следующий вход: почты в токене нет — находим по sub
  const r2 = await call(o.base, '/api/auth/apple', { method: 'POST', body: { id_token: o.sign({ ...claims, email: undefined, email_verified: undefined }) } });
  assert.equal(r2.status, 200);
  assert.equal((await call(o.base, '/api/me', { cookie: r2.cookie })).data.user.id, me.user.id);
  // чужой aud (токен Google для Apple) не принимается
  assert.equal((await call(o.base, '/api/auth/apple', { method: 'POST', body: { id_token: o.sign(o.g()) } })).status, 401);
  // новый sub без почты — аккаунт не создаём
  assert.equal((await call(o.base, '/api/auth/apple', { method: 'POST', body: { id_token: o.sign(o.ap({ email: undefined })) } })).data.error, 'email_required');
  // привязка Apple к Google-аккаунту → разбивка «несколько»
  const gc = o.g();
  await googleLogin(o, o.sign(gc));
  const link = await call(o.base, '/api/auth/apple', { method: 'POST', body: { id_token: o.sign(o.ap({ email: gc.email })) } });
  assert.deepEqual((await call(o.base, '/api/me?full=1', { cookie: link.cookie })).data.providers, ['google', 'apple']);
});

test('удаление аккаунта: данные стираются, заявки/заказы остаются обезличенными, сессия закрыта', async () => {
  const o = await oauthServer();
  const claims = o.g();
  const s = await googleLogin(o, o.sign(claims));
  const uid = (await call(o.base, '/api/me', { cookie: s.cookie })).data.user.id;
  await call(o.base, '/api/results', { method: 'POST', cookie: s.cookie, body: { category: 'work', answers: { q: 1 }, summary: { top: 'it' } } });
  await call(o.base, '/api/favorites', { method: 'POST', cookie: s.cookie, body: { name: 'KAIST', place: 'kr', web: '' } });
  await call(o.base, '/api/calcs', { method: 'POST', cookie: s.cookie, body: { kind: 'cost', data: { a: 1 } } });
  const before = await call(o.base, `/api/admin/users/${uid}`, { headers: { 'x-admin-token': ADMIN } });
  assert.equal(before.data.results.length, 1);
  assert.equal((await call(o.base, '/api/account', { method: 'DELETE', cookie: s.cookie, body: {} })).data.error, 'confirm_required');
  assert.equal((await call(o.base, '/api/account', { method: 'DELETE', cookie: s.cookie, body: { confirm: 'delete' } })).status, 400);
  assert.equal((await call(o.base, '/api/account', { method: 'DELETE', body: { confirm: 'DELETE' } })).status, 401);
  const del = await call(o.base, '/api/account', { method: 'DELETE', cookie: s.cookie, body: { confirm: 'DELETE' } });
  assert.equal(del.status, 200); assert.ok(/Max-Age=0/.test(del.rawCookie));
  assert.equal((await call(o.base, '/api/me', { cookie: s.cookie })).data.user, null);
  assert.equal((await call(o.base, `/api/admin/users/${uid}`, { headers: { 'x-admin-token': ADMIN } })).status, 404);
  // тот же Google снова входит как новый пользователь
  const again = await googleLogin(o, o.sign(claims));
  assert.notEqual((await call(o.base, '/api/me', { cookie: again.cookie })).data.user.id, uid);
});

test('удаление аккаунта: заказы и карты переходят к заглушке, user_id в заявках обнуляется', async () => {
  const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'noventis-')), 'del.db');
  const env = { ROADMAP_STUB: '1', ADMIN_TOKEN: ADMIN, LEAD_FORM_CENTERS: 'c01' };
  let base = await startServer(3363, env, dbFile);
  const reg = await call(base, '/api/register', { method: 'POST', body: { name: 'Удаляемый', email: uniq('del'), password: '12345678' } });
  const uid = (await call(base, '/api/me', { cookie: reg.cookie })).data.user.id;
  // заказ и карту кладём напрямую в базу (оплата — внешняя): останавливаем сервер, пишем, поднимаем снова
  const proc = servers.pop();
  await new Promise(res => { proc.once('exit', res); proc.kill(); });
  const { createClient } = require('@libsql/client');
  const c = createClient({ url: 'file:' + dbFile.replace(/\\/g, '/') });
  await c.execute({ sql: `INSERT INTO orders (code, user_id, method, amount, currency, status) VALUES ('NV-DELTST', ?, 'click', 60000, 'UZS', 'paid')`, args: [uid] });
  await c.execute({ sql: `INSERT INTO roadmaps (user_id, order_id, input, plan) VALUES (?, 1, '{}', '{}')`, args: [uid] });
  await c.execute({ sql: `INSERT INTO leads (user_id, name, phone, city, course_id, center_id) VALUES (?, 'Лид', '+998901234567', 'Ташкент', 'x', 'c01')`, args: [uid] });
  await c.execute({ sql: `INSERT INTO visits (day, path, vid, user_id) VALUES ('2026-12-01', '/', 'v1', ?)`, args: [uid] });
  c.close();
  base = await startServer(3363, env, dbFile);
  const login = await call(base, '/api/login', { method: 'POST', body: { email: (await (async () => { const cc = createClient({ url: 'file:' + dbFile.replace(/\\/g, '/') }); const r = await cc.execute({ sql: 'SELECT email FROM users WHERE id = ?', args: [uid] }); cc.close(); return r.rows[0].email; })()), password: '12345678' } });
  assert.equal(login.status, 200);
  assert.equal((await call(base, '/api/account', { method: 'DELETE', cookie: login.cookie, body: { confirm: 'DELETE' } })).status, 200);
  const chk = createClient({ url: 'file:' + dbFile.replace(/\\/g, '/') });
  const one = async (sql) => (await chk.execute(sql)).rows[0];
  const stub = await one(`SELECT id, pass_hash FROM users WHERE email = 'deleted-account@noventis.invalid'`);
  assert.ok(stub && stub.pass_hash === '');
  assert.equal(Number((await one(`SELECT user_id FROM orders WHERE code = 'NV-DELTST'`)).user_id), Number(stub.id));
  assert.equal(Number((await one('SELECT user_id FROM roadmaps WHERE order_id = 1')).user_id), Number(stub.id));
  assert.equal((await one(`SELECT user_id FROM leads WHERE phone = '+998901234567'`)).user_id, null);
  assert.equal((await one(`SELECT user_id FROM visits WHERE vid = 'v1'`)).user_id, null);
  assert.equal(Number((await one(`SELECT COUNT(*) AS n FROM users WHERE id = ${uid}`)).n), 0);
  chk.close();
  // заглушку нельзя занять регистрацией и нельзя войти
  assert.equal((await call(base, '/api/register', { method: 'POST', body: { name: 'Хакер', email: 'deleted-account@noventis.invalid', password: '12345678' } })).status, 409);
  assert.equal((await call(base, '/api/login', { method: 'POST', body: { email: 'deleted-account@noventis.invalid', password: '' } })).status, 401);
});

test('админка: сводка пользователей по способу входа, доступ только админу', async () => {
  const o = await oauthServer();
  const adm = { 'x-admin-token': ADMIN };
  assert.equal((await call(o.base, '/api/admin/users-summary')).status, 403);
  const a = (await call(o.base, '/api/admin/users-summary', { headers: adm })).data;
  await call(o.base, '/api/register', { method: 'POST', body: { name: 'Парольный', email: uniq('sum'), password: '12345678' } });
  await googleLogin(o, o.sign(o.g()));
  await call(o.base, '/api/auth/apple', { method: 'POST', body: { id_token: o.sign(o.ap()) } });
  const b = (await call(o.base, '/api/admin/users-summary', { headers: adm })).data;
  assert.equal(b.total - a.total, 3); assert.equal(b.new_1d - a.new_1d, 3); assert.ok(b.new_30d >= b.new_7d && b.new_7d >= b.new_1d);
  assert.equal(b.by_method.password - a.by_method.password, 1);
  assert.equal(b.by_method.google - a.by_method.google, 1);
  assert.equal(b.by_method.apple - a.by_method.apple, 1);
  assert.equal(b.by_method.multiple, a.by_method.multiple);
  const st = (await call(o.base, '/api/admin/stats', { headers: adm })).data;
  assert.equal(st.users_summary.total, b.total);
});

test('CSRF: изменяющий запрос не в JSON и без своего Origin — 403; с Origin сайта или JSON — проходит; маяки исключены', async () => {
  const raw = (p, headers, body = '{}') => fetch(LOCAL + p, { method: 'POST', headers, body });
  assert.equal((await raw('/api/logout', { 'content-type': 'text/plain' })).status, 403);
  assert.equal((await raw('/api/login', { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' }, 'email=a&password=b')).status, 403);
  assert.equal((await raw('/api/logout', {})).status, 403, 'без Content-Type и без Origin');
  assert.equal((await raw('/api/logout', { 'content-type': 'text/plain', origin: 'https://noventis.pages.dev' })).status, 200);
  assert.equal((await raw('/api/logout', { 'content-type': 'application/json; charset=utf-8' })).status, 200);
  assert.equal((await raw('/api/visit', { 'content-type': 'text/plain' }, '{}')).status, 204, 'маяк visit — text/plain');
  assert.equal((await raw('/api/track', { 'content-type': 'text/plain' }, '{}')).status, 400, 'track доходит до проверки полей');
});

test('/api/me: providers только с ?full=1; has_password всегда; заглушка не в списке админа; удаление чистит карту и ip заявки', async () => {
  const o = await oauthServer();
  const s = await googleLogin(o, o.sign(o.g()));
  const plain = (await call(o.base, '/api/me', { cookie: s.cookie })).data;
  assert.equal(plain.providers, undefined); assert.equal(plain.has_password, false); assert.equal(plain.user.hp, undefined);
  assert.deepEqual((await call(o.base, '/api/me?full=1', { cookie: s.cookie })).data.providers, ['google']);
  const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'noventis-')), 'clean.db');
  const env = { ADMIN_TOKEN: ADMIN };
  let base = await startServer(3364, env, dbFile);
  const email = uniq('cln');
  const reg = await call(base, '/api/register', { method: 'POST', body: { name: 'Чистка', email, password: '12345678' } });
  const uid = (await call(base, '/api/me', { cookie: reg.cookie })).data.user.id;
  const proc = servers.pop();
  await new Promise(res => { proc.once('exit', res); proc.kill(); });
  const { createClient } = require('@libsql/client');
  const c = createClient({ url: 'file:' + dbFile.replace(/\\/g, '/') });
  await c.execute({ sql: `INSERT INTO orders (code, user_id, method, amount, currency, status) VALUES ('NV-CLNTST', ?, 'click', 1, 'UZS', 'paid')`, args: [uid] });
  await c.execute({ sql: `INSERT INTO roadmaps (user_id, order_id, input, plan, progress) VALUES (?, 1, '{"countries":["US"]}', '{"x":1}', '{"t1":true}')`, args: [uid] });
  await c.execute({ sql: `INSERT INTO leads (user_id, name, phone, city, course_id, center_id, ip) VALUES (?, 'Лид', '+998901234500', 'Ташкент', 'x', 'c01', '198.51.100.7')`, args: [uid] });
  base = await startServer(3364, env, dbFile);
  await call(base, '/api/account', { method: 'DELETE', cookie: reg.cookie, body: { confirm: 'DELETE' } });
  const rm = (await c.execute('SELECT input, plan, progress FROM roadmaps WHERE order_id = 1')).rows[0];
  assert.deepEqual([rm.input, rm.plan, rm.progress], ['{}', '{}', '{}']);
  const ld = (await c.execute(`SELECT user_id, ip FROM leads WHERE phone = '+998901234500'`)).rows[0];
  assert.equal(ld.user_id, null); assert.equal(ld.ip, '');
  c.close();
  const list = (await call(base, '/api/admin/users', { headers: { 'x-admin-token': ADMIN } })).data;
  assert.ok(!list.users.some(u => u.email === 'deleted-account@noventis.invalid'), 'заглушка скрыта');
  const sum = (await call(base, '/api/admin/users-summary', { headers: { 'x-admin-token': ADMIN } })).data;
  assert.equal(list.total, sum.total);
});
