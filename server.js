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
  // конвейер поступления (/path): доски пользователя { cur, boards: { 'CC|вуз': { field, at, cols: { задача: колонка } } } }, до 10 досок
  `CREATE TABLE IF NOT EXISTS path_boards (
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
  // платежи Click (SHOP API): id строки = merchant_prepare_id; status: prepared | confirmed | cancelled |
  // refund_due (деньги списаны, а услугу выдать нельзя: заказ уже оплачен другим платежом, возвращён или аккаунт удалён) → refunded (вернули вручную)
  `CREATE TABLE IF NOT EXISTS click_trans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    click_trans_id TEXT NOT NULL UNIQUE,
    paydoc_id TEXT,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    status TEXT NOT NULL DEFAULT 'prepared',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS click_trans_order ON click_trans(order_id, status)',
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
  // статистика центров агрегатами по дням: одна строка на (центр, курс, тип, канал, день), count растёт.
  // type: view | contact; channel — только у contact (phone | instagram | telegram | website), иначе ''; course_id '' — показ/клик центра без курса
  // код Noventis (NV-XXXXXX, из id браузера): человек нажал контакт центра — центр может проверить код клиента в кабинете. Первый клик по центру
  `CREATE TABLE IF NOT EXISTS referrals (
    code TEXT NOT NULL,
    center_id TEXT NOT NULL,
    course_id TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL DEFAULT '',
    day TEXT NOT NULL,
    PRIMARY KEY (code, center_id)
  )`,
  `CREATE TABLE IF NOT EXISTS center_stats (
    center_id TEXT NOT NULL,
    course_id TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT '',
    day TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (center_id, course_id, type, channel, day)
  )`,
  'CREATE INDEX IF NOT EXISTS center_stats_day ON center_stats(day)',
  // вход для кабинета центра: отдельно от users сайта. Выдаёт админ.
  `CREATE TABLE IF NOT EXISTS center_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    center_id TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_login TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS center_users_center ON center_users(center_id)',
  'CREATE INDEX IF NOT EXISTS referrals_day ON referrals(day)',
  `CREATE TABLE IF NOT EXISTS center_sessions (
    token TEXT PRIMARY KEY,
    center_user_id INTEGER NOT NULL REFERENCES center_users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  )`,
  // правки центров поверх public/js/start-data.js. course_id '' — правка самого центра (контакты), иначе курса. data — JSON только с изменёнными полями
  `CREATE TABLE IF NOT EXISTS center_edits (
    center_id TEXT NOT NULL,
    course_id TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (center_id, course_id)
  )`,
  // пары «ребёнок ↔ родитель»: доступ по случайному токену. child / parent — JSON {answers, summary, name}
  `CREATE TABLE IF NOT EXISTS pairs (
    token TEXT PRIMARY KEY,
    child TEXT NOT NULL,
    parent TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    parent_at TEXT,
    expires_at INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS pairs_expires ON pairs(expires_at)',
  // входы через Google / Apple: один пользователь может иметь несколько способов входа. provider: google | apple, sub — id человека у провайдера.
  // Аккаунт без пароля (только Google/Apple) хранится в users с pass_hash = '' и salt = '' (колонки NOT NULL, таблицу не пересоздаём): вход паролем для него всегда отказывает.
  `CREATE TABLE IF NOT EXISTS user_identities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    sub TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (provider, sub)
  )`,
  'CREATE INDEX IF NOT EXISTS user_identities_user ON user_identities(user_id)',
  'CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)',
], 'write').then(async () => {
  // миграция для баз, где leads уже есть: поле is_demo (1 — курс-пример)
  const cols = await db.execute('PRAGMA table_info(leads)');
  if (!cols.rows.some(c => c.name === 'is_demo')) await db.execute('ALTER TABLE leads ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0');
  await db.execute('CREATE INDEX IF NOT EXISTS leads_ip_created ON leads(ip, created_at)');
  await db.execute('CREATE INDEX IF NOT EXISTS leads_center ON leads(center_id, id)');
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
    SELECT u.id, u.name, u.email, u.created_at, (u.pass_hash <> '') AS hp FROM sessions s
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
  ru: { too_many_leads: 'Слишком много заявок с вашего адреса. Попробуйте позже.', duplicate_lead: 'Вы уже оставили заявку на этот курс. Она сохранена у нас.' },
  en: { too_many_leads: 'Too many requests from your address. Please try again later.', duplicate_lead: 'You have already applied for this course. Your request is saved with us.' },
  uz: { too_many_leads: 'Manzilingizdan juda köp ariza yuborildi. Keyinroq urinib köring.', duplicate_lead: 'Siz bu kursga allaqaçon ariza qoldirgansiz. Ariza bizda saqlangan.' },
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
  // объекты из vm — другой «мир» JS; копируем через JSON, чтобы отдавать наружу без сюрпризов
  const plain = o => JSON.parse(JSON.stringify(o));
  catalogCache = {
    courses: new Map(S.COURSES.map(c => [c.id, { id: c.id, centerId: c.centerId, title: str(c.title && c.title.ru), demo: !!c.demo, raw: plain(c) }])),
    centers: new Map(S.CENTERS.map(c => [c.id, { id: c.id, name: str(c.name && c.name.ru), raw: plain(c) }])),
    fields: new Set(Object.keys(ctx.FIELDS)),
  };
  return catalogCache;
}
const REF_CODE_RE = /^NV-[0-9A-F]{6}$/;
const refHits = new Map(), codeCheckHits = new Map();   // лимиты: запись кода с IP — 120/ч, проверка кода центром — 60/ч
// доски конвейера: проверяем форму и размер; лишнее отбрасываем. null — неверный ввод
const PATH_COLS = new Set(['todo', 'doing', 'check', 'done']);
function cleanPath(p) {
  if (!isPlainObject(p) || !isPlainObject(p.boards)) return null;
  const keys = Object.keys(p.boards);
  if (keys.length > 10) return null;
  const boards = {};
  for (const k of keys) {
    const b = p.boards[k];
    if (typeof k !== 'string' || k.length > 200 || !/^[A-Z]{2}\|/.test(k) || !isPlainObject(b) || !isPlainObject(b.cols)) return null;
    const cols = {};
    const ids = Object.keys(b.cols);
    if (ids.length > 80) return null;
    for (const id of ids) { if (!/^[a-z0-9_]{1,40}$/.test(id) || !PATH_COLS.has(b.cols[id])) return null; cols[id] = b.cols[id]; }
    boards[k] = { field: typeof b.field === 'string' && /^[a-z0-9_]{0,30}$/.test(b.field) ? b.field : '', at: Number.isFinite(b.at) ? Math.floor(b.at) : 0, cols };
  }
  const cur = typeof p.cur === 'string' && p.cur.length <= 200 ? p.cur : '';
  return { cur, boards };
}
// центры с записью через сайт: флаг leadForm: true у центра в каталоге или переменная LEAD_FORM_CENTERS=c01,c02 (без правки каталога)
function leadFormCenters() {
  const env = new Set(str(process.env.LEAD_FORM_CENTERS).split(',').map(s => s.trim()).filter(Boolean));
  return [...catalog().centers.values()].filter(c => c.raw.leadForm === true || env.has(c.id)).map(c => c.id);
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
// legacy: true — заявка создана на прежних (демо) курсах, их id в нынешнем каталоге нет; название и центр в заявке сохранены как были
const leadOut = ({ ip: _ip, ...r }) => {
  const cat = catalog(), c = cat.courses.get(r.course_id);
  return { ...r, legacy: !(c && c.centerId === r.center_id), test_summary: parseJson(r.test_summary), countries: parseJson(r.countries), unis: parseJson(r.unis) };
};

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

// ---------- вход через Google / Apple ----------
// Проверка ID-токена (JWT, RS256) по открытым ключам провайдера — без внешних пакетов. Ключи кэшируем по Cache-Control.
// GOOGLE_CERTS_URL / APPLE_KEYS_URL — только для тестов (поддельный сервер ключей).
const OAUTH = {
  google: { clientId: () => env('GOOGLE_CLIENT_ID'), keysUrl: () => env('GOOGLE_CERTS_URL') || 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: ['accounts.google.com', 'https://accounts.google.com'], disabled: 'google_disabled' },
  apple: { clientId: () => env('APPLE_CLIENT_ID'), keysUrl: () => env('APPLE_KEYS_URL') || 'https://appleid.apple.com/auth/keys',
    issuers: ['https://appleid.apple.com'], disabled: 'apple_disabled' },
};
// «удалённый» пользователь-заглушка: к нему переходят заказы и дорожные карты удалённых аккаунтов (user_id там NOT NULL). Войти под ним нельзя, занять почту нельзя.
const DELETED_EMAIL = 'deleted-account@noventis.invalid';
const jwksCache = new Map();
// запись кэша: { keys, exp, t (когда загружено), failUntil (после ошибки не ходим к провайдеру до этого времени), p (идущая загрузка — общая для параллельных запросов) }
async function loadKeys(url, force) {
  const now = Date.now();
  let c = jwksCache.get(url);
  if (c && c.p) return c.p;
  // принудительное обновление (ключ с неизвестным kid) — не чаще раза в 5 минут, чтобы подбором kid нельзя было гонять запросы к провайдеру
  if (c && c.keys && now < c.exp && !(force && now - c.t > 5 * 60_000)) return c.keys;
  if (c && c.failUntil > now) {   // недавно не вышло — короткий backoff, не ждём таймаут на каждый вход
    if (c.keys) return c.keys;
    throw new HttpError(502, 'provider_unreachable');
  }
  if (!c) { c = {}; jwksCache.set(url, c); }
  c.p = (async () => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      if (!j || !Array.isArray(j.keys)) throw new Error('bad keys');
      const m = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
      const ttl = Math.min(864e5, Math.max(60_000, m ? Number(m[1]) * 1000 : 36e5));
      c.keys = j.keys; c.exp = Date.now() + ttl; c.t = Date.now(); c.failUntil = 0;
      return c.keys;
    } catch {
      c.failUntil = Date.now() + 15_000;
      if (c.keys) return c.keys;   // провайдер недоступен — работаем на старых ключах
      throw new HttpError(502, 'provider_unreachable');
    } finally { c.p = null; }
  })();
  return c.p;
}
async function verifyIdToken(provider, token) {
  const cfg = OAUTH[provider], bad = () => new HttpError(401, 'bad_token');
  if (typeof token !== 'string' || token.length > 4096) throw bad();
  const parts = token.split('.');
  if (parts.length !== 3) throw bad();
  let header, payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch { throw bad(); }
  if (!isPlainObject(header) || !isPlainObject(payload) || header.alg !== 'RS256' || typeof header.kid !== 'string') throw bad();
  const url = cfg.keysUrl();
  const pick = keys => keys.find(k => k && k.kid === header.kid && k.kty === 'RSA');
  let jwk = pick(await loadKeys(url, false));
  if (!jwk) jwk = pick(await loadKeys(url, true));
  if (!jwk) throw bad();
  let ok = false;
  try { ok = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url')); } catch { ok = false; }
  if (!ok) throw bad();
  if (!cfg.issuers.includes(payload.iss) || payload.aud !== cfg.clientId()) throw bad();
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) throw bad();
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 255) throw bad();
  return payload;
}
// способы входа пользователя: ['password'?, 'google'?, 'apple'?]
async function loginMethods(userId) {
  const r = await one(`SELECT (pass_hash <> '') AS hp, (SELECT group_concat(provider) FROM user_identities WHERE user_id = u.id) AS pr FROM users u WHERE u.id = ?`, userId);
  const pr = r && r.pr ? String(r.pr).split(',') : [];
  const has_password = !!(r && Number(r.hp));
  return { has_password, providers: [...(has_password ? ['password'] : []), ...['google', 'apple'].filter(p => pr.includes(p))] };
}
// вход провайдером: (provider, sub) → иначе пользователь с той же подтверждённой почтой → иначе новый. Возвращает id пользователя.
async function oauthUser(provider, c, nameHint) {
  const found = await one('SELECT user_id FROM user_identities WHERE provider = ? AND sub = ?', provider, c.sub);
  if (found) return Number(found.user_id);
  const email = str(c.email).trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) throw new HttpError(400, 'email_required');
  if (!c.verified) throw new HttpError(400, 'email_unverified');
  if (email === DELETED_EMAIL) throw new HttpError(400, 'email_invalid');
  const ex = await one('SELECT id, pass_hash FROM users WHERE email = ?', email);
  if (ex) {
    const stmts = [{ sql: 'INSERT INTO user_identities (user_id, provider, sub, email) VALUES (?, ?, ?, ?)', args: [ex.id, provider, c.sub, email] }];
    // У аккаунта был пароль, а почту при регистрации никто не подтверждал: пароль мог задать не хозяин почты.
    // Хозяин подтвердил почту у провайдера — стираем старый пароль и закрываем старые сессии; новый пароль можно задать в кабинете.
    if (ex.pass_hash) {
      stmts.push({ sql: `UPDATE users SET pass_hash = '', salt = '' WHERE id = ?`, args: [ex.id] });
      stmts.push({ sql: 'DELETE FROM sessions WHERE user_id = ?', args: [ex.id] });
    }
    await db.batch(stmts, 'write');
    return Number(ex.id);
  }
  const name = cleanText(nameHint || c.name || email.split('@')[0]).slice(0, 60);
  await db.batch([
    { sql: `INSERT INTO users (name, email, pass_hash, salt) VALUES (?, ?, '', '')`, args: [name.length >= 2 ? name : 'User', email] },
    { sql: 'INSERT INTO user_identities (user_id, provider, sub, email) SELECT id, ?, ?, ? FROM users WHERE email = ?', args: [provider, c.sub, email, email] },
  ], 'write');
  return Number((await one('SELECT id FROM users WHERE email = ?', email)).id);
}

