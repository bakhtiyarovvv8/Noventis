// Noventis — сервер: http + база Turso (libSQL, тот же SQLite) + crypto.scrypt
const http = require('node:http');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const crypto = require('node:crypto');
const { createClient } = require('@libsql/client');

// --- настройки из .env (локально) или из переменных окружения (на Render)
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* .env нет — берём переменные окружения */ }

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const SESSION_DAYS = 30;
// Секрет, который знает только прокси на Cloudflare. Задан → сервер принимает /api только через Cloudflare.
const PROXY_KEY = (process.env.PROXY_KEY || '').trim();
const PROD = process.env.NODE_ENV === 'production';

// Без TURSO_DATABASE_URL работаем с локальным файлом — удобно для разработки.
fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
const db = createClient({
  url: (process.env.TURSO_DATABASE_URL || '').trim() || 'file:' + path.join(__dirname, 'data', 'noventis.db').replace(/\\/g, '/'),
  authToken: (process.env.TURSO_AUTH_TOKEN || '').trim() || undefined,
});
const one = async (sql, ...args) => (await db.execute({ sql, args })).rows[0] || null;
const all = async (sql, ...args) => (await db.execute({ sql, args })).rows;
const run = (sql, ...args) => db.execute({ sql, args });

const ready = db.batch([
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    answers TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  'CREATE INDEX IF NOT EXISTS results_user ON results(user_id)',
  // избранные вузы: place — код страны (UZ) или региона (us)
  `CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    place TEXT NOT NULL,
    web TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, name, place)
  )`,
  // личный план по неделям: один на пользователя, data — JSON (вуз, направление, дедлайн, недели с задачами)
  `CREATE TABLE IF NOT EXISTS plans (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  // календарь: только то, что пользователь добавил сам (из плана или вручную)
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'task',
    url TEXT NOT NULL DEFAULT '',
    UNIQUE (user_id, title, date)
  )`,
  // сохранённые расчёты калькуляторов: kind — chances | cost, data — JSON с вводом и итогом
  `CREATE TABLE IF NOT EXISTS calcs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  'CREATE INDEX IF NOT EXISTS calcs_user ON calcs(user_id)',
  // заявки на курсы учебных центров (лиды). user_id пустой, если человек не входил.
  // test_summary / countries / unis — JSON-текст. status: new | sent | done | rejected
  `CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    city TEXT NOT NULL,
    course_id TEXT NOT NULL,
    center_id TEXT NOT NULL,
    course_title TEXT NOT NULL DEFAULT '',
    center_name TEXT NOT NULL DEFAULT '',
    field TEXT NOT NULL DEFAULT '',
    test_summary TEXT NOT NULL DEFAULT '',
    countries TEXT NOT NULL DEFAULT '',
    unis TEXT NOT NULL DEFAULT '',
    lang TEXT NOT NULL DEFAULT 'ru',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    status TEXT NOT NULL DEFAULT 'new',
    ip TEXT NOT NULL DEFAULT ''
  )`,
  'CREATE INDEX IF NOT EXISTS leads_created ON leads(created_at)',
  'CREATE INDEX IF NOT EXISTS leads_phone ON leads(phone)',
  'CREATE INDEX IF NOT EXISTS leads_user ON leads(user_id)',
  // посещения: свой счётчик. IP не храним. day — YYYY-MM-DD по Ташкенту (UTC+5), ts — UTC, vid — анонимный id из браузера,
  // device: mobile | tablet | desktop, ref — только хост реферера, lang: ru | en | uz
  `CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    ts TEXT NOT NULL DEFAULT (datetime('now')),
    path TEXT NOT NULL,
    vid TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    device TEXT NOT NULL DEFAULT 'desktop',
    ref TEXT NOT NULL DEFAULT '',
    lang TEXT NOT NULL DEFAULT 'ru'
  )`,
  // покрывающий индекс для stats (все запросы по visits идут только по нему, без чтения таблицы); старый visits_day он заменяет
  // ref тоже в индексе — иначе запрос «источники» читает таблицу
  'CREATE INDEX IF NOT EXISTS visits_cover2 ON visits(day, vid, path, device, ref)',
  'DROP INDEX IF EXISTS visits_cover',
  'DROP INDEX IF EXISTS visits_day',
  'CREATE INDEX IF NOT EXISTS visits_user ON visits(user_id, ts)',
  'CREATE INDEX IF NOT EXISTS results_created ON results(created_at)',
  // платная «Дорожная карта»: заказ (оплата) → один план. method: lemon | click; status: pending | paid | cancelled | refunded.
  // amount — в валюте заказа (USD для lemon, UZS для click); provider_ref — id заказа в Lemon Squeezy или 'manual'.
  `CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id),
    method TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    provider_ref TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    paid_at TEXT,
    used_at TEXT,
    roadmap_id INTEGER
  )`,
  'CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id, created_at)',
  'CREATE INDEX IF NOT EXISTS orders_status ON orders(status, created_at)',
  'CREATE INDEX IF NOT EXISTS orders_paid ON orders(status, paid_at)',
  // сохранённый план: input и plan — JSON; progress — JSON-объект {"<id задачи>": true}; один заказ = один план
  `CREATE TABLE IF NOT EXISTS roadmaps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id),
    input TEXT NOT NULL,
    plan TEXT NOT NULL,
    progress TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  'CREATE INDEX IF NOT EXISTS roadmaps_user ON roadmaps(user_id, id)',
], 'write').then(async () => {
  // миграция для баз, где leads уже есть: поле is_demo (1 — курс-пример)
  const cols = await db.execute('PRAGMA table_info(leads)');
  if (!cols.rows.some(c => c.name === 'is_demo')) await db.execute('ALTER TABLE leads ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0');
  await db.execute('CREATE INDEX IF NOT EXISTS leads_ip_created ON leads(ip, created_at)');
  // миграция: ссылка на оплату Lemon хранится в заказе, чтобы можно было вернуться к оплате
  const ocols = await db.execute('PRAGMA table_info(orders)');
  if (!ocols.rows.some(c => c.name === 'checkout_url')) await db.execute('ALTER TABLE orders ADD COLUMN checkout_url TEXT');
});

const hashPassword = (password, salt) => new Promise((resolve, reject) =>
  crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (e, key) => e ? reject(e) : resolve(key.toString('hex'))));

// --- откуда пришёл запрос
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const viaCloudflare = req => !!PROXY_KEY && safeEqual(req.headers['x-noventis-proxy-key'] || '', PROXY_KEY);

// Реальный IP посетителя. Прокси на Cloudflare кладёт в x-noventis-client-ip значение CF-Connecting-IP.
// Доверяем ему, только если запрос подписан секретом PROXY_KEY, иначе любой мог бы подставить чужой IP.
function clientIp(req) {
  if (viaCloudflare(req)) {
    const ip = String(req.headers['x-noventis-client-ip'] || '').trim();
    if (net.isIP(ip)) return ip;
  }
  return req.socket.remoteAddress || 'unknown';
}

// --- лимиты запросов: окно 15 минут
const WINDOW = 15 * 60 * 1000;
// вход/регистрация: 10 попыток на связку IP + email. За одним IP в Узбекистане часто сидят
// сотни людей (мобильные операторы, школы), поэтому один IP целиком не блокируем.
const authHits = new Map();
const authKey = (ip, email) => ip + '|' + str(email).trim().toLowerCase();
const apiHits = new Map();   // все запросы к API: 300
function overLimit(map, ip, max) {
  const now = Date.now();
  const rec = map.get(ip);
  if (!rec || now - rec.t > WINDOW) { map.set(ip, { n: 1, t: now }); return false; }
  return ++rec.n > max;
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

async function currentUser(req) {
  const token = parseCookies(req).kj_session;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  return one(`
    SELECT u.id, u.name, u.email, u.created_at FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ?`, token, Date.now());
}

const cookie = (value, maxAge) =>
  `kj_session=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${PROD ? '; Secure' : ''}`;

async function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)',
    token, userId, Date.now() + SESSION_DAYS * 864e5);
  res.setHeader('Set-Cookie', cookie(token, SESSION_DAYS * 86400));
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function noContent(res) { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); }

class HttpError extends Error { constructor(status, code) { super(code); this.status = status; } }

function readBody(req, maxBytes = 200_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > maxBytes) { reject(new HttpError(413, 'too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw 0;
        resolve(body);
      } catch { reject(new HttpError(400, 'bad_json')); }
    });
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const str = v => (typeof v === 'string' ? v : '');
const isPlainObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

// --- заявки на курсы
const LEAD_STATUSES = ['new', 'sent', 'done', 'rejected'];
const ORDER_STATUSES = ['pending', 'paid', 'cancelled', 'refunded'];
const LEAD_MSG = {
  ru: { too_many_leads: 'Слишком много заявок с вашего адреса. Попробуйте позже.', duplicate_lead: 'Вы уже оставили заявку на этот курс. Пока это пример центра — заявка сохранена у нас.' },
  en: { too_many_leads: 'Too many requests from your address. Please try again later.', duplicate_lead: 'You have already applied for this course. This is a sample center for now — your request is saved with us.' },
  uz: { too_many_leads: 'Manzilingizdan juda koʻp ariza yuborildi. Keyinroq urinib koʻring.', duplicate_lead: 'Siz bu kursga allaqachon ariza qoldirgansiz. Hozircha bu markaz namuna — ariza bizda saqlangan.' },
};

// Каталог курсов/центров и направления берём из public/js (как scripts/check-start-data.js); грузим один раз при первой заявке
let catalogCache = null;
function catalog() {
  if (catalogCache) return catalogCache;
  const vm = require('node:vm');
  const js = path.join(PUBLIC, 'js');
  const read = f => fs.readFileSync(path.join(js, f), 'utf8');
  const ctx = { window: {}, console: { log() {}, warn() {}, error() {} } };
  vm.createContext(ctx);
  vm.runInContext(read('data.js') + '\n' + read('abroad.js').replace(/^const GRANT_INFO/m, 'var GRANT_INFO') + '\n' + read('unis-data.js') +
    ';this.UNIS=UNIS;this.FIELDS=FIELDS;this.AREAS=AREAS;this.COUNTRIES=COUNTRIES;this.uniFits=uniFits;this.findUni=findUni;', ctx, { filename: 'base' });
  vm.runInContext(read('start-data.js'), ctx, { filename: 'start-data.js' });
  const S = ctx.window.START;
  catalogCache = {
    courses: new Map(S.COURSES.map(c => [c.id, { id: c.id, centerId: c.centerId, title: str(c.title && c.title.ru), demo: !!c.demo }])),
    centers: new Map(S.CENTERS.map(c => [c.id, { id: c.id, name: str(c.name && c.name.ru) }])),
    fields: new Set(Object.keys(ctx.FIELDS)),
  };
  return catalogCache;
}
// убираем невидимые и управляющие символы, затем trim
const cleanText = v => str(v).replace(/[\p{Cc}\p{Cf}​-‏⁠﻿]/gu, '').trim();
// +998 и 9 цифр; пробелы, дефисы, скобки допускаются; возвращает +998XXXXXXXXX или ''
function normPhone(v) {
  const s = str(v).trim();
  if (s.length > 25 || /[^\d\s\-()+]/.test(s) || s.indexOf('+', 1) > 0) return '';
  const d = s.replace(/\D/g, '');
  return /^998\d{9}$/.test(d) ? '+' + d : '';
}
// JSON-поле (объект или массив) → текст до 4 КБ; null — слишком большое или неверное
function jsonField(v) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v !== 'object') return null;
  const t = JSON.stringify(v);
  return t.length <= 4096 ? t : null;
}
const parseJson = t => { try { return t ? JSON.parse(t) : null; } catch { return null; } };
// ip наружу не отдаём (он нужен только серверу для лимита заявок)
const leadOut = ({ ip: _ip, ...r }) => ({ ...r, test_summary: parseJson(r.test_summary), countries: parseJson(r.countries), unis: parseJson(r.unis) });