// сводка по пользователям для админки: всего, новые за 1/7/30 дней, разбивка по способу входа (заглушка «удалённый аккаунт» не считается)
async function usersSummary() {
  const r = await one(`SELECT COUNT(*) AS total,
      COALESCE(SUM(created_at >= datetime('now', '-1 day')), 0) AS new_1d,
      COALESCE(SUM(created_at >= datetime('now', '-7 days')), 0) AS new_7d,
      COALESCE(SUM(created_at >= datetime('now', '-30 days')), 0) AS new_30d,
      COALESCE(SUM(pw AND NOT g AND NOT a), 0) AS only_password,
      COALESCE(SUM(g AND NOT pw AND NOT a), 0) AS only_google,
      COALESCE(SUM(a AND NOT pw AND NOT g), 0) AS only_apple,
      COALESCE(SUM(pw + g + a >= 2), 0) AS multiple,
      COALESCE(SUM(pw), 0) AS with_password, COALESCE(SUM(g), 0) AS with_google, COALESCE(SUM(a), 0) AS with_apple
    FROM (SELECT u.created_at, (u.pass_hash <> '') AS pw,
        EXISTS (SELECT 1 FROM user_identities WHERE user_id = u.id AND provider = 'google') AS g,
        EXISTS (SELECT 1 FROM user_identities WHERE user_id = u.id AND provider = 'apple') AS a
      FROM users u WHERE u.email <> '${DELETED_EMAIL}')`);
  const n = {};
  for (const k of Object.keys(r)) n[k] = Number(r[k]);
  return { total: n.total, new_1d: n.new_1d, new_7d: n.new_7d, new_30d: n.new_30d,
    by_method: { password: n.only_password, google: n.only_google, apple: n.only_apple, multiple: n.multiple },
    with_method: { password: n.with_password, google: n.with_google, apple: n.with_apple } };
}

// ---------- посещения ----------
// Белый список страниц: public/*.html → /имя, index → /
const VISIT_PATHS = new Set(['/']);
try {
  for (const f of fs.readdirSync(PUBLIC)) if (f.endsWith('.html') && f !== 'index.html' && f !== 'admin.html' && f !== 'center.html') VISIT_PATHS.add('/' + f.slice(0, -5));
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
  if (/^\/u\/[a-z0-9-]{1,120}$/.test(p)) return '/u';   // страницы вузов считаем одной строкой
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
const PRICE_USD = posNum(process.env.ROADMAP_PRICE_USD, 4.99);
const PRICE_UZS = posNum(process.env.ROADMAP_PRICE_UZS, 60000);
const env = k => (process.env[k] || '').trim();
const LEMON_READY = !!(env('LEMON_API_KEY') && env('LEMON_STORE_ID') && env('LEMON_VARIANT_ID') && env('LEMON_WEBHOOK_SECRET'));
const CLICK_PAY_INFO = env('CLICK_PAY_INFO');
// Click SHOP API (docs.click.uz/shop-api): ключи из кабинета Click после договора. Заданы все три — оплата автоматическая,
// иначе работает ручной перевод по CLICK_PAY_INFO (если задан).
const CLICK_READY = !!(env('CLICK_MERCHANT_ID') && env('CLICK_SERVICE_ID') && env('CLICK_SECRET_KEY'));
const SITE_URL = (env('SITE_URL') || 'https://noventis.pages.dev').replace(/\/+$/, '');
const roadmapMethods = () => [...(LEMON_READY ? ['lemon'] : []), ...(CLICK_READY || CLICK_PAY_INFO ? ['click'] : [])];
// данные для оплаты заказа Click: url — страница оплаты Click (автоматически), info — реквизиты для ручного перевода
const clickPay = o => {
  const pay = { amount_uzs: Number(o.amount), info: CLICK_READY ? '' : CLICK_PAY_INFO, comment: o.code };
  if (CLICK_READY) {
    pay.url = 'https://my.click.uz/services/pay/?' + new URLSearchParams({ service_id: env('CLICK_SERVICE_ID'), merchant_id: env('CLICK_MERCHANT_ID'),
      amount: Number(o.amount).toFixed(2), transaction_param: o.code, return_url: `${SITE_URL}/roadmap?order=${o.code}` });
  }
  return pay;
};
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

// Запрос Click SHOP API: Prepare (action 0) — можно ли платить, Complete (action 1) — деньги списаны (error 0) или платёж сорвался (error < 0).
// b — поля формы, wantAction — чего ждём по адресу. Возвращает тело ответа Click; коды ошибок — docs.click.uz/shop-api/errors.
const CLICK_NOTES = { 0: 'Success', '-1': 'SIGN CHECK FAILED!', '-2': 'Incorrect parameter amount', '-3': 'Action not found', '-4': 'Already paid',
  '-5': 'User does not exist', '-6': 'Transaction does not exist', '-8': 'Error in request from click', '-9': 'Transaction cancelled' };
async function handleClick(b, wantAction) {
  const f = k => b.get(k) || '';
  const out = (error, extra) => ({ click_trans_id: /^\d{1,15}$/.test(f('click_trans_id')) ? Number(f('click_trans_id')) : f('click_trans_id').slice(0, 30),
    merchant_trans_id: f('merchant_trans_id').slice(0, 64), ...extra, error, error_note: CLICK_NOTES[error] });
  const action = f('action');
  // подпись считаем по сырым строкам, как их прислал Click; merchant_prepare_id входит в неё только у Complete
  const sign = crypto.createHash('md5').update(f('click_trans_id') + f('service_id') + env('CLICK_SECRET_KEY') + f('merchant_trans_id')
    + (action === '1' ? f('merchant_prepare_id') : '') + f('amount') + action + f('sign_time')).digest('hex');
  if (!safeEqual(f('sign_string').toLowerCase(), sign)) return out(-1);
  if (action !== wantAction) return out(-3);
  // error в подпись не входит: успех — только явный 0, срыв — отрицательное число, остальное не принимаем
  const tid = f('click_trans_id'), cerr = /^(0|-\d{1,9})$/.test(f('error')) ? Number(f('error')) : NaN;
  if (!/^\d{1,20}$/.test(tid) || f('service_id') !== env('CLICK_SERVICE_ID') || Number.isNaN(cerr)) return out(-8);
  const code = f('merchant_trans_id');
  const order = ORDER_CODE_RE.test(code) ? await one(`SELECT * FROM orders WHERE code = ? AND method = 'click'`, code) : null;
  if (!order) return out(-5);
  const sum = f('amount') === '' ? NaN : Number(f('amount'));
  if (!(Math.abs(sum - Number(order.amount)) < 0.01)) return out(-2);
  let tr = await one('SELECT * FROM click_trans WHERE click_trans_id = ?', tid);
  if (tr && Number(tr.order_id) !== Number(order.id)) return out(-6);

  if (action === '0') {
    if (cerr < 0) return out(-9);
    if (tr && tr.status !== 'prepared') return out(tr.status === 'cancelled' ? -9 : -4);
    if (order.status === 'paid') return out(-4);
    if (order.status !== 'pending') return out(-9);
    if (!tr) {
      await run('INSERT INTO click_trans (click_trans_id, paydoc_id, order_id) VALUES (?, ?, ?) ON CONFLICT(click_trans_id) DO NOTHING',
        tid, f('click_paydoc_id').slice(0, 30) || null, order.id);
      tr = await one('SELECT * FROM click_trans WHERE click_trans_id = ?', tid);
    }
    return out(0, { merchant_prepare_id: Number(tr.id) });
  }

  if (!tr || f('merchant_prepare_id') !== String(tr.id)) return out(-6);
  const done = { merchant_confirm_id: Number(tr.id) };
  if (cerr < 0) {
    // платёж сорвался: заказ остаётся ждать оплаты; если этим платежом он уже был оплачен — оплата аннулирована
    await db.batch([
      { sql: `UPDATE orders SET status = 'refunded' WHERE id = ? AND status = 'paid' AND provider_ref = ?
          AND EXISTS (SELECT 1 FROM click_trans WHERE id = ? AND status = 'confirmed')`, args: [order.id, tid, tr.id] },
      { sql: `UPDATE click_trans SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`, args: [tr.id] },
    ], 'write');
    return out(-9);
  }
  if (tr.status === 'cancelled') return out(-9);
  if (tr.status !== 'prepared') return out(-4, done);
  // деньги уже списаны: отменённый тем временем заказ тоже оплачиваем, а подтверждённый админом вручную связываем с этим платежом.
  // Заказ удалённого аккаунта не оплачиваем — карту получить некому. Одна транзакция — повторный запрос второй раз не засчитается
  const rs = await db.batch([
    { sql: `UPDATE orders SET status = 'paid', paid_at = COALESCE(paid_at, datetime('now')), provider_ref = ? WHERE id = ?
        AND (status IN ('pending', 'cancelled') OR (status = 'paid' AND provider_ref = 'manual'))
        AND user_id NOT IN (SELECT id FROM users WHERE email = ?)
        AND EXISTS (SELECT 1 FROM click_trans WHERE id = ? AND status = 'prepared')`, args: [tid, order.id, DELETED_EMAIL, tr.id] },
    { sql: `UPDATE click_trans SET updated_at = datetime('now'),
        status = CASE WHEN EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'paid' AND provider_ref = ?) THEN 'confirmed' ELSE 'refund_due' END
        WHERE id = ? AND status = 'prepared'`, args: [order.id, tid, tr.id] },
  ], 'write');
  if (!rs[1].rowsAffected) return out(-4, done);
  // услугу выдать нельзя: по правилам Click после списания отвечаем «успешно», деньги возвращаем вручную (видно в админке)
  if (!rs[0].rowsAffected) console.error(`Click: лишняя оплата заказа ${code}, click_trans_id ${tid} — нужен ручной возврат`);
  return out(0, done);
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

// ---------- статистика центров: показы и клики по контактам ----------
const TRACK_CHANNELS = ['phone', 'instagram', 'telegram', 'website'];
const trackIpHits = new Map();        // IP → записей за час
const trackSeen = new Map();          // IP+центр+курс+тип+канал → когда писали; повтор в окне не считаем
const TRACK_SEEN_MS = { view: 30 * 6e4, contact: 10 * 6e4 };
const trackGlobal = { n: 0, t: 0 };
const TRACK_CAP_PER_MIN = Math.max(1, parseInt(process.env.TRACK_CAP_PER_MIN, 10) || 100);
const TRACK_CAP_PER_DAY = Math.max(1, parseInt(process.env.TRACK_CAP_PER_DAY, 10) || 30000);
const trackDay = { n: 0, d: '' };
function trackAllowed(ip, key, type) {
  const now = Date.now();
  const seen = trackSeen.get(key);
  if (seen && now - seen < TRACK_SEEN_MS[type]) return false;
  if (visitCount(trackIpHits, ip, 600)) return false;   // 600 записей в час с одного IP (за NAT сидят сотни людей)
  if (now - trackGlobal.t > 6e4) { trackGlobal.t = now; trackGlobal.n = 0; }
  if (++trackGlobal.n > TRACK_CAP_PER_MIN) return false;
  const day = new Date(now + 5 * 36e5).toISOString().slice(0, 10);
  if (trackDay.d !== day) { trackDay.d = day; trackDay.n = 0; }
  if (++trackDay.n > TRACK_CAP_PER_DAY) return false;   // суточный потолок на весь сервер: спам не съест квоту записей Turso
  if (trackSeen.size >= 100_000) trackSeen.clear();
  trackSeen.set(key, now);
  return true;
}

// ---------- кабинет центра ----------
const CENTER_SESSION_DAYS = 14;
const centerCookie = (value, maxAge) =>
  `nv_center=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${PROD ? '; Secure' : ''}`;
async function currentCenter(req) {
  const token = parseCookies(req).nv_center;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  return one(`SELECT u.id, u.center_id, u.email FROM center_sessions s
    JOIN center_users u ON u.id = s.center_user_id WHERE s.token = ? AND s.expires_at > ?`, token, Date.now());
}
// пароль без похожих символов (0/O, 1/I/L), 12 знаков
const newCenterPassword = () => Array.from({ length: 12 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');

// Проверка правок центра. Возвращает { data } или { error }. Значение поля заменяет поле целиком; null — «очистить».
const LANGS = ['ru', 'en', 'uz'];
function cleanLangText(v, max) {
  if (!isPlainObject(v)) return null;
  const out = {};
  for (const l of LANGS) {
    if (v[l] === undefined || v[l] === null || v[l] === '') continue;
    if (typeof v[l] !== 'string') return null;
    const t = cleanText(v[l]);
    if (t.length > max) return null;
    if (t) out[l] = t;
  }
  return Object.keys(out).length ? out : null;
}
// ссылка: http(s), без пробелов и кавычек; hosts — допустимые домены (или null — любой)
function cleanUrl(v, hosts) {
  const s = cleanText(v);
  if (!s || s.length > 200 || /[\s"'<>]/.test(s) || !/^https?:\/\//i.test(s)) return null;
  let u; try { u = new URL(s); } catch { return null; }
  const h = u.hostname.toLowerCase().replace(/^www\./, '');
  if (hosts && !hosts.includes(h)) return null;
  return s;
}
const priceOk = v => Number.isInteger(v) && v > 0 && v <= 1_000_000_000;
const CENTER_FIELDS = {
  phones: v => {
    if (!Array.isArray(v) || v.length > 5) return undefined;
    const out = [];
    for (const p of v) { const n = normPhone(p); if (!n) return undefined; if (!out.includes(n)) out.push(n); }
    return out;
  },
  instagram: v => v === '' || v === null ? '' : (cleanUrl(v, ['instagram.com']) ?? undefined),
  telegram: v => v === '' || v === null ? '' : (cleanUrl(v, ['t.me', 'telegram.me']) ?? undefined),
  website: v => v === '' || v === null ? '' : (cleanUrl(v, null) ?? undefined),
  address: v => v === null ? null : (cleanLangText(v, 300) ?? undefined),
};
const COURSE_FIELDS = {
  title: v => cleanLangText(v, 120) ?? undefined,
  duration: v => v === null ? null : (cleanLangText(v, 60) ?? undefined),
  priceUzs: v => v === null ? null : (priceOk(v) ? v : undefined),
  priceUzsMax: v => v === null ? null : (priceOk(v) ? v : undefined),
  pricePer: v => v === null || v === 'month' || v === 'course' ? v : undefined,
  priceNote: v => v === null ? null : (cleanLangText(v, 200) ?? undefined),
  format: v => v === null || ['offline', 'online', 'hybrid'].includes(v) ? v : undefined,
  hidden: v => typeof v === 'boolean' ? v : undefined,
};
function cleanEdit(body, fields) {
  const data = {};
  for (const k of Object.keys(body)) {
    if (k === 'reset') continue;
    if (!Object.hasOwn(fields, k)) return { error: 'bad_field:' + k };
    const v = fields[k](body[k]);
    if (v === undefined) return { error: 'bad_value:' + k };
    data[k] = v;
  }
  if (data.phones) data.phone = data.phones[0] || '';
  if (data.priceUzs === null && !('priceUzsMax' in data)) data.priceUzsMax = null;   // без цены нет и верхней границы
  return { data };
}
// Правки поверх каталога: кэш 60 секунд, сбрасывается при любой записи. Таблица маленькая (по строке на центр и курс).
let editsCache = { t: 0, data: null };
async function catalogOverrides() {
  if (editsCache.data && Date.now() - editsCache.t < 60_000) return editsCache.data;
  const rows = await all('SELECT center_id, course_id, data FROM center_edits');
  const out = { centers: {}, courses: {} };
  for (const r of rows) {
    const d = parseJson(r.data); if (!d) continue;
    if (r.course_id) out.courses[r.course_id] = d; else out.centers[r.center_id] = d;
  }
  editsCache = { t: Date.now(), data: out };
  return out;
}
const dropEditsCache = () => { editsCache = { t: 0, data: null }; };

// ---------- пары «ребёнок ↔ родитель» ----------
const PAIR_DAYS = 90;
const PAIR_CAP_PER_MIN = Math.max(1, parseInt(process.env.PAIR_CAP_PER_MIN, 10) || 60);
const pairGlobal = { n: 0, t: 0 };
const pairCreateHits = new Map(), pairParentHits = new Map();
const PAIR_TOKEN_RE = /^[0-9a-f]{32}$/;
// тело {answers?, summary, name?} → текст JSON для хранения; бросает HttpError при неверном или слишком большом вводе
async function readPairResult(req) {
  const b = await readBody(req, 60_000);
  const answers = b.answers === undefined ? {} : b.answers;
  if (!isPlainObject(answers) || !isPlainObject(b.summary) || !Object.keys(b.summary).length) throw new HttpError(400, 'bad_json');
  if (b.name !== undefined && typeof b.name !== 'string') throw new HttpError(400, 'bad_json');
  const a = JSON.stringify(answers), s = JSON.stringify(b.summary);
  if (a.length > 20_000 || s.length > 20_000) throw new HttpError(413, 'too_large');
  return JSON.stringify({ answers, summary: b.summary, name: cleanText(b.name).slice(0, 40) });
}
const pairSide = t => t ? parseJson(t) : null;

async function api(req, res, url) {
  // Если сервер стоит за Cloudflare, напрямую на Render к API не пускаем.
  if (PROXY_KEY && !viaCloudflare(req)) return json(res, 403, { error: 'forbidden' });

  const route = `${req.method} ${url.pathname}`;
  const ip = clientIp(req);

  // Защита от CSRF (в т.ч. «вход в чужой аккаунт»): изменяющий запрос — либо JSON (чужой сайт не может послать JSON без CORS-проверки),
  // либо с Origin нашего сайта. Исключения: запросы Click и вебхук Lemon (подпись) и маяки /api/visit, /api/track (text/plain через sendBeacon).
  const clickHook = { 'POST /api/click/prepare': '0', 'POST /api/click/complete': '1' }[route];
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !clickHook && route !== 'POST /api/lemon/webhook' && route !== 'POST /api/visit' && route !== 'POST /api/track') {
    const ct = str(req.headers['content-type']).split(';')[0].trim().toLowerCase();
    if (ct !== 'application/json') {
      let okOrigin = false;
      try { okOrigin = !!req.headers.origin && OWN_HOSTS.has(new URL(str(req.headers.origin)).hostname.toLowerCase()); } catch { okOrigin = false; }
      if (!okOrigin) return json(res, 403, { error: 'bad_origin' });
    }
  }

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

  // Click SHOP API: без входа, защита — подпись MD5 с секретом (sign_string). Форма urlencoded до 10 КБ, ответ всегда 200 с кодом Click.
  // Лимит считает только неверные подписи: настоящие платежи Click идут с нескольких адресов и ограничиваться не должны.
  if (clickHook) {
    if (!CLICK_READY) return json(res, 503, { error: 'click_disabled' });
    const bad = apiHits.get(ip + '|click');
    if (bad && bad.n > 60 && Date.now() - bad.t <= WINDOW) return json(res, 429, { error: 'too_many' });
    const r = await handleClick(new URLSearchParams((await readRaw(req, 10_000)).toString('utf8')), clickHook);
    if (r.error === -1) overLimit(apiHits, ip + '|click', 60);
    return json(res, 200, r);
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
    if (ADMIN_EMAILS.has(email) || email === DELETED_EMAIL) return json(res, 409, { error: 'email_taken' });
    const taken = await one('SELECT id FROM users WHERE email = ?', email);
    // почта занята: говорим, какими способами в аккаунт входят (фронт предложит «войдите через Google»)
    if (taken) return json(res, 409, { error: 'email_taken', providers: (await loginMethods(taken.id)).providers });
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
    // аккаунт без пароля (pass_hash пустой — вход только через Google/Apple): паролем не пускаем никогда
    if (u && !u.pass_hash) return json(res, 401, { error: 'bad_credentials', providers: (await loginMethods(u.id)).providers });
    const ok = u && safeEqual(await hashPassword(password, u.salt), u.pass_hash);
    if (!ok) return json(res, 401, { error: 'bad_credentials' });
    authHits.delete(authKey(ip, email));
    await createSession(res, Number(u.id));
    return json(res, 200, { ok: true });
  }

  // настройки входа для фронта: id клиентов (публичные); null — способ выключен
  if (route === 'GET /api/auth/config') {
    return json(res, 200, { google: OAUTH.google.clientId() || null, apple: OAUTH.apple.clientId() || null });
  }

  // вход Google: { credential } (Google) или Apple: { id_token, user? }
  if (route === 'POST /api/auth/google' || route === 'POST /api/auth/apple') {
    const provider = route.endsWith('google') ? 'google' : 'apple', cfg = OAUTH[provider];
    const body = await readBody(req, 20_000);
    if (!cfg.clientId()) return json(res, 503, { error: cfg.disabled });
    if (overLimit(authHits, ip + '|oauth', 30)) return json(res, 429, { error: 'too_many' });
    const claims = await verifyIdToken(provider, provider === 'google' ? body.credential : body.id_token);
    let nameHint = '';
    if (provider === 'apple' && isPlainObject(body.user) && isPlainObject(body.user.name))   // Apple шлёт имя только при первом входе, и его присылает браузер
      nameHint = [str(body.user.name.firstName), str(body.user.name.lastName)].map(cleanText).filter(Boolean).join(' ');
    const c = { sub: claims.sub, email: claims.email, verified: claims.email_verified === true || claims.email_verified === 'true', name: str(claims.name) };
    let id;
    try { id = await oauthUser(provider, c, nameHint); }
    catch (e) {
      if (!/UNIQUE|constraint/i.test(String(e.message))) throw e;
      id = await oauthUser(provider, c, nameHint);   // два входа одновременно — второй находит уже созданное
    }
    await createSession(res, id);
    return json(res, 200, { ok: true });
  }

  if (route === 'POST /api/logout') {
    const token = parseCookies(req).kj_session;
    if (token) await run('DELETE FROM sessions WHERE token = ?', token);
    res.setHeader('Set-Cookie', cookie('', 0));
    return json(res, 200, { ok: true });
  }

  // ---------- публично: статистика центров, правки каталога, пары ----------
  // Показ карточки или клик по контакту. Без входа. Тело до 1 КБ. 204 — принято или молча отброшено (бот, повтор, лимит), 400 — неверный ввод.
  if (route === 'POST /api/track') {
    const b = await readBody(req, 1024);
    const type = str(b.type), channel = str(b.channel);
    if (type !== 'view' && type !== 'contact') return json(res, 400, { error: 'bad_type' });
    if (type === 'contact' && !TRACK_CHANNELS.includes(channel)) return json(res, 400, { error: 'bad_channel' });
    const cat = catalog();
    const centerId = str(b.centerId), courseId = b.courseId === undefined || b.courseId === null ? '' : str(b.courseId);
    if (!cat.centers.has(centerId)) return json(res, 400, { error: 'center_invalid' });
    if (courseId) { const c = cat.courses.get(courseId); if (!c || c.centerId !== centerId) return json(res, 400, { error: 'course_invalid' }); }
    if (BOT_RE.test(str(req.headers['user-agent']))) return noContent(res);
    const ch = type === 'contact' ? channel : '';
    // vid (id браузера из localStorage) различает людей за общим IP оператора; без него — по IP
    const vid = typeof b.vid === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(b.vid) ? b.vid : '';
    // код Noventis — до общего лимита (за одним IP оператора сидят сотни людей); вставка идемпотентна, свой мягкий лимит на IP
    const code = str(b.code).toUpperCase();
    if (type === 'contact' && REF_CODE_RE.test(code) && !visitCount(refHits, ip, 120)) {
      await run(`INSERT INTO referrals (code, center_id, course_id, channel, day) VALUES (?, ?, ?, ?, date('now', '+5 hours'))
        ON CONFLICT (code, center_id) DO NOTHING`, code, centerId, courseId, ch);
    }
    if (!trackAllowed(ip, [ip, vid, centerId, courseId, type, ch].join('|'), type)) return noContent(res);
    await run(`INSERT INTO center_stats (center_id, course_id, type, channel, day, n) VALUES (?, ?, ?, ?, date('now', '+5 hours'), 1)
      ON CONFLICT (center_id, course_id, type, channel, day) DO UPDATE SET n = n + 1`, centerId, courseId, type, ch);
    return noContent(res);
  }

  // Правки центров поверх start-data.js: { centers: { c01: {phones, phone, instagram, telegram, website, address} }, courses: { k01: {...} } }.
  // Значение поля заменяет поле каталога целиком; null — поля нет; courses[...].hidden: true — курс скрыт. Кэш 60 секунд.
  if (route === 'GET /api/catalog-overrides') {
    // leadForm — центры, у которых работает запись через сайт (флаг leadForm в каталоге или LEAD_FORM_CENTERS); фронт показывает кнопку «Записаться» только им
    const data = { ...(await catalogOverrides()), leadForm: leadFormCenters() };
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' });
    return res.end(JSON.stringify(data));
  }

  if (route === 'POST /api/pair') {
    if (visitCount(pairCreateHits, ip, 15)) return json(res, 429, { error: 'too_many' });
    const child = await readPairResult(req);   // сначала проверяем тело: мусорные запросы не съедают общий потолок
    const nowP = Date.now();
    if (nowP - pairGlobal.t > 6e4) { pairGlobal.t = nowP; pairGlobal.n = 0; }
    if (++pairGlobal.n > PAIR_CAP_PER_MIN) return json(res, 429, { error: 'too_many' });   // общий потолок на сервер
    const token = crypto.randomBytes(16).toString('hex');
    const expires = Date.now() + PAIR_DAYS * 864e5;
    await run('INSERT INTO pairs (token, child, expires_at) VALUES (?, ?, ?)', token, child, expires);
    return json(res, 201, { token, expires_at: new Date(expires).toISOString() });
  }
  const pm = url.pathname.match(/^\/api\/pair\/([^/]{1,64})(\/parent)?$/);
  if (pm) {
    const token = pm[1];
    if (!PAIR_TOKEN_RE.test(token)) return json(res, 404, { error: 'not_found' });
    if (pm[2] && req.method === 'POST') {
      if (visitCount(pairParentHits, ip, 60)) return json(res, 429, { error: 'too_many' });
      const parent = await readPairResult(req);
      const r = await run(`UPDATE pairs SET parent = ?, parent_at = datetime('now') WHERE token = ? AND parent IS NULL AND expires_at > ?`,
        parent, token, Date.now());
      if (!r.rowsAffected) {
        const p = await one('SELECT parent FROM pairs WHERE token = ? AND expires_at > ?', token, Date.now());
        return p ? json(res, 409, { error: 'already_answered' }) : json(res, 404, { error: 'not_found' });
      }
      return json(res, 200, { ok: true });
    }
    if (!pm[2] && req.method === 'GET') {
      if (visitCount(pairParentHits, ip + '|get', 300)) return json(res, 429, { error: 'too_many' });
      const p = await one('SELECT child, parent, created_at, parent_at, expires_at FROM pairs WHERE token = ? AND expires_at > ?', token, Date.now());
      if (!p) return json(res, 404, { error: 'not_found' });
      return json(res, 200, { child: pairSide(p.child), parent: pairSide(p.parent), created_at: p.created_at, parent_at: p.parent_at || null,
        expires_at: new Date(Number(p.expires_at)).toISOString() });
    }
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
          (SELECT COUNT(*) FROM users WHERE email <> '${DELETED_EMAIL}') AS users,
          (SELECT COUNT(*) FROM users WHERE created_at >= datetime('now', '-7 days') AND email <> '${DELETED_EMAIL}') AS users_new_7d,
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
        tz: 'UTC+5', totals, days: list, users_summary: await usersSummary(),
        pages: pages.map(r => ({ path: r.path, views: Number(r.views), visitors: Number(r.visitors) })),
        devices: devices.map(r => ({ device: r.device, views: Number(r.views) })),
        refs: refs.map(r => ({ ref: r.ref, views: Number(r.views) })),
        fields: fields.map(r => ({ field: r.field, count: Number(r.count) })),
      });
    }

    if (route === 'GET /api/admin/users-summary') return json(res, 200, await usersSummary());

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
      const notStub = `u.email <> '${DELETED_EMAIL}'`;   // заглушка «удалённый аккаунт» не показывается и не считается
      const where = 'WHERE ' + (qa.length ? '(' + qa.map((_, i) => `u.name LIKE ?${i + 1} ESCAPE '\\' OR u.email LIKE ?${i + 1} ESCAPE '\\'`).join(' OR ') + ') AND ' : '') + notStub;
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
      // платежи Click, требующие внимания: вернуть деньги (refund_due) или завис без ответа дольше 10 минут (prepared)
      const ids = rows.map(o => Number(o.id));
      const alerts = ids.length ? await all(`SELECT id, click_trans_id, order_id, status FROM click_trans WHERE order_id IN (${ids.map(() => '?').join(',')})
        AND (status = 'refund_due' OR (status = 'prepared' AND created_at < datetime('now', '-10 minutes')))`, ...ids) : [];
      return json(res, 200, { total: Number(total.c), limit, offset,
        orders: rows.map(o => ({ ...orderOut(o), user_id: Number(o.user_id), email: o.email, user_name: o.user_name, provider_ref: o.provider_ref || null,
          click: alerts.filter(c => Number(c.order_id) === Number(o.id) && (c.status === 'refund_due' || o.status !== 'paid'))
            .map(c => ({ id: Number(c.id), trans: c.click_trans_id, status: c.status })) })) });
    }
    // деньги за лишний платёж Click вернули — снять пометку
    const ck = url.pathname.match(/^\/api\/admin\/click\/(\d{1,12})\/refunded$/);
    if (ck && req.method === 'POST') {
      const r = await run(`UPDATE click_trans SET status = 'refunded', updated_at = datetime('now') WHERE id = ? AND status = 'refund_due'`, Number(ck[1]));
      if (r.rowsAffected) return json(res, 200, { ok: true });
      const c = await one('SELECT status FROM click_trans WHERE id = ?', Number(ck[1]));
      return !c ? json(res, 404, { error: 'not_found' }) : c.status === 'refunded' ? json(res, 200, { ok: true }) : json(res, 409, { error: 'bad_state', status: c.status });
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

    // ----- входы центров (кабинет центра) -----
    if (route === 'GET /api/admin/center-access') {
      const rows = await all('SELECT id, center_id, email, created_at, last_login FROM center_users ORDER BY center_id, id LIMIT 500');
      const cat = catalog();
      return json(res, 200, { access: rows.map(r => ({ id: Number(r.id), center_id: r.center_id,
        center_name: cat.centers.has(r.center_id) ? cat.centers.get(r.center_id).name : '', email: r.email, created_at: r.created_at, last_login: r.last_login || null })) });
    }
    // текущие правки центров: { edits: [{ center_id, center_name, course_id, course_title, fields: [..], data, updated_at }] }
    if (route === 'GET /api/admin/center-edits') {
      const rows = await all('SELECT center_id, course_id, data, updated_at FROM center_edits ORDER BY updated_at DESC LIMIT 500');
      const cat = catalog();
      return json(res, 200, { edits: rows.map(r => {
        const data = parseJson(r.data) || {};
        return { center_id: r.center_id, center_name: cat.centers.has(r.center_id) ? cat.centers.get(r.center_id).name : '',
          course_id: r.course_id || null, course_title: r.course_id && cat.courses.has(r.course_id) ? cat.courses.get(r.course_id).title : '',
          fields: Object.keys(data).filter(k => k !== 'phone'), data, updated_at: r.updated_at };
      }) });
    }
    // создать вход центру: { center_id, email, password? }; без password генерируется. Пароль в ответе показывается один раз.
    if (route === 'POST /api/admin/center-access') {
      const b = await readBody(req);
      const centerId = str(b.center_id), email = str(b.email).trim().toLowerCase();
      if (!catalog().centers.has(centerId)) return json(res, 400, { error: 'center_invalid' });
      if (email.length > 254 || !EMAIL_RE.test(email)) return json(res, 400, { error: 'email_invalid' });
      let password = str(b.password);
      if (b.password !== undefined && b.password !== '' && (password.length < 8 || password.length > 200)) return json(res, 400, { error: 'password_short' });
      if (!password) password = newCenterPassword();
      const n = await one('SELECT COUNT(*) AS c FROM center_users WHERE center_id = ?', centerId);
      if (Number(n.c) >= 5) return json(res, 400, { error: 'too_many' });
      if (await one('SELECT 1 FROM center_users WHERE email = ?', email)) return json(res, 409, { error: 'email_taken' });
      const salt = crypto.randomBytes(16).toString('hex');
      const r = await run('INSERT INTO center_users (center_id, email, pass_hash, salt) VALUES (?, ?, ?, ?)', centerId, email, await hashPassword(password, salt), salt);
      return json(res, 201, { ok: true, id: Number(r.lastInsertRowid), center_id: centerId, email, password });
    }
    const cam = url.pathname.match(/^\/api\/admin\/center-access\/(\d{1,12})(\/reset)?$/);
    if (cam && cam[2] && req.method === 'POST') {   // новый одноразовый пароль, старые сессии закрываются
      const id = Number(cam[1]);
      if (!await one('SELECT 1 FROM center_users WHERE id = ?', id)) return json(res, 404, { error: 'not_found' });
      const password = newCenterPassword(), salt = crypto.randomBytes(16).toString('hex');
      await run('UPDATE center_users SET pass_hash = ?, salt = ? WHERE id = ?', await hashPassword(password, salt), salt, id);
      await run('DELETE FROM center_sessions WHERE center_user_id = ?', id);
      return json(res, 200, { ok: true, password });
    }
    if (cam && !cam[2] && req.method === 'DELETE') {
      await run('DELETE FROM center_sessions WHERE center_user_id = ?', Number(cam[1]));
      const r = await run('DELETE FROM center_users WHERE id = ?', Number(cam[1]));
      return r.rowsAffected ? json(res, 200, { ok: true }) : json(res, 404, { error: 'not_found' });
    }
    // показы и клики по всем центрам за период — для разговора о тарифе
    if (route === 'GET /api/admin/center-stats') {
      const days = Math.min(365, Math.max(1, parseInt(url.searchParams.get('days'), 10) || 30));
      const rows = await all(`SELECT center_id, type, channel, SUM(n) AS n FROM center_stats WHERE day >= ? GROUP BY center_id, type, channel`, tashkentDay(-(days - 1)));
      const cat = catalog(), by = {};
      for (const r of rows) {
        const c = by[r.center_id] || (by[r.center_id] = { center_id: r.center_id, center_name: cat.centers.has(r.center_id) ? cat.centers.get(r.center_id).name : '', views: 0, contacts: 0, channels: {} });
        if (r.type === 'view') c.views += Number(r.n); else { c.contacts += Number(r.n); c.channels[r.channel] = Number(r.n); }
      }
      return json(res, 200, { days, centers: Object.values(by).sort((a, b) => b.views + b.contacts - a.views - a.contacts) });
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

  // ---------- кабинет центра (вход отдельно от пользователей сайта, cookie nv_center) ----------
  if (route === 'POST /api/center/login') {
    const body = await readBody(req);
    if (overLimit(authHits, authKey(ip + '|center', body.email), 10)) return json(res, 429, { error: 'too_many' });
    const email = str(body.email).trim(), password = str(body.password);
    if (!email || !password || password.length > 200) return json(res, 401, { error: 'bad_credentials' });
    const u = await one('SELECT id, pass_hash, salt FROM center_users WHERE email = ?', email);
    // неизвестный email: всё равно считаем scrypt с фиктивной солью, чтобы время ответа не выдавало наличие email
    const ok = u ? safeEqual(await hashPassword(password, u.salt), u.pass_hash)
      : (await hashPassword(password, '0'.repeat(32)), false);
    if (!ok) return json(res, 401, { error: 'bad_credentials' });
    authHits.delete(authKey(ip + '|center', email));
    const token = crypto.randomBytes(32).toString('hex');
    await run('INSERT INTO center_sessions (token, center_user_id, expires_at) VALUES (?, ?, ?)', token, u.id, Date.now() + CENTER_SESSION_DAYS * 864e5);
    await run(`UPDATE center_users SET last_login = datetime('now') WHERE id = ?`, u.id);
    res.setHeader('Set-Cookie', centerCookie(token, CENTER_SESSION_DAYS * 86400));
    return json(res, 200, { ok: true });
  }
  if (route === 'POST /api/center/logout') {
    const token = parseCookies(req).nv_center;
    if (token) await run('DELETE FROM center_sessions WHERE token = ?', token);
    res.setHeader('Set-Cookie', centerCookie('', 0));
    return json(res, 200, { ok: true });
  }
  if (url.pathname.startsWith('/api/center/')) {
    const cu = await currentCenter(req);
    if (!cu) return json(res, 401, { error: 'unauthorized' });
    const cat = catalog(), centerId = cu.center_id, center = cat.centers.get(centerId);
    if (!center) return json(res, 404, { error: 'center_gone' });   // центра уже нет в каталоге
    const myCourses = [...cat.courses.values()].filter(c => c.centerId === centerId);

    if (route === 'GET /api/center/me') return json(res, 200, { email: cu.email, center: { id: centerId, name: center.name } });
    // проверка кода Noventis: нажимал ли человек с этим кодом контакт этого центра (только свой центр; другие центры не видны)
    if (route === 'GET /api/center/code') {
      if (visitCount(codeCheckHits, 'c' + centerId, 60)) return json(res, 429, { error: 'too_many' });
      const code = str(url.searchParams.get('c')).trim().toUpperCase();
      if (!REF_CODE_RE.test(code)) return json(res, 400, { error: 'code_invalid' });
      const r = await one('SELECT course_id, channel, day FROM referrals WHERE code = ? AND center_id = ?', code, centerId);
      if (!r) return json(res, 200, { found: false });
      const c = r.course_id ? cat.courses.get(r.course_id) : null;
      return json(res, 200, { found: true, day: r.day, channel: r.channel, course: c ? c.title : null });
    }

    // показы и клики за период (до 90 дней): по дням, по курсам, по каналам
    if (route === 'GET /api/center/stats') {
      const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get('days'), 10) || 30));
      const from = tashkentDay(-(days - 1));
      const rows = await all(`SELECT day, course_id, type, channel, SUM(n) AS n FROM center_stats WHERE center_id = ? AND day >= ?
        GROUP BY day, course_id, type, channel`, centerId, from);
      const byDay = new Map(), byCourse = new Map(), channels = {};
      const totals = { views: 0, contacts: 0 };
      for (const r of rows) {
        const n = Number(r.n), view = r.type === 'view';
        const d = byDay.get(r.day) || { day: r.day, views: 0, contacts: 0, channels: {} };
        byDay.set(r.day, d);
        if (view) { d.views += n; totals.views += n; } else { d.contacts += n; totals.contacts += n; d.channels[r.channel] = (d.channels[r.channel] || 0) + n; channels[r.channel] = (channels[r.channel] || 0) + n; }
        if (r.course_id) {
          const c = byCourse.get(r.course_id) || { course_id: r.course_id, views: 0, contacts: 0, channels: {} };
          byCourse.set(r.course_id, c);
          if (view) c.views += n; else { c.contacts += n; c.channels[r.channel] = (c.channels[r.channel] || 0) + n; }
        }
      }
      const list = [];
      for (let i = 0; i < days; i++) {
        const d = new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10);
        list.push(byDay.get(d) || { day: d, views: 0, contacts: 0, channels: {} });
      }
      const leadsN = await one('SELECT COUNT(*) AS c FROM leads WHERE center_id = ? AND created_at >= datetime(?, \'-5 hours\')', centerId, from);
      return json(res, 200, { tz: 'UTC+5', days, totals: { ...totals, leads: Number(leadsN.c) }, channels, byDay: list,
        courses: myCourses.map(c => ({ course_id: c.id, title: c.title, ...(byCourse.get(c.id) || { views: 0, contacts: 0, channels: {} }) })) });
    }

    // заявки на курсы этого центра (только эти курсы; ip и user_id не отдаём)
    const LCOLS = 'id, created_at, status, name, phone, city, course_id, course_title, field, test_summary, countries, unis, lang';
    if (route === 'GET /api/center/leads') {
      const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit'), 10) || 50));
      const offset = Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0);
      const total = await one('SELECT COUNT(*) AS c FROM leads WHERE center_id = ?', centerId);
      const rows = await all(`SELECT ${LCOLS} FROM leads WHERE center_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`, centerId, limit, offset);
      return json(res, 200, { total: Number(total.c), limit, offset,
        leads: rows.map(r => ({ ...r, test_summary: parseJson(r.test_summary), countries: parseJson(r.countries), unis: parseJson(r.unis) })) });
    }
    if (route === 'GET /api/center/leads.csv') {
      const cols = ['id', 'created_at', 'status', 'name', 'phone', 'city', 'course_id', 'course_title', 'field', 'test_summary', 'countries', 'unis', 'lang'];
      const rows = await all(`SELECT ${LCOLS} FROM leads WHERE center_id = ? ORDER BY id DESC LIMIT 5000`, centerId);
      const csv = '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\r\n') + '\r\n';
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="leads.csv"' });
      return res.end(csv);
    }

    // свой центр и курсы: каталог + правки (edits — только то, что центр поменял)
    if (route === 'GET /api/center/profile') {
      const ov = await catalogOverrides();
      return json(res, 200, { center: { ...center.raw, ...(ov.centers[centerId] || {}) }, edits: ov.centers[centerId] || {},
        courses: myCourses.map(c => ({ ...c.raw, ...(ov.courses[c.id] || {}), edits: ov.courses[c.id] || {} })) });
    }
    // PUT {phones?, instagram?, telegram?, website?, address?} | {reset:true}
    const saveEdit = async (courseId, fields, body, raw) => {
      if (body.reset === true) {
        await run('DELETE FROM center_edits WHERE center_id = ? AND course_id = ?', centerId, courseId);
        dropEditsCache();
        return json(res, 200, { ok: true, edits: {} });
      }
      const { data, error } = cleanEdit(body, fields);
      if (error) return json(res, 400, { error });
      if (!Object.keys(data).length) return json(res, 400, { error: 'empty' });
      const cur = await one('SELECT data FROM center_edits WHERE center_id = ? AND course_id = ?', centerId, courseId);
      const merged = { ...(cur ? parseJson(cur.data) : {}), ...data };
      // храним только отличия от каталога: совпавшее с каталогом из правки убираем
      const norm = v => v === undefined || v === null || v === '' || v === false ? null : v;
      const catVal = k => {
        if (k === 'phones') return (Array.isArray(raw.phones) ? raw.phones : raw.phone ? [raw.phone] : []).map(p => normPhone(p) || p);
        if (k === 'phone') return undefined;
        return raw[k];
      };
      for (const k of Object.keys(data)) {
        if (k === 'phone') continue;
        const a = norm(merged[k]), b = norm(catVal(k));
        const same = k === 'phones' ? JSON.stringify(merged[k]) === JSON.stringify(catVal(k)) : JSON.stringify(a) === JSON.stringify(b);
        if (same) delete merged[k];
      }
      if (!merged.phones) delete merged.phone;
      const eff = { ...raw, ...merged };
      if (priceOk(eff.priceUzs) && priceOk(eff.priceUzsMax) && eff.priceUzsMax < eff.priceUzs) return json(res, 400, { error: 'bad_value:priceUzsMax' });
      if (!Object.keys(merged).length) await run('DELETE FROM center_edits WHERE center_id = ? AND course_id = ?', centerId, courseId);
      else await run(`INSERT INTO center_edits (center_id, course_id, data) VALUES (?, ?, ?)
        ON CONFLICT (center_id, course_id) DO UPDATE SET data = excluded.data, updated_at = datetime('now')`, centerId, courseId, JSON.stringify(merged));
      dropEditsCache();
      return json(res, 200, { ok: true, edits: merged });
    };
    if (route === 'PUT /api/center/profile') return saveEdit('', CENTER_FIELDS, await readBody(req, 20_000), center.raw);
    const ccm = url.pathname.match(/^\/api\/center\/courses\/([A-Za-z0-9_-]{1,40})$/);
    if (ccm && req.method === 'PUT') {
      const c = cat.courses.get(ccm[1]);
      if (!c || c.centerId !== centerId) return json(res, 404, { error: 'not_found' });   // чужой курс — как будто его нет
      return saveEdit(c.id, COURSE_FIELDS, await readBody(req, 20_000), c.raw);
    }

    // смена пароля: { password (старый), new_password }
    if (route === 'POST /api/center/password') {
      const b = await readBody(req);
      const oldP = str(b.password), newP = str(b.new_password);
      if (newP.length < 8 || newP.length > 200 || oldP.length > 200) return json(res, 400, { error: 'password_short' });
      if (overLimit(authHits, authKey(ip + '|centerpw', cu.email), 10)) return json(res, 429, { error: 'too_many' });
      const u = await one('SELECT pass_hash, salt FROM center_users WHERE id = ?', cu.id);
      if (!u || !safeEqual(await hashPassword(oldP, u.salt), u.pass_hash)) return json(res, 401, { error: 'bad_credentials' });
      const salt = crypto.randomBytes(16).toString('hex');
      await run('UPDATE center_users SET pass_hash = ?, salt = ? WHERE id = ?', await hashPassword(newP, salt), salt, cu.id);
      await run('DELETE FROM center_sessions WHERE center_user_id = ? AND token <> ?', cu.id, parseCookies(req).nv_center);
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
    // включается флагом leadForm: true у центра в каталоге или переменной LEAD_FORM_CENTERS=c01,c02 (без правки каталога)
    if (!leadFormCenters().includes(center.id)) return json(res, 403, { error: 'lead_form_off' });   // по брифу своей формы для бесплатных центров нет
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
    // has_password — из уже прочитанной строки пользователя (бесплатно); providers — только с ?full=1 (кабинет), это ещё один запрос к базе
    const out = { user: null, is_admin: isAdminUser(user), has_password: !!(user && Number(user.hp)) };
    if (user) {
      const { hp: _hp, ...pub } = user;
      out.user = pub;
      if (sp.get('full') === '1') out.providers = (await loginMethods(user.id)).providers;
    }
    return json(res, 200, out);
  }

  if (!user) return json(res, 401, { error: 'unauthorized' });

  // задать или сменить пароль: { new_password, password? }; если пароль уже есть — нужен старый
  if (route === 'POST /api/account/password') {
    const b = await readBody(req);
    const oldP = str(b.password), newP = str(b.new_password);
    if (newP.length < 8) return json(res, 400, { error: 'password_short' });
    if (newP.length > 200 || oldP.length > 200) return json(res, 400, { error: 'bad_json' });
    if (overLimit(authHits, ip + '|acctpw|' + user.id, 10)) return json(res, 429, { error: 'too_many' });
    const u = await one('SELECT pass_hash, salt FROM users WHERE id = ?', user.id);
    if (u.pass_hash && !safeEqual(await hashPassword(oldP, u.salt), u.pass_hash)) return json(res, 401, { error: 'bad_credentials' });
    const salt = crypto.randomBytes(16).toString('hex');
    await run('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?', await hashPassword(newP, salt), salt, user.id);
    // остальные устройства разлогиниваем, текущая сессия остаётся
    await run('DELETE FROM sessions WHERE user_id = ? AND token <> ?', user.id, parseCookies(req).kj_session);
    return json(res, 200, { ok: true });
  }

  // отвязать Google/Apple: только если останется хотя бы один способ входа
  const idm = url.pathname.match(/^\/api\/account\/identity\/([a-z]{1,10})$/);
  if (idm && req.method === 'DELETE') {
    const provider = idm[1];
    if (provider !== 'google' && provider !== 'apple') return json(res, 400, { error: 'bad_provider' });
    const m = await loginMethods(user.id);
    if (!m.providers.includes(provider)) return json(res, 404, { error: 'not_found' });
    if (m.providers.length < 2) return json(res, 409, { error: 'last_method' });
    await run('DELETE FROM user_identities WHERE user_id = ? AND provider = ?', user.id, provider);
    return json(res, 200, { ok: true, providers: m.providers.filter(p => p !== provider) });
  }

  // удалить аккаунт: { confirm: 'DELETE' }. Одной транзакцией. Заявки и посещения остаются без user_id;
  // заказы и дорожные карты (user_id NOT NULL) переходят к пользователю-заглушке «удалённый аккаунт».
  if (route === 'DELETE /api/account') {
    const b = await readBody(req, 2048);
    if (overLimit(authHits, ip + '|acctdel|' + user.id, 5)) return json(res, 429, { error: 'too_many' });
    if (b.confirm !== 'DELETE') return json(res, 400, { error: 'confirm_required' });
    const id = user.id, a = [id];
    await db.batch([
      { sql: `INSERT OR IGNORE INTO users (name, email, pass_hash, salt) VALUES ('Deleted account', ?, '', '')`, args: [DELETED_EMAIL] },
      // неоплаченные заказы отменяем: платить по ним больше некому
      { sql: `UPDATE orders SET status = 'cancelled' WHERE user_id = ? AND status = 'pending'`, args: a },
      { sql: 'UPDATE orders SET user_id = (SELECT id FROM users WHERE email = ?) WHERE user_id = ?', args: [DELETED_EMAIL, id] },
      // карта обезличивается: остаётся только строка с id, датой и привязкой к заказу (для учёта)
      { sql: `UPDATE roadmaps SET user_id = (SELECT id FROM users WHERE email = ?), input = '{}', plan = '{}', progress = '{}' WHERE user_id = ?`, args: [DELETED_EMAIL, id] },
      { sql: `UPDATE leads SET user_id = NULL, ip = '' WHERE user_id = ?`, args: a },
      { sql: 'UPDATE visits SET user_id = NULL WHERE user_id = ?', args: a },
      ...['sessions', 'user_identities', 'results', 'favorites', 'plans', 'path_boards', 'events', 'calcs'].map(t => ({ sql: `DELETE FROM ${t} WHERE user_id = ?`, args: a })),
      { sql: 'DELETE FROM users WHERE id = ?', args: a },
    ], 'write');
    res.setHeader('Set-Cookie', cookie('', 0));
    return json(res, 200, { ok: true });
  }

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
      return json(res, 201, { order: orderOut(order), pay: clickPay(order) });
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
      if (o.status === 'pending' && o.method === 'click') out.pay = clickPay(o);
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

  // ---------- конвейер поступления ----------
  if (route === 'GET /api/path') {
    const row = await one('SELECT data FROM path_boards WHERE user_id = ?', user.id);
    return json(res, 200, { path: row ? JSON.parse(row.data) : null });
  }
  if (route === 'PUT /api/path') {
    const { path: p } = await readBody(req, 40_000);
    const clean = cleanPath(p);
    if (!clean) return json(res, 400, { error: 'bad_json' });
    await run(`INSERT INTO path_boards (user_id, data) VALUES (?, ?)
      ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = datetime('now')`, user.id, JSON.stringify(clean));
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
  run('DELETE FROM center_sessions WHERE expires_at < ?', Date.now()).catch(e => console.error(e));
  const now = Date.now();
  for (const [key, t] of trackSeen) if (now - t > TRACK_SEEN_MS.view) trackSeen.delete(key);
  for (const map of [pairCreateHits, pairParentHits, trackIpHits]) for (const [key, rec] of map) if (now - rec.t > VISIT_WINDOW) map.delete(key);
  for (const map of [authHits, apiHits]) for (const [key, rec] of map) if (now - rec.t > WINDOW) map.delete(key);
  for (const map of [visitIpHits, visitIpVidHits]) for (const [key, rec] of map) if (now - rec.t > VISIT_WINDOW) map.delete(key);
}, 36e5).unref();

// посещения старше 180 дней удаляем: при старте и раз в сутки
ready.then(cleanVisits).catch(() => {});
setInterval(cleanVisits, 864e5).unref();
// пары старше срока жизни (90 дней) удаляем: при старте и раз в сутки
const cleanPairs = () => run('DELETE FROM pairs WHERE expires_at < ?', Date.now()).catch(e => console.error(e));
ready.then(cleanPairs).catch(() => {});
setInterval(cleanPairs, 864e5).unref();
// коды Noventis храним 180 дней — за это время клиент успевает дойти до центра
const cleanRefs = () => run(`DELETE FROM referrals WHERE day < date('now', '+5 hours', '-179 days')`).catch(e => console.error(e));
ready.then(cleanRefs).catch(() => {});
setInterval(cleanRefs, 864e5).unref();