// доступ админа: заголовок x-admin-token или Authorization: Bearer; без ADMIN_TOKEN (≥16 символов) в .env — всегда 403
const ADMIN_TOKEN = (process.env.ADMIN_TOKEN || '').trim();
function isAdmin(req) {
  if (ADMIN_TOKEN.length < 16) return false;
  const bearer = str(req.headers.authorization).replace(/^Bearer\s+/i, '');
  const t = str(req.headers['x-admin-token']) || bearer;
  return !!t && safeEqual(t, ADMIN_TOKEN);
}
// роль admin по входу: email пользователя есть в ADMIN_EMAILS (через запятую, без учёта регистра)
const ADMIN_EMAILS = new Set((process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
const isAdminUser = u => !!u && ADMIN_EMAILS.has(str(u.email).trim().toLowerCase());

// ---------- посещения ----------
// Белый список страниц: public/*.html → /имя, index → /
const VISIT_PATHS = new Set(['/']);
try {
  for (const f of fs.readdirSync(PUBLIC)) if (f.endsWith('.html') && f !== 'index.html' && f !== 'admin.html') VISIT_PATHS.add('/' + f.slice(0, -5));
} catch { /* public нет — остаётся только / */ }
const OWN_HOSTS = new Set(['noventis.pages.dev', 'noventis.onrender.com', 'localhost', '127.0.0.1',
  ...(process.env.SITE_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)]);
// лимиты записи визитов: IP+vid 300/час, IP 3000/час (NAT мобильных операторов), весь сервер 200/минуту
const visitIpHits = new Map(), visitIpVidHits = new Map();
const VISIT_WINDOW = 36e5;
const visitGlobal = { n: 0, t: 0 };
const VISIT_CAP_PER_MIN = Math.max(1, parseInt(process.env.VISIT_CAP_PER_MIN, 10) || 200);   // тесты задают свой
function visitCount(map, key, max) {
  const now = Date.now(), rec = map.get(key);
  if (!rec || now - rec.t > VISIT_WINDOW) {
    if (map.size >= 100_000) map.clear();   // страховка от раздувания
    map.set(key, { n: 1, t: now }); return false;
  }
  return ++rec.n > max;
}
function visitGlobalOver() {
  const now = Date.now();
  if (now - visitGlobal.t > 6e4) { visitGlobal.t = now; visitGlobal.n = 0; }
  return ++visitGlobal.n > VISIT_CAP_PER_MIN;   // 200/мин ≈ 8,6 млн строк в месяц максимум — ниже бесплатных 10 млн записей Turso
}
// день по Ташкенту (UTC+5)
const tashkentDay = (offsetDays = 0) => new Date(Date.now() + 5 * 36e5 + offsetDays * 864e5).toISOString().slice(0, 10);
// Общая запись визита (POST /api/visit и GET /api/me?vp=…). Ничего не бросает наружу, при неверном вводе или лимите молча выходит.
async function recordVisit(req, ip, b, user) {
  try {
    if (BOT_RE.test(str(req.headers['user-agent']))) return;
    const p = visitPath(b.path), vid = str(b.vid);
    if (!p || !/^[A-Za-z0-9_-]{1,40}$/.test(vid)) return;
    if (visitCount(visitIpHits, ip, 3000) || visitCount(visitIpVidHits, ip + '|' + vid, 300) || visitGlobalOver()) return;
    await run(`INSERT INTO visits (day, ts, path, vid, user_id, device, ref, lang)
      VALUES (date('now', '+5 hours'), datetime('now'), ?, ?, ?, ?, ?, ?)`,
    p, vid, user ? user.id : null, visitDevice(req.headers['user-agent']), visitRef(b.ref, req),
    ['ru', 'en', 'uz'].includes(b.lang) ? b.lang : 'ru');
  } catch (e) { console.error(e); }
}
function visitPath(v) {
  let p = str(v).split(/[?#]/)[0];
  if (p.length > 100) return '';
  p = p.replace(/\.html$/, '').replace(/\/+$/, '');
  if (p === '' || p === '/index') p = '/';
  return VISIT_PATHS.has(p) ? p : '';
}
function visitDevice(ua) {
  ua = str(ua);
  if (/ipad|tablet/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) return 'tablet';
  if (/mobi|iphone|ipod|android/i.test(ua)) return 'mobile';
  return 'desktop';
}
// только хост реферера; свой домен и мусор → ''
function visitRef(v, req) {
  const s = str(v).trim();
  if (!s || s.length > 500) return '';
  let host;
  try { host = new URL(s).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
  if (!host || host.length > 100 || !/^[a-z0-9.\-]+$/.test(host)) return '';
  const own = [req.headers.host, req.headers['x-forwarded-host']].map(h => str(h).split(':')[0].toLowerCase().replace(/^www\./, ''));
  if (OWN_HOSTS.has(host) || own.includes(host) || host.endsWith('.noventis.pages.dev')) return '';
  return host;
}
const BOT_RE = /bot|crawl|spider|slurp|headless|preview|facebookexternalhit|lighthouse|monitor|curl\/|wget/i;
// хранится ровно 180 дней по Ташкенту: сегодня + 179 предыдущих
const cleanVisits = () => run(`DELETE FROM visits WHERE day < date('now', '+5 hours', '-179 days')`).catch(e => console.error(e));
// поле направления из результата: у адаптивного теста summary.top[0].id, у старых — summary.fields[0].id
const FIELD_SQL = `COALESCE(json_extract(summary, '$.top[0].id'), json_extract(summary, '$.fields[0].id'))`;
const likeEsc = s => s.replace(/[\\%_]/g, c => '\\' + c);
const csvCell = v => {
  let s = String(v ?? '');
  if ((/^[=+\-@\t\r]/.test(s) || /^[=+\-@]/.test(s.replace(/^[\s ]+/, ''))) && !/^\+998\d{9}$/.test(s)) s = "'" + s;   // защита от формул в Excel
  return /[",\r\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const LEAD_COLS = ['id', 'created_at', 'status', 'name', 'phone', 'city', 'course_id', 'course_title', 'center_id', 'center_name',
  'field', 'is_demo', 'test_summary', 'countries', 'unis', 'lang', 'user_id'];

let rateCache ={ t: 0, data: { rate: null, date: null } };
async function usdRate() {
  if (Date.now() - rateCache.t < 6 * 36e5) return rateCache.data;
  try {
    const r = await fetch('https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/', { signal: AbortSignal.timeout(5000) });
    const [usd] = await r.json();
    const rate = Number(usd.Rate);
    if (!(rate > 0)) throw new Error('bad rate');
    rateCache = { t: Date.now(), data: { rate, date: String(usd.Date) } };
  } catch (e) {
    // ЦБ недоступен — отдаём последний известный курс, повторим через 10 минут
    rateCache.t = Date.now() - 6 * 36e5 + 6e5;
    console.error('Курс ЦБ:', e.message);
  }
  return rateCache.data;
}

// ---------- платная «Дорожная карта» ----------
const posNum = (v, def) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : def; };
const PRICE_USD = posNum(process.env.ROADMAP_PRICE_USD, 5);
const PRICE_UZS = posNum(process.env.ROADMAP_PRICE_UZS, 60000);
const env = k => (process.env[k] || '').trim();
const LEMON_READY = !!(env('LEMON_API_KEY') && env('LEMON_STORE_ID') && env('LEMON_VARIANT_ID') && env('LEMON_WEBHOOK_SECRET'));
const CLICK_PAY_INFO = env('CLICK_PAY_INFO');
const SITE_URL = (env('SITE_URL') || 'https://noventis.pages.dev').replace(/\/+$/, '');
const roadmapMethods = () => [...(LEMON_READY ? ['lemon'] : []), ...(CLICK_PAY_INFO ? ['click'] : [])];
// без похожих символов: нет 0/O, 1/I/L
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ORDER_CODE_RE = /^NV-[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/;
const newOrderCode = () => 'NV-' + Array.from({ length: 6 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');
const orderOut = o => ({ id: Number(o.id), code: o.code, method: o.method, amount: Number(o.amount), currency: o.currency, status: o.status,
  created_at: o.created_at, paid_at: o.paid_at || null, used_at: o.used_at || null, roadmap_id: o.roadmap_id == null ? null : Number(o.roadmap_id) });

// Генератор плана пишет noventis-data (lib/roadmap.js). Подключаем лениво; ROADMAP_STUB=1 — заглушка для тестов.
function buildRoadmap(input) {
  if (process.env.ROADMAP_STUB === '1') {
    if (!isPlainObject(input)) throw new Error('bad_input:input');
    if (!Array.isArray(input.countries) || !input.countries.length) throw new Error('bad_input:countries');
    return { stub: true, tasks: [{ id: 't1', title: 'stub' }] };
  }
  let lib;
  try { lib = require('./lib/roadmap'); } catch (e) { if (e.code === 'MODULE_NOT_FOUND') throw new HttpError(503, 'roadmap_unavailable'); throw e; }
  return lib.buildRoadmap(input, new Date());
}
// краткое описание карты для списка: поля input, которые есть (страны, степень, направление)
function roadmapBrief(r) {
  const i = parseJson(r.input) || {};
  return { id: Number(r.id), created_at: r.created_at, countries: Array.isArray(i.countries) ? i.countries.slice(0, 10) : [],
    degree: i.degree ?? null, field: i.field ?? i.direction ?? null, order_status: r.order_status || null, refunded: r.order_status === 'refunded' };
}

function readRaw(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0, over = false; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (over) return;   // лишнее читаем и выбрасываем, чтобы успеть ответить 413
      if (size > maxBytes) { over = true; chunks.length = 0; reject(new HttpError(413, 'too_large')); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Событие Lemon Squeezy (подпись уже проверена). Всегда отвечаем 200 на понятные, но нерелевантные события, чтобы Lemon не повторял.
async function handleLemonEvent(ev, headerName) {
  const meta = isPlainObject(ev.meta) ? ev.meta : {};
  const data = isPlainObject(ev.data) ? ev.data : {};
  const attrs = isPlainObject(data.attributes) ? data.attributes : {};
  const name = str(meta.event_name) || headerName;
  const code = str(isPlainObject(meta.custom_data) ? meta.custom_data.order_code : '');
  if (!ORDER_CODE_RE.test(code)) return { ok: true, ignored: 'no_order' };
  const order = await one(`SELECT * FROM orders WHERE code = ? AND method = 'lemon'`, code);
  if (!order) return { ok: true, ignored: 'no_order' };
  // тестовые события Lemon не засчитываем, если явно не разрешено (LEMON_ALLOW_TEST=1)
  if (meta.test_mode === true && env('LEMON_ALLOW_TEST') !== '1') {
    console.error('Lemon: тестовое событие проигнорировано, заказ', code);
    return { ok: true, ignored: 'test_mode' };
  }
  if (attrs.refunded === true || name === 'order_refunded') {
    // план, если уже создан, остаётся; заказ помечается refunded (в списке карт это видно)
    await run(`UPDATE orders SET status = 'refunded' WHERE id = ? AND status <> 'refunded'`, order.id);
    return { ok: true, status: 'refunded' };
  }
  if (name === 'order_created' && attrs.status === 'paid') {
    // сверяем валюту и сумму, если Lemon их прислал (total — в центах)
    const cur = str(attrs.currency).toUpperCase();
    const total = attrs.total == null ? NaN : Number(attrs.total);
    if ((cur && cur !== order.currency) || (Number.isFinite(total) && total < Math.round(Number(order.amount) * 100))) {
      console.error('Lemon: сумма/валюта не совпала, заказ', code);
      return { ok: true, ignored: 'amount_mismatch' };
    }
    // сверяем товар: оплата должна быть за наш вариант
    const wantVariant = env('LEMON_VARIANT_ID');
    const item = isPlainObject(attrs.first_order_item) ? attrs.first_order_item : {};
    if (wantVariant && (item.variant_id == null || String(item.variant_id) !== wantVariant)) {
      console.error('Lemon: другой товар, заказ', code);
      return { ok: true, ignored: 'variant_mismatch' };
    }
    const ref = data.id == null ? null : String(data.id).slice(0, 60);
    const r = await run(`UPDATE orders SET status = 'paid', paid_at = datetime('now'), provider_ref = ? WHERE id = ? AND status IN ('pending', 'cancelled')`,
      ref, order.id);
    // заказ уже оплачен другой оплатой по той же ссылке — вторая оплата требует ручного возврата
    if (!r.rowsAffected && order.status === 'paid' && ref && order.provider_ref && order.provider_ref !== ref) {
      console.error(`Lemon: повторная оплата оплаченного заказа ${code}, provider_ref ${ref} (первая: ${order.provider_ref}) — нужен ручной возврат`);
    }
    return { ok: true, status: 'paid' };
  }
  return { ok: true, ignored: 'event' };
}

async function createLemonCheckout(code) {
  const r = await fetch('https://api.lemonsqueezy.com/v1/checkouts', {
    method: 'POST',
    headers: { Accept: 'application/vnd.api+json', 'Content-Type': 'application/vnd.api+json', Authorization: 'Bearer ' + env('LEMON_API_KEY') },
    body: JSON.stringify({ data: { type: 'checkouts', attributes: {
      product_options: { redirect_url: `${SITE_URL}/roadmap?order=${code}` },
      checkout_data: { custom: { order_code: code } } },
    relationships: {
      store: { data: { type: 'stores', id: env('LEMON_STORE_ID') } },
      variant: { data: { type: 'variants', id: env('LEMON_VARIANT_ID') } } } } }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('lemon_http_' + r.status);
  const out = await r.json();
  const u = out && out.data && out.data.attributes && out.data.attributes.url;
  if (typeof u !== 'string' || !/^https:\/\//.test(u)) throw new Error('lemon_no_url');
  return u;
}

// прогресс: объект {"<stage.key>:<номер задачи в stage.tasks>": true}, например "documents:2"; до 1000 отметок
function cleanProgress(p) {
  if (!isPlainObject(p)) return null;
  const keys = Object.keys(p);
  if (keys.length > 1000) return null;
  const out = {};
  for (const k of keys) {
    if (!/^[a-z_]{1,30}:\d{1,3}$/.test(k) || typeof p[k] !== 'boolean') return null;
    if (p[k]) out[k] = true;
  }
  return out;
}

async function api(req, res, url) {
  // Если сервер стоит за Cloudflare, напрямую на Render к API не пускаем.
  if (PROXY_KEY && !viaCloudflare(req)) return json(res, 403, { error: 'forbidden' });

  const route = `${req.method} ${url.pathname}`;
  const ip = clientIp(req);

  // Счётчик посещений: всегда 204, при неверном вводе или лимите — молча без записи. Свои лимиты, общий не расходует. Тело до 2 КБ.
  if (route === 'POST /api/visit') {
    try {
      if (BOT_RE.test(str(req.headers['user-agent']))) return noContent(res);
      const b = await readBody(req, 2048);
      await recordVisit(req, ip, b, await currentUser(req));
    } catch (e) { if (!(e instanceof HttpError)) console.error(e); }
    return noContent(res);
  }

  // Вебхук Lemon Squeezy: без входа, защита — подпись HMAC-SHA256 сырого тела (заголовок X-Signature). Тело до 100 КБ.
  if (route === 'POST /api/lemon/webhook') {
    if (overLimit(apiHits, ip + '|hook', 120)) return json(res, 429, { error: 'too_many' });
    const secret = env('LEMON_WEBHOOK_SECRET');
    if (!secret) return json(res, 503, { error: 'webhook_disabled' });
    const raw = await readRaw(req, 100_000);
    const sig = str(req.headers['x-signature']).trim().toLowerCase();
    const calc = crypto.createHmac('sha256', secret).update(raw).digest('hex');
    if (!/^[0-9a-f]{64}$/.test(sig) || !safeEqual(sig, calc)) return json(res, 401, { error: 'bad_signature' });
    let ev;
    try { ev = JSON.parse(raw.toString('utf8')); } catch { return json(res, 400, { error: 'bad_json' }); }
    if (!isPlainObject(ev)) return json(res, 400, { error: 'bad_json' });
    return json(res, 200, await handleLemonEvent(ev, str(req.headers['x-event-name'])));
  }

  if (overLimit(apiHits, ip, 300)) return json(res, 429, { error: 'too_many' });

  if (route === 'GET /api/health') return json(res, 200, { ok: true });

  // курс доллара ЦБ Узбекистана для калькулятора стоимости, кэш 6 часов
  if (route === 'GET /api/rate') return json(res, 200, await usdRate());

  if (route === 'POST /api/register') {
    const body = await readBody(req);
    if (overLimit(authHits, authKey(ip, body.email), 10)) return json(res, 429, { error: 'too_many' });
    const name = str(body.name).trim(), email = str(body.email).trim().toLowerCase(), password = str(body.password);
    if (name.length < 2) return json(res, 400, { error: 'name_short' });
    if (email.length > 254 || !EMAIL_RE.test(email)) return json(res, 400, { error: 'email_invalid' });
    if (password.length < 8) return json(res, 400, { error: 'password_short' });
    if (password.length > 200) return json(res, 400, { error: 'bad_json' });
    // админский адрес нельзя занять новой регистрацией: роль получает только уже существующий аккаунт
    if (ADMIN_EMAILS.has(email) || await one('SELECT 1 FROM users WHERE email = ?', email)) return json(res, 409, { error: 'email_taken' });
    const salt = crypto.randomBytes(16).toString('hex');
    const r = await run('INSERT INTO users (name, email, pass_hash, salt) VALUES (?, ?, ?, ?)',
      name.slice(0, 60), email, await hashPassword(password, salt), salt);
    await createSession(res, Number(r.lastInsertRowid));
    return json(res, 201, { ok: true });
  }

  if (route === 'POST /api/login') {
    const body = await readBody(req);
    if (overLimit(authHits, authKey(ip, body.email), 10)) return json(res, 429, { error: 'too_many' });
    const email = str(body.email).trim(), password = str(body.password);
    if (!email || !password || password.length > 200) return json(res, 401, { error: 'bad_credentials' });
    const u = await one('SELECT id, pass_hash, salt FROM users WHERE email = ?', email);
    const ok = u && safeEqual(await hashPassword(password, u.salt), u.pass_hash);
    if (!ok) return json(res, 401, { error: 'bad_credentials' });
    authHits.delete(authKey(ip, email));
    await createSession(res, Number(u.id));
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/logout') {
    const token = parseCookies(req).kj_session;
    if (token) await run('DELETE FROM sessions WHERE token = ?', token);
    res.setHeader('Set-Cookie', cookie('', 0));
    return json(res, 200, { ok: true });
  }

  // ---------- админ: заявки (по ADMIN_TOKEN, не по входу пользователя) ----------
  if (url.pathname.startsWith('/api/admin/')) {
    // админ: верный ADMIN_TOKEN или сессия пользователя, чей email в ADMIN_EMAILS
    if (!isAdmin(req) && !isAdminUser(await currentUser(req))) {
      overLimit(authHits, ip + '|admin', 10);   // считаем попытки; после 10 неудач — 429
      return json(res, authHits.get(ip + '|admin').n > 10 ? 429 : 403, { error: authHits.get(ip + '|admin').n > 10 ? 'too_many' : 'forbidden' });
    }

    if (route === 'GET /api/admin/stats') {
      const days = Math.min(365, Math.max(1, parseInt(url.searchParams.get('days'), 10) || 30));
      const today = tashkentDay();   // «сегодня» и периоды — по Ташкенту (UTC+5)
      const from = tashkentDay(-(days - 1));
      const [t, rev, dayRows, pages, devices, refs, fields] = await Promise.all([
        // views_* и visitors_today берём из строк по дням (ниже), здесь только то, чего там нет
        one(`SELECT
          (SELECT COUNT(*) FROM users) AS users,
          (SELECT COUNT(*) FROM users WHERE created_at >= datetime('now', '-7 days')) AS users_new_7d,
          (SELECT COUNT(*) FROM results) AS results,
          (SELECT COUNT(*) FROM leads) AS leads,
          (SELECT COUNT(*) FROM leads WHERE status = 'new') AS leads_new,
          (SELECT COUNT(DISTINCT vid) FROM visits WHERE day >= ?1) AS visitors_period`, from),
        // оплаченные заказы за период (по Ташкенту); возвраты и неоплаченные не считаются
        one(`SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN currency = 'USD' THEN amount END), 0) AS usd,
          COALESCE(SUM(CASE WHEN currency = 'UZS' THEN amount END), 0) AS uzs
          FROM orders WHERE status = 'paid' AND paid_at >= datetime(?, '-5 hours')`, from),
        all('SELECT day, COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors FROM visits WHERE day >= ? GROUP BY day', from),
        all('SELECT path, COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors FROM visits WHERE day >= ? GROUP BY path ORDER BY views DESC LIMIT 15', from),
        all('SELECT device, COUNT(*) AS views FROM visits WHERE day >= ? GROUP BY device ORDER BY views DESC', from),
        all(`SELECT ref, COUNT(*) AS views FROM visits WHERE day >= ? AND ref <> '' GROUP BY ref ORDER BY views DESC LIMIT 10`, from),
        all(`SELECT ${FIELD_SQL} AS field, COUNT(*) AS count FROM results WHERE created_at >= datetime(?, '-5 hours') AND ${FIELD_SQL} IS NOT NULL
          GROUP BY field ORDER BY count DESC LIMIT 20`, from),
      ]);
      const byDay = new Map(dayRows.map(r => [r.day, r]));
      const list = [];
      for (let i = 0; i < days; i++) {
        const d = new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10);
        const r = byDay.get(d);
        list.push({ day: d, views: r ? Number(r.views) : 0, visitors: r ? Number(r.visitors) : 0 });
      }
      const totals = {};
      for (const k of ['users', 'users_new_7d', 'results', 'leads', 'leads_new', 'visitors_period']) totals[k] = Number(t ? t[k] : 0);
      totals.orders_paid = Number(rev.n); totals.revenue_usd = Number(rev.usd); totals.revenue_uzs = Number(rev.uzs);
      const td = list[list.length - 1];
      totals.views_today = td.views; totals.visitors_today = td.visitors;
      totals.views_period = list.reduce((s, d) => s + d.views, 0);
      return json(res, 200, {
        tz: 'UTC+5', totals, days: list,
        pages: pages.map(r => ({ path: r.path, views: Number(r.views), visitors: Number(r.visitors) })),
        devices: devices.map(r => ({ device: r.device, views: Number(r.views) })),
        refs: refs.map(r => ({ ref: r.ref, views: Number(r.views) })),
        fields: fields.map(r => ({ field: r.field, count: Number(r.count) })),
      });
    }

    if (route === 'GET /api/admin/users') {
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 50));
      const offset = Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0);
      const q = str(url.searchParams.get('q')).trim().slice(0, 100);
      // SQLite LIKE не различает регистр только у ASCII; для кириллицы пробуем варианты регистра через OR
      const variants = new Set(q ? [q] : []);
      if (/[^\x00-\x7f]/.test(q)) {
        const low = q.toLowerCase();
        variants.add(low); variants.add(q.toUpperCase());
        variants.add(low.charAt(0).toUpperCase() + low.slice(1));
        variants.add(low.replace(/(^|[\s\-.'])(\S)/gu, (_, a, b) => a + b.toUpperCase()));
      }
      const qa = [...variants].map(v => '%' + likeEsc(v) + '%');
      const where = qa.length ? 'WHERE ' + qa.map((_, i) => `u.name LIKE ?${i + 1} ESCAPE '\\' OR u.email LIKE ?${i + 1} ESCAPE '\\'`).join(' OR ') : '';
      const total = await one(`SELECT COUNT(*) AS c FROM users u ${where}`, ...qa);
      const rows = await all(`SELECT u.id, u.name, u.email, u.created_at,
          (SELECT MAX(ts) FROM visits WHERE user_id = u.id) AS last_seen,
          (SELECT COUNT(*) FROM results WHERE user_id = u.id) AS results,
          (SELECT ${FIELD_SQL} FROM results WHERE user_id = u.id ORDER BY id DESC LIMIT 1) AS last_field,
          (SELECT COUNT(*) FROM favorites WHERE user_id = u.id) AS favorites,
          (SELECT COUNT(*) FROM calcs WHERE user_id = u.id) AS calcs,
          (SELECT COUNT(*) FROM leads WHERE user_id = u.id) AS leads
        FROM users u ${where} ORDER BY u.id DESC LIMIT ?${qa.length + 1} OFFSET ?${qa.length + 2}`, ...qa, limit, offset);
      return json(res, 200, { total: Number(total.c), limit, offset, users: rows.map(r => ({
        id: Number(r.id), name: r.name, email: r.email, created_at: r.created_at, last_seen: r.last_seen || null,
        results: Number(r.results), last_field: r.last_field || null,
        favorites: Number(r.favorites), calcs: Number(r.calcs), leads: Number(r.leads) })) });
    }

    const um = url.pathname.match(/^\/api\/admin\/users\/(\d{1,12})$/);
    if (um && req.method === 'GET') {
      const id = Number(um[1]);
      const u = await one('SELECT id, name, email, created_at FROM users WHERE id = ?', id);
      if (!u) return json(res, 404, { error: 'not_found' });
      const [results, favorites, calcs, leads, visits, orders, roadmaps] = await Promise.all([
        all(`SELECT id, category, ${FIELD_SQL} AS field, summary, created_at FROM results WHERE user_id = ? ORDER BY id DESC LIMIT 200`, id),
        all('SELECT name, place, web, created_at FROM favorites WHERE user_id = ? ORDER BY id DESC LIMIT 300', id),
        all('SELECT id, kind, created_at FROM calcs WHERE user_id = ? ORDER BY id DESC LIMIT 100', id),
        all(`SELECT id, created_at, status, name, phone, city, course_id, course_title, center_id, center_name, field, is_demo, test_summary, lang
          FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 100`, id),
        all('SELECT ts, path, device FROM visits WHERE user_id = ? ORDER BY ts DESC, id DESC LIMIT 100', id),
        all('SELECT id, code, method, amount, currency, status, created_at, paid_at, used_at, roadmap_id FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50', id),
        all(`SELECT r.id, r.input, r.created_at, o.status AS order_status FROM roadmaps r JOIN orders o ON o.id = r.order_id
          WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 50`, id),
      ]);
      return json(res, 200, {
        user: { id: Number(u.id), name: u.name, email: u.email, created_at: u.created_at },
        results: results.map(r => ({ id: Number(r.id), category: r.category, field: r.field || null, summary: parseJson(r.summary), created_at: r.created_at })),
        favorites,
        calcs: calcs.map(r => ({ id: Number(r.id), kind: r.kind, created_at: r.created_at })),
        leads: leads.map(r => ({ ...r, test_summary: parseJson(r.test_summary) })),
        visits,
        orders: orders.map(orderOut),
        roadmaps: roadmaps.map(roadmapBrief),
      });
    }

    // заказы «Дорожной карты» (оплаты): список с email и ручное подтверждение оплаты Click
    if (route === 'GET /api/admin/orders') {
      const st = url.searchParams.get('status') || '';
      if (st && !ORDER_STATUSES.includes(st)) return json(res, 400, { error: 'bad_status' });
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 50));
      const offset = Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0);
      const w = st ? 'WHERE o.status = ?' : '', a = st ? [st] : [];
      const total = await one(`SELECT COUNT(*) AS c FROM orders o ${w}`, ...a);
      const rows = await all(`SELECT o.*, u.email, u.name AS user_name FROM orders o JOIN users u ON u.id = o.user_id ${w}
        ORDER BY o.id DESC LIMIT ? OFFSET ?`, ...a, limit, offset);
      return json(res, 200, { total: Number(total.c), limit, offset,
        orders: rows.map(o => ({ ...orderOut(o), user_id: Number(o.user_id), email: o.email, user_name: o.user_name, provider_ref: o.provider_ref || null })) });
    }
    const om = url.pathname.match(/^\/api\/admin\/orders\/(\d{1,12})$/);
    if (om && req.method === 'PATCH') {
      const body = await readBody(req);
      if (!['paid', 'cancelled', 'refunded'].includes(body.status)) return json(res, 400, { error: 'bad_status' });
      const oid = Number(om[1]);
      // paid — из pending/cancelled (provider_ref = 'manual', если не задан); cancelled — только неоплаченный;
      // refunded — только из paid (возврат по Click); готовая карта остаётся у пользователя с пометкой refunded
      const r = body.status === 'paid'
        ? await run(`UPDATE orders SET status = 'paid', paid_at = datetime('now'), provider_ref = COALESCE(provider_ref, 'manual')
            WHERE id = ? AND status IN ('pending', 'cancelled')`, oid)
        : body.status === 'refunded'
          ? await run(`UPDATE orders SET status = 'refunded' WHERE id = ? AND status = 'paid'`, oid)
          : await run(`UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'`, oid);
      if (!r.rowsAffected) {
        const o = await one('SELECT status FROM orders WHERE id = ?', oid);
        if (!o) return json(res, 404, { error: 'not_found' });
        if (o.status === body.status) return json(res, 200, { ok: true });   // уже в нужном статусе — идемпотентно
        return json(res, 409, { error: 'bad_state', status: o.status });
      }
      return json(res, 200, { ok: true });
    }

    const status = url.searchParams.get('status') || '';
    if (status && !LEAD_STATUSES.includes(status)) return json(res, 400, { error: 'bad_status' });
    const where = status ? 'WHERE status = ?' : '';
    const args = status ? [status] : [];

    if (route === 'GET /api/admin/leads') {
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 50));
      const offset = Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0);
      const total = await one(`SELECT COUNT(*) AS c FROM leads ${where}`, ...args);
      const rows = await all(`SELECT * FROM leads ${where} ORDER BY id DESC LIMIT ? OFFSET ?`, ...args, limit, offset);
      return json(res, 200, { total: Number(total.c), limit, offset, leads: rows.map(leadOut) });
    }
    if (route === 'GET /api/admin/leads.csv') {
      const rows = await all(`SELECT ${LEAD_COLS.join(', ')} FROM leads ${where} ORDER BY id DESC LIMIT 5000`, ...args);
      const csv = '﻿' + [LEAD_COLS.join(','), ...rows.map(r => LEAD_COLS.map(c => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Disposition': 'attachment; filename="noventis-leads.csv"',
      });
      return res.end(csv);
    }
    const lm = url.pathname.match(/^\/api\/admin\/leads\/(\d{1,12})$/);
    if (lm && req.method === 'PATCH') {
      const body = await readBody(req);
      if (!LEAD_STATUSES.includes(body.status)) return json(res, 400, { error: 'bad_status' });
      const r = await run('UPDATE leads SET status = ? WHERE id = ?', body.status, Number(lm[1]));
      if (!r.rowsAffected) return json(res, 404, { error: 'not_found' });
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'not_found' });
  }

  const user = await currentUser(req);

  // Заявка на курс: можно без входа; если вошёл — привязываем user_id
  if (route === 'POST /api/leads') {
    const b = await readBody(req);
    const lang = ['ru', 'en', 'uz'].includes(b.lang) ? b.lang : 'ru';
    const name = cleanText(b.name), city = cleanText(b.city), phone = normPhone(b.phone);
    if (name.length < 2 || name.length > 60) return json(res, 400, { error: 'name_invalid' });
    if (!phone) return json(res, 400, { error: 'phone_invalid' });
    if (city.length < 2 || city.length > 60) return json(res, 400, { error: 'city_invalid' });
    const idOf = v => (typeof v === 'string' || typeof v === 'number') ? String(v).trim() : '';
    const courseId = idOf(b.course_id), centerId = idOf(b.center_id);
    if (!courseId || courseId.length > 80) return json(res, 400, { error: 'course_required' });
    if (!centerId || centerId.length > 80) return json(res, 400, { error: 'center_required' });
    const summary = jsonField(b.test_summary), countries = jsonField(b.countries), unis = jsonField(b.unis);
    if (summary === null || countries === null || unis === null) return json(res, 400, { error: 'field_too_large' });
    const msg = LEAD_MSG[lang];
    // курс и центр сверяем с каталогом на сервере; названия берём оттуда, присланные клиентом игнорируем
    const cat = catalog();
    const course = cat.courses.get(courseId), center = cat.centers.get(centerId);
    if (!course || !center || course.centerId !== center.id) return json(res, 400, { error: 'course_invalid' });
    const fieldId = idOf(b.field);
    const field = cat.fields.has(fieldId) ? fieldId : null;
    // на пару IP + телефон — 5 в час; на IP целиком — мягкий потолок 60 в час (за одним IP сидят сотни людей)
    const n = await one(`SELECT COUNT(*) AS c, SUM(phone = ?) AS p FROM leads WHERE ip = ? AND created_at > datetime('now', '-1 hour')`, phone, ip);
    if (Number(n.p || 0) >= 5 || Number(n.c) >= 60) return json(res, 429, { error: 'too_many_leads', message: msg.too_many_leads });
    // одна и та же пара телефон+курс — раз в сутки (проверка и вставка одним запросом)
    const r = await run(`INSERT INTO leads (user_id, name, phone, city, course_id, center_id, course_title, center_name, field,
        test_summary, countries, unis, lang, ip, is_demo)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM leads WHERE phone = ? AND course_id = ? AND created_at > datetime('now', '-1 day'))`,
      user ? user.id : null, name, phone, city, course.id, center.id,
      course.title, center.name, field ?? '',
      summary, countries, unis, lang, ip, course.demo ? 1 : 0, phone, course.id);
    if (!r.rowsAffected) return json(res, 429, { error: 'duplicate_lead', message: msg.duplicate_lead });
    return json(res, 201, { ok: true, id: Number(r.lastInsertRowid) });
  }

  if (route === 'GET /api/me') {
    // vp/vid/vr/vl: визит той же записью, что и POST /api/visit (экономим вызов Cloudflare Functions)
    const sp = url.searchParams;
    // без await: ответ /api/me (меню, кабинет, вход) не ждёт записи визита в Turso
    if (sp.has('vp')) recordVisit(req, ip, { path: sp.get('vp'), vid: sp.get('vid'), ref: sp.get('vr'), lang: sp.get('vl') }, user).catch(() => {});
    return json(res, 200, { user, is_admin: isAdminUser(user) });
  }

  if (!user) return json(res, 401, { error: 'unauthorized' });

  // Все запросы ниже ищут только по user_id вошедшего — чужие результаты не видны и не удаляются.
  if (route === 'GET /api/results') {
    const rows = await all(
      'SELECT id, category, summary, created_at FROM results WHERE user_id = ? ORDER BY id DESC', user.id);
    return json(res, 200, { results: rows.map(r => ({ ...r, summary: JSON.parse(r.summary) })) });
  }

  if (route === 'POST /api/results') {
    const { category, answers = {}, summary = {} } = await readBody(req);
    if (!['university', 'work', 'prep'].includes(category)) return json(res, 400, { error: 'bad_category' });
    if (!isPlainObject(answers) || !isPlainObject(summary)) return json(res, 400, { error: 'bad_json' });
    const n = await one('SELECT COUNT(*) AS c FROM results WHERE user_id = ?', user.id);
    if (Number(n.c) >= 200) return json(res, 400, { error: 'too_many' });
    const r = await run('INSERT INTO results (user_id, category, answers, summary) VALUES (?, ?, ?, ?)',
      user.id, category, JSON.stringify(answers), JSON.stringify(summary));
    return json(res, 201, { id: Number(r.lastInsertRowid) });
  }

  if (route === 'GET /api/leads/mine') {
    const rows = await all(`SELECT id, name, phone, city, course_id, center_id, course_title, center_name, field, lang, status, created_at
      FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 100`, user.id);
    return json(res, 200, { leads: rows });
  }

  if (route === 'GET /api/favorites') {
    const rows = await all('SELECT name, place, web, created_at FROM favorites WHERE user_id = ? ORDER BY id DESC', user.id);
    return json(res, 200, { favorites: rows });
  }

  if (route === 'POST /api/favorites' || route === 'DELETE /api/favorites') {
    const body = await readBody(req);
    const name = str(body.name).trim().slice(0, 200), place = str(body.place).trim().slice(0, 20);
    if (!name || !place) return json(res, 400, { error: 'bad_json' });
    if (req.method === 'DELETE') {
      await run('DELETE FROM favorites WHERE user_id = ? AND name = ? AND place = ?', user.id, name, place);
      return json(res, 200, { ok: true });
    }
    // ссылку храним, только если это http(s)
    const web = /^https?:\/\/[^\s"'<>]{1,300}$/i.test(str(body.web)) ? str(body.web) : '';
    const n = await one('SELECT COUNT(*) AS c FROM favorites WHERE user_id = ?', user.id);
    if (Number(n.c) >= 300) return json(res, 400, { error: 'fav_limit' });
    await run('INSERT OR IGNORE INTO favorites (user_id, name, place, web) VALUES (?, ?, ?, ?)', user.id, name, place, web);
    return json(res, 201, { ok: true });
  }

  if (route === 'GET /api/calcs') {
    const rows = await all('SELECT id, kind, data, created_at FROM calcs WHERE user_id = ? ORDER BY id DESC', user.id);
    return json(res, 200, { calcs: rows.map(r => ({ ...r, data: JSON.parse(r.data) })) });
  }

  if (route === 'POST /api/calcs') {
    const { kind, data } = await readBody(req);
    if (!['chances', 'cost'].includes(kind) || !isPlainObject(data)) return json(res, 400, { error: 'bad_json' });
    const text = JSON.stringify(data);
    if (text.length > 20_000) return json(res, 413, { error: 'too_large' });
    const n = await one('SELECT COUNT(*) AS c FROM calcs WHERE user_id = ?', user.id);
    if (Number(n.c) >= 100) return json(res, 400, { error: 'too_many' });
    const r = await run('INSERT INTO calcs (user_id, kind, data) VALUES (?, ?, ?)', user.id, kind, text);
    return json(res, 201, { id: Number(r.lastInsertRowid) });
  }

  const cc = url.pathname.match(/^\/api\/calcs\/(\d{1,12})$/);
  if (cc && req.method === 'DELETE') {
    await run('DELETE FROM calcs WHERE id = ? AND user_id = ?', Number(cc[1]), user.id);
    return json(res, 200, { ok: true });
  }

  // ---------- платная «Дорожная карта»: заказы, оплата, сохранённые карты ----------
  if (route === 'GET /api/roadmap/price') {
    return json(res, 200, { usd: PRICE_USD, uzs: PRICE_UZS, methods: roadmapMethods() });
  }

  if (route === 'POST /api/roadmap/orders') {
    const body = await readBody(req);
    const method = str(body.method);
    if (!roadmapMethods().includes(method)) return json(res, 400, { error: 'method_unavailable' });
    const amount = method === 'lemon' ? PRICE_USD : PRICE_UZS, currency = method === 'lemon' ? 'USD' : 'UZS';
    // не больше 3 неоплаченных заказов за сутки (проверка и вставка одним запросом — параллельные запросы лимит не обходят)
    let order = null;
    for (let i = 0; i < 6 && !order; i++) {
      const code = newOrderCode();
      try {
        const r = await run(`INSERT INTO orders (code, user_id, method, amount, currency)
          SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM orders WHERE user_id = ? AND status = 'pending'
            AND created_at > datetime('now', '-1 day')) < 3`, code, user.id, method, amount, currency, user.id);
        if (!r.rowsAffected) return json(res, 429, { error: 'too_many_orders' });
        order = await one('SELECT * FROM orders WHERE id = ?', Number(r.lastInsertRowid));
      } catch (e) { if (!/UNIQUE|constraint/i.test(String(e.message))) throw e; }   // код уже занят — пробуем другой
    }
    if (!order) throw new Error('order_code_failed');
    if (method === 'click') {
      return json(res, 201, { order: orderOut(order), pay: { amount_uzs: PRICE_UZS, info: CLICK_PAY_INFO, comment: order.code } });
    }
    try {
      const checkoutUrl = await createLemonCheckout(order.code);
      await run('UPDATE orders SET checkout_url = ? WHERE id = ?', checkoutUrl, order.id);
      return json(res, 201, { order: orderOut(order), checkout_url: checkoutUrl });
    } catch (e) {
      console.error('Lemon checkout:', e.message);
      await run(`UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'`, order.id);
      return json(res, 502, { error: 'payment_unavailable' });
    }
  }

  if (route === 'GET /api/roadmap/orders') {
    const rows = await all('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 100', user.id);
    // для неоплаченных — данные для возврата к оплате
    return json(res, 200, { orders: rows.map(o => {
      const out = orderOut(o);
      if (o.status === 'pending' && o.method === 'click') out.pay = { amount_uzs: PRICE_UZS, info: CLICK_PAY_INFO, comment: o.code };
      if (o.status === 'pending' && o.method === 'lemon' && o.checkout_url) out.checkout_url = o.checkout_url;
      return out;
    }) });
  }

  // отмена своего неоплаченного заказа (отменённые в лимит 3 в сутки не входят: он считает только pending)
  const oc = url.pathname.match(/^\/api\/roadmap\/orders\/(NV-[A-Z0-9]{6})\/cancel$/);
  if (oc && req.method === 'POST') {
    const code = oc[1];
    if (!ORDER_CODE_RE.test(code)) return json(res, 400, { error: 'bad_order_code' });
    const r = await run(`UPDATE orders SET status = 'cancelled' WHERE code = ? AND user_id = ? AND status = 'pending'`, code, user.id);
    if (!r.rowsAffected) {
      const o = await one('SELECT status FROM orders WHERE code = ? AND user_id = ?', code, user.id);
      if (!o) return json(res, 404, { error: 'not_found' });
      if (o.status === 'cancelled') return json(res, 200, { ok: true });
      return json(res, 409, { error: 'bad_state', status: o.status });
    }
    return json(res, 200, { ok: true });
  }

  // создать карту по оплаченному и ещё не использованному заказу
  if (route === 'POST /api/roadmap') {
    const body = await readBody(req);
    const code = str(body.order_code).trim().toUpperCase();
    if (!ORDER_CODE_RE.test(code)) return json(res, 400, { error: 'bad_order_code' });
    if (!isPlainObject(body.input) || JSON.stringify(body.input).length > 4096) return json(res, 400, { error: 'bad_input:input' });
    const order = await one('SELECT * FROM orders WHERE code = ? AND user_id = ?', code, user.id);
    if (!order) return json(res, 404, { error: 'not_found' });
    if (order.used_at || order.roadmap_id) return json(res, 409, { error: 'order_used' });
    if (order.status !== 'paid') return json(res, 402, { error: 'payment_required' });
    let plan;
    try { plan = buildRoadmap(body.input); }
    catch (e) {
      if (e instanceof HttpError) throw e;
      const bi = [e.code, e.message].find(x => /^bad_input:[\w.\-]{1,60}$/.test(String(x)));
      if (bi) return json(res, 400, { error: bi });
      throw e;
    }
    const planText = JSON.stringify(plan);
    if (planText.length > 300_000) throw new Error('plan_too_large');
    // атомарно (одна транзакция): вставка проходит, только если заказ мой, оплачен и не использован; UNIQUE(order_id) закрывает гонку.
    // Сохраняем очищенный ввод из плана (если генератор его вернул), а не сырой body.input.
    const cleanInput = isPlainObject(plan.input) ? plan.input : body.input;
    let r;
    try {
      const rs = await db.batch([
        { sql: `INSERT INTO roadmaps (user_id, order_id, input, plan)
          SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM orders WHERE id = ? AND user_id = ? AND status = 'paid' AND used_at IS NULL)`,
        args: [user.id, order.id, JSON.stringify(cleanInput), planText, order.id, user.id] },
        { sql: `UPDATE orders SET used_at = datetime('now'), roadmap_id = (SELECT id FROM roadmaps WHERE order_id = ?)
          WHERE id = ? AND used_at IS NULL AND EXISTS (SELECT 1 FROM roadmaps WHERE order_id = ?)`, args: [order.id, order.id, order.id] },
      ], 'write');
      r = rs[0];
    } catch (e) {
      if (/UNIQUE|constraint/i.test(String(e.message))) return json(res, 409, { error: 'order_used' });
      throw e;
    }
    if (!r.rowsAffected) {
      const cur = await one('SELECT status, used_at FROM orders WHERE id = ?', order.id);
      return cur && cur.used_at ? json(res, 409, { error: 'order_used' }) : json(res, 402, { error: 'payment_required' });
    }
    const rid = Number(r.lastInsertRowid);
    return json(res, 201, { id: rid, plan, input: cleanInput });
  }

  if (route === 'GET /api/roadmaps') {
    const rows = await all(`SELECT r.id, r.input, r.created_at, o.status AS order_status FROM roadmaps r
      JOIN orders o ON o.id = r.order_id WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 100`, user.id);
    return json(res, 200, { roadmaps: rows.map(roadmapBrief) });
  }
  const rm = url.pathname.match(/^\/api\/roadmaps\/(\d{1,12})$/);
  if (rm && req.method === 'GET') {
    const r = await one(`SELECT r.*, o.status AS order_status FROM roadmaps r JOIN orders o ON o.id = r.order_id
      WHERE r.id = ? AND r.user_id = ?`, Number(rm[1]), user.id);
    if (!r) return json(res, 404, { error: 'not_found' });
    return json(res, 200, { id: Number(r.id), created_at: r.created_at, refunded: r.order_status === 'refunded',
      input: parseJson(r.input), plan: parseJson(r.plan), progress: parseJson(r.progress) || {} });
  }
  if (rm && req.method === 'PATCH') {
    const body = await readBody(req, 50_000);
    const progress = cleanProgress(body.progress);
    if (!progress) return json(res, 400, { error: 'bad_progress' });
    const r = await run('UPDATE roadmaps SET progress = ? WHERE id = ? AND user_id = ?', JSON.stringify(progress), Number(rm[1]), user.id);
    if (!r.rowsAffected) return json(res, 404, { error: 'not_found' });
    return json(res, 200, { ok: true, progress });
  }

  // ---------- план по неделям ----------
  if (route === 'GET /api/plan') {
    const row = await one('SELECT data, updated_at FROM plans WHERE user_id = ?', user.id);
    return json(res, 200, { plan: row ? JSON.parse(row.data) : null, updated_at: row ? row.updated_at : null });
  }
  if (route === 'PUT /api/plan') {
    const { plan } = await readBody(req);
    if (!isPlainObject(plan) || !Array.isArray(plan.weeks) || plan.weeks.length > 160) return json(res, 400, { error: 'bad_json' });
    const text = JSON.stringify(plan);
    if (text.length > 150_000) return json(res, 413, { error: 'too_large' });
    await run(`INSERT INTO plans (user_id, data) VALUES (?, ?)
      ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = datetime('now')`, user.id, text);
    return json(res, 200, { ok: true });
  }
  if (route === 'DELETE /api/plan') {
    await run('DELETE FROM plans WHERE user_id = ?', user.id);
    return json(res, 200, { ok: true });
  }

  // ---------- календарь ----------
  if (route === 'GET /api/events') {
    const rows = await all('SELECT id, title, date, note, kind, url FROM events WHERE user_id = ? ORDER BY date, id', user.id);
    return json(res, 200, { events: rows });
  }
  if (route === 'POST /api/events') {
    const { items } = await readBody(req);
    if (!Array.isArray(items) || !items.length || items.length > 60) return json(res, 400, { error: 'bad_json' });
    const clean = [];
    for (const it of items) {
      if (!isPlainObject(it)) return json(res, 400, { error: 'bad_json' });
      const title = str(it.title).trim().slice(0, 200), date = str(it.date);
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) return json(res, 400, { error: 'bad_json' });
      clean.push([title, date, str(it.note).slice(0, 500), ['deadline', 'exam', 'grant', 'task'].includes(it.kind) ? it.kind : 'task',
        /^https?:\/\/[^\s"'<>]{1,300}$/i.test(str(it.url)) ? str(it.url) : '']);
    }
    const n = await one('SELECT COUNT(*) AS c FROM events WHERE user_id = ?', user.id);
    if (Number(n.c) + clean.length > 300) return json(res, 400, { error: 'too_many' });
    for (const c of clean) await run('INSERT OR IGNORE INTO events (user_id, title, date, note, kind, url) VALUES (?, ?, ?, ?, ?, ?)', user.id, ...c);
    return json(res, 201, { ok: true });
  }
  const em = url.pathname.match(/^\/api\/events\/(\d{1,12})$/);
  if (em && req.method === 'DELETE') {
    await run('DELETE FROM events WHERE id = ? AND user_id = ?', Number(em[1]), user.id);
    return json(res, 200, { ok: true });
  }

  const m = url.pathname.match(/^\/api\/results\/(\d{1,12})$/);
  if (m && req.method === 'GET') {
    const r = await one('SELECT * FROM results WHERE id = ? AND user_id = ?', Number(m[1]), user.id);
    if (!r) return json(res, 404, { error: 'not_found' });
    return json(res, 200, { ...r, answers: JSON.parse(r.answers), summary: JSON.parse(r.summary) });
  }
  if (m && req.method === 'DELETE') {
    await run('DELETE FROM results WHERE id = ? AND user_id = ?', Number(m[1]), user.id);
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: 'not_found' });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.webp': 'image/webp', '.woff2': 'font/woff2',
};

// Страницы отдаёт Cloudflare Pages; здесь — для запуска на своём компьютере.
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  if (!path.extname(p)) p += '.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(path.join(PUBLIC, 'index.html')).pipe(res);
    }
    const ext = path.extname(file);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.jpg' || ext === '.webp' ? 'public, max-age=604800' : 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  });
}

ready.then(() => {
  http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      serveStatic(req, res, url);
    } catch (e) {
      if (e instanceof HttpError) return json(res, e.status, { error: e.message });
      console.error(e);
      json(res, 500, { error: 'server_error' });
    }
  }).listen(PORT, () => console.log(`\n  Noventis запущен →  http://localhost:${PORT}\n`));
}).catch(e => { console.error('Не удалось подключиться к базе:', e.message); process.exit(1); });

// раз в час: чистим просроченные сессии и старые записи лимитов
setInterval(() => {
  run('DELETE FROM sessions WHERE expires_at < ?', Date.now()).catch(e => console.error(e));
  const now = Date.now();
  for (const map of [authHits, apiHits]) for (const [key, rec] of map) if (now - rec.t > WINDOW) map.delete(key);
  for (const map of [visitIpHits, visitIpVidHits]) for (const [key, rec] of map) if (now - rec.t > VISIT_WINDOW) map.delete(key);
}, 36e5).unref();

// посещения старше 180 дней удаляем: при старте и раз в сутки
ready.then(cleanVisits).catch(() => {});
setInterval(cleanVisits, 864e5).unref();
