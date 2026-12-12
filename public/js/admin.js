// Админка: обзор (посещения), аккаунты, заявки. Доступ решает сервер (роль admin по сессии); здесь только показ.
// Все пользовательские тексты выводятся через textContent (функция h), innerHTML для данных не используется.
const T3 = (ru, en, uz) => tx({ ru, en, uz });
const app = document.getElementById('app');

const h = (tag, a, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
};
const svgEl = (tag, a) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(a || {})) e.setAttribute(k, v);
  return e;
};

// даты в базе — UTC 'YYYY-MM-DD HH:MM:SS'; показываем в местном времени
const parseTs = s => (s ? new Date(String(s).replace(' ', 'T') + 'Z') : null);
const fmtDT = s => { const d = parseTs(s); return d && !isNaN(d) ? d.toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) : '—'; };
const fmtD = s => { const d = parseTs(s); return d && !isNaN(d) ? d.toLocaleDateString(locale(), { dateStyle: 'medium' }) : '—'; };
const fmtDay = day => new Date(day + 'T00:00:00Z').toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
const num = n => Number(n || 0).toLocaleString(locale());
const fieldName = id => (id && FIELDS[id] ? tx(FIELDS[id].name) : id || '—');

const deviceName = d => ({ desktop: T3('Компьютер', 'Desktop', 'Kompyuter'), mobile: T3('Телефон', 'Phone', 'Telefon'), tablet: T3('Планшет', 'Tablet', 'Planşet') })[d] || d;
const STATUSES = ['new', 'sent', 'done', 'rejected'];
const statusName = s => ({
  new: T3('Новая', 'New', 'Yangi'), sent: T3('Передана', 'Sent', 'Yuborilgan'),
  done: T3('Выполнена', 'Done', 'Bajarilgan'), rejected: T3('Отклонена', 'Rejected', 'Rad etilgan'),
})[s] || s;
const kindName = k => ({ chances: T3('Калькулятор шансов', 'Admission chances', 'Imkoniyat kalkulyatori'), cost: T3('Калькулятор стоимости', 'Cost calculator', 'Narx kalkulyatori') })[k] || k;

const S = {
  tab: 'overview', days: 30, stats: null,
  users: { q: '', offset: 0, data: null }, detail: null,   // detail: { id, data } | null
  leads: { status: '', offset: 0, data: null },
  orders: { status: '', offset: 0, data: null },
};
const ORDER_STATUSES = ['pending', 'paid', 'cancelled', 'refunded'];
const orderStatusName = s => ({
  pending: T3('Ждёт оплаты', 'Pending', 'Tölov kutilmoqda'), paid: T3('Оплачен', 'Paid', 'Tölangan'),
  cancelled: T3('Отменён', 'Cancelled', 'Bekor qilingan'), refunded: T3('Возврат', 'Refunded', 'Qaytarilgan'),
})[s] || s;
const methodName = m => ({ lemon: 'Lemon Squeezy', click: 'Click' })[m] || m;
const orderSum = o => (o.currency === 'USD' ? '$' + num(o.amount) : num(o.amount) + ' ' + (o.currency === 'UZS' ? t('sum') : o.currency));
const PAGE = 50;
let seq = 0;   // защита от устаревших ответов

// ---------- вход / доступ ----------
function denied() {
  app.replaceChildren(h('div', { class: 'page-head' },
    h('span', { class: 'kicker' }, 'Noventis'),
    h('h1', { text: T3('Нет доступа', 'No access', 'Ruxsat yöq') }),
    h('p', { text: ME
      ? T3('Этот раздел только для администратора сайта.', 'This section is for the site administrator only.', 'Bu bölim faqat sayt administratori uçun.')
      : T3('Войди в аккаунт администратора, чтобы открыть этот раздел.', 'Log in with an administrator account to open this section.', 'Bu bölimni oçiş uçun administrator hisobiga kiring.') }),
    h('p', {}, h('a', { class: 'btn btn-gold', href: ME ? '/' : '/auth?next=/admin',
      text: ME ? T3('На главную', 'To home', 'Boş sahifaga') : T3('Войти', 'Log in', 'Kiriş') }))));
}

// ---------- каркас ----------
function shell(body) {
  const tabs = [['overview', T3('Обзор', 'Overview', 'Umumiy köriniş')], ['users', T3('Аккаунты', 'Accounts', 'Hisoblar')], ['leads', T3('Заявки', 'Leads', 'Arizalar')], ['orders', T3('Заказы', 'Orders', 'Buyurtmalar')], ['centers', T3('Центры', 'Centres', 'Markazlar')]];
  app.replaceChildren(
    h('div', { class: 'page-head' }, h('span', { class: 'kicker', text: 'Noventis' }),
      h('h1', { text: T3('Админка', 'Admin', 'Admin panel') })),
    h('div', { class: 'chips-pick adm-tabs', role: 'tablist' }, tabs.map(([id, name]) =>
      h('button', { type: 'button', role: 'tab', class: 'chip-btn' + (S.tab === id ? ' on' : ''), 'aria-selected': S.tab === id ? 'true' : 'false',
        text: name, onclick: () => { S.tab = id; S.detail = null; show(); } }))),
    body);
}
const loading = () => h('p', { class: 'adm-note', text: T3('Загрузка…', 'Loading…', 'Yuklanmoqda…') });
const failed = () => h('p', { class: 'adm-note adm-err', text: T3('Не удалось загрузить данные. Попробуй ещё раз.', 'Could not load data. Try again.', 'Maʼlumotlarni yuklab bölmadi. Qayta urinib köring.') });

function show() {
  if (S.tab === 'overview') return showOverview();
  if (S.tab === 'users') return S.detail ? showDetail() : showUsers();
  if (S.tab === 'orders') return showOrders();
  if (S.tab === 'centers') return showCenters();
  return showLeads();
}
// 403 от сервера — значит, не админ
const guard = r => { if (r.status === 403 || r.status === 401) { denied(); return false; } return true; };

// ---------- обзор ----------
async function showOverview() {
  const my = ++seq;
  const body = h('div', {}, loading());
  shell(body);
  const r = await api('/api/admin/stats?days=' + S.days).catch(() => ({ ok: false, status: 0, data: {} }));
  if (my !== seq || S.tab !== 'overview') return;
  if (!guard(r)) return;
  if (!r.ok) { body.replaceChildren(failed()); return; }
  S.stats = r.data;
  drawOverview(body);
}

function card(label, value, sub) {
  return h('div', { class: 'adm-card' }, h('b', { text: num(value) }), h('span', { text: label }), sub ? h('small', { text: sub }) : null);
}
// карточка «Пользователи»: всего, новые за 1/7/30 дней, разбивка по способу входа (users_summary из /api/admin/stats)
function usersSection(u) {
  if (!u) return null;
  const m = u.by_method || {}, w = u.with_method || {};
  return h('div', { class: 'adm-sec' }, h('h2', { text: T3('Пользователи', 'Users', 'Foydalanuvçilar') }),
    h('div', { class: 'adm-cards' },
      card(T3('Всего', 'Total', 'Jami'), u.total),
      card(T3('Новые за день', 'New in 1 day', 'Kunlik yangi'), u.new_1d),
      card(T3('Новые за 7 дней', 'New in 7 days', '7 kunda yangi'), u.new_7d),
      card(T3('Новые за 30 дней', 'New in 30 days', '30 kunda yangi'), u.new_30d)),
    h('div', { class: 'adm-cards' },
      card(T3('Только пароль', 'Password only', 'Faqat parol'), m.password, T3('всего с паролем: ', 'with password: ', 'parolli: ') + num(w.password)),
      card(T3('Только Google', 'Google only', 'Faqat Google'), m.google, T3('всего с Google: ', 'with Google: ', 'Googleli: ') + num(w.google)),
      card(T3('Только Apple', 'Apple only', 'Faqat Apple'), m.apple, T3('всего с Apple: ', 'with Apple: ', 'Appleli: ') + num(w.apple)),
      card(T3('Несколько способов', 'Several methods', 'Bir neça usul'), m.multiple)));
}
function barList(rows, label, key, empty) {
  if (!rows.length) return h('p', { class: 'adm-note', text: empty });
  const max = Math.max(1, ...rows.map(r => r[key]));
  return h('div', { class: 'adm-bars' }, rows.map(r => h('div', { class: 'adm-bar' },
    h('span', { class: 'adm-bar-l', text: label(r), title: label(r) }),
    h('span', { class: 'adm-bar-t' }, h('i', { style: `width:${Math.max(2, Math.round(r[key] / max * 100))}%` })),
    h('span', { class: 'adm-bar-n', text: num(r[key]) }))));
}
function drawOverview(body) {
  const d = S.stats, t = d.totals;
  const periods = h('div', { class: 'chips-pick' }, [7, 30, 90].map(n =>
    h('button', { type: 'button', class: 'chip-btn' + (S.days === n ? ' on' : ''), text: T3(n + ' дн.', n + ' days', n + ' kun'),
      onclick: () => { S.days = n; showOverview(); } })));
  const chartBox = h('div', { class: 'adm-chart' });
  body.replaceChildren(
    h('div', { class: 'adm-cards' },
      card(T3('Аккаунтов', 'Accounts', 'Hisoblar'), t.users, T3('за 7 дней: +', '7 days: +', '7 kun: +') + num(t.users_new_7d)),
      card(T3('Результатов теста', 'Test results', 'Test natijalari'), t.results),
      card(T3('Заявок', 'Leads', 'Arizalar'), t.leads, T3('новых: ', 'new: ', 'yangi: ') + num(t.leads_new)),
      card(T3('Оплаченных заказов', 'Paid orders', 'Tölangan buyurtmalar'), t.orders_paid || 0, T3('за период', 'in period', 'davr uçun')),
      card(T3('Выручка, $', 'Revenue, $', 'Tuşum, $'), t.revenue_usd || 0, T3('Lemon Squeezy, за период', 'Lemon Squeezy, in period', 'Lemon Squeezy, davr uçun')),
      card(T3('Выручка, сум', 'Revenue, UZS', 'Tuşum, söm'), t.revenue_uzs || 0, T3('Click, за период', 'Click, in period', 'Click, davr uçun')),
      card(T3('Просмотров сегодня', 'Views today', 'Bugungi körişlar'), t.views_today),
      card(T3('Посетителей сегодня', 'Visitors today', 'Bugungi taşrifçilar'), t.visitors_today),
      card(T3('Просмотров за период', 'Views in period', 'Davrdagi körişlar'), t.views_period),
      card(T3('Посетителей за период', 'Visitors in period', 'Davrdagi taşrifçilar'), t.visitors_period)),
    usersSection(d.users_summary),
    h('div', { class: 'adm-sec' },
      h('div', { class: 'adm-row' }, h('h2', { text: T3('Посещения по дням', 'Visits per day', 'Kunlar böyiça taşriflar') }), periods),
      h('div', { class: 'adm-legend' },
        h('span', {}, h('i', { class: 'lg-v' }), T3('Просмотры', 'Views', 'Körişlar')),
        h('span', {}, h('i', { class: 'lg-u' }), T3('Посетители', 'Visitors', 'Taşrifçilar'))),
      chartBox,
      h('p', { class: 'adm-note adm-tz', text: T3('Время: Ташкент (', 'Time: Tashkent (', 'Vaqt: Toşkent (') + (d.tz || 'UTC+5') + ')' })),
    h('div', { class: 'adm-grid2' },
      h('div', { class: 'adm-sec' }, h('h2', { text: T3('Топ страниц', 'Top pages', 'Top sahifalar') }),
        barList(d.pages, r => r.path, 'views', T3('Пока нет данных', 'No data yet', 'Hozirça maʼlumot yöq'))),
      h('div', { class: 'adm-sec' }, h('h2', { text: T3('Устройства', 'Devices', 'Qurilmalar') }),
        barList(d.devices, r => deviceName(r.device), 'views', T3('Пока нет данных', 'No data yet', 'Hozirça maʼlumot yöq'))),
      h('div', { class: 'adm-sec' }, h('h2', { text: T3('Откуда пришли', 'Sources', 'Manbalar') }),
        barList(d.refs, r => r.ref, 'views', T3('Пока нет данных', 'No data yet', 'Hozirça maʼlumot yöq'))),
      h('div', { class: 'adm-sec' }, h('h2', { text: T3('Направления из теста', 'Fields from the test', 'Testdagi yönalişlar') }),
        barList(d.fields, r => fieldName(r.field), 'count', T3('Пока нет результатов за период', 'No results for the period', 'Davr uçun natija yöq')))));
  drawChart(chartBox, d.days);
}

// простой SVG-график: просмотры (золото, с заливкой) и посетители (бирюза); подсказка по наведению / касанию
function drawChart(box, days) {
  box.replaceChildren();
  const W = Math.max(200, Math.min(900, box.clientWidth || 600));
  const H = Math.round(W < 520 ? Math.max(170, W * 0.62) : 280);   // высота пропорциональна ширине на узких экранах
  const pl = 40, pr = 10, pt = 12, pb = 28, pw = W - pl - pr, ph = H - pt - pb;
  const n = days.length;
  const raw = Math.max(4,...days.map(x => x.views));
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const top = [1, 2, 5, 10].map(m => m * mag).find(v => v >= raw);
  const X = i => pl + (n > 1 ? pw * i / (n - 1) : pw / 2);
  const Y = v => pt + ph - ph * v / top;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet', class: 'adm-svg', role: 'img',
    'aria-label': T3('График посещений по дням', 'Visits per day chart', 'Kunlar böyiça taşrif grafigi') });
  for (let k = 0; k <= 4; k++) {
    const v = top * k / 4, y = Y(v);
    svg.append(svgEl('line', { x1: pl, x2: W - pr, y1: y, y2: y, class: 'g-grid' }));
    const tx_ = svgEl('text', { x: pl - 6, y: y + 4, 'text-anchor': 'end', class: 'g-txt' }); tx_.textContent = String(Math.round(v) === v ? v : v.toFixed(1)); svg.append(tx_);
  }
  const labels = Math.min(n, W < 520 ? 4 : 7);
  for (let k = 0; k < labels; k++) {
    const i = labels === 1 ? 0 : Math.round((n - 1) * k / (labels - 1));
    const t_ = svgEl('text', { x: X(i), y: H - 8, 'text-anchor': k === 0 ? 'start' : k === labels - 1 ? 'end' : 'middle', class: 'g-txt' });
    t_.textContent = fmtDay(days[i].day); svg.append(t_);
  }
  const line = key => days.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x[key]).toFixed(1)}`).join(' ');
  svg.append(svgEl('path', { d: `${line('views')} L${X(n - 1).toFixed(1)} ${Y(0)} L${X(0).toFixed(1)} ${Y(0)} Z`, class: 'g-area' }));
  svg.append(svgEl('path', { d: line('views'), class: 'g-line-v' }));
  svg.append(svgEl('path', { d: line('visitors'), class: 'g-line-u' }));
  const cur = svgEl('line', { y1: pt, y2: pt + ph, class: 'g-cur', visibility: 'hidden' });
  const dv = svgEl('circle', { r: 4, class: 'g-dot-v', visibility: 'hidden' });
  const du = svgEl('circle', { r: 4, class: 'g-dot-u', visibility: 'hidden' });
  svg.append(cur, dv, du);
  const tip = h('div', { class: 'adm-tip', hidden: true });
  const hit = svgEl('rect', { x: pl, y: pt, width: pw, height: ph, fill: 'transparent', class: 'g-hit' });
  const at = e => {
    const rc = svg.getBoundingClientRect();
    const px = (e.clientX - rc.left) * (W / rc.width);
    const i = Math.max(0, Math.min(n - 1, Math.round((px - pl) / pw * (n - 1))));
    const x = X(i), d = days[i];
    cur.setAttribute('x1', x); cur.setAttribute('x2', x); cur.setAttribute('visibility', 'visible');
    dv.setAttribute('cx', x); dv.setAttribute('cy', Y(d.views)); dv.setAttribute('visibility', 'visible');
    du.setAttribute('cx', x); du.setAttribute('cy', Y(d.visitors)); du.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('b', { text: fmtDay(d.day) }),
      h('span', { text: T3('Просмотры: ', 'Views: ', 'Körişlar: ') + num(d.views) }),
      h('span', { text: T3('Посетители: ', 'Visitors: ', 'Taşrifçilar: ') + num(d.visitors) }));
    tip.hidden = false;
    const tw = tip.offsetWidth;
    const cw = box.getBoundingClientRect().width;   // фактическая ширина контейнера
    tip.style.left = Math.max(0, Math.min(cw - tw, x * (rc.width / W) - tw / 2)) + 'px';
  };
  hit.addEventListener('pointermove', at);
  hit.addEventListener('pointerdown', at);
  hit.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); dv.setAttribute('visibility', 'hidden'); du.setAttribute('visibility', 'hidden'); } });
  svg.append(hit);
  box.append(svg, tip);
}

// ---------- пагинация ----------
function pager(total, offset, go) {
  if (total <= PAGE) return document.createDocumentFragment();
  const to = Math.min(total, offset + PAGE);
  return h('div', { class: 'adm-pager' },
    h('button', { type: 'button', class: 'btn btn-ghost', disabled: offset <= 0, onclick: () => go(Math.max(0, offset - PAGE)), text: '←' }),
    h('span', { text: `${num(offset + 1)}–${num(to)} / ${num(total)}` }),
    h('button', { type: 'button', class: 'btn btn-ghost', disabled: to >= total, onclick: () => go(offset + PAGE), text: '→' }));
}
const table = (head, rows, cls) => h('div', { class: 'adm-scroll' }, h('table', { class: 'adm-table ' + (cls || '') },
  h('thead', {}, h('tr', {}, head.map(x => h('th', { text: x })))), h('tbody', {}, rows)));

// ---------- аккаунты ----------
let searchTimer = 0;
async function showUsers(keepFocus) {
  ++seq;
  const U = S.users;
  const input = h('input', { class: 'input', type: 'search', value: U.q, maxlength: 100, autocomplete: 'off',
    placeholder: T3('Поиск по имени или email', 'Search by name or email', 'Ism yoki email böyiça qidiriş'),
    'aria-label': T3('Поиск', 'Search', 'Qidiruv') });
  input.value = U.q;
  input.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { U.q = input.value.trim(); U.offset = 0; loadUsers(); }, 350);
  });
  const list = h('div', {}, loading());
  shell(h('div', {}, h('div', { class: 'adm-search' }, input), list));
  if (keepFocus) input.focus();
  U.list = list; U.input = input;
  await loadUsers();
}
async function loadUsers() {
  const my = ++seq, U = S.users, list = U.list;
  const qs = new URLSearchParams({ limit: PAGE, offset: U.offset });
  if (U.q) qs.set('q', U.q);
  const r = await api('/api/admin/users?' + qs).catch(() => ({ ok: false, status: 0, data: {} }));
  if (my !== seq || S.tab !== 'users' || S.detail) return;
  if (!guard(r)) return;
  if (!r.ok) { list.replaceChildren(failed()); return; }
  U.data = r.data;
  if (!r.data.users.length) { list.replaceChildren(h('p', { class: 'adm-note', text: T3('Никого не нашлось', 'Nobody found', 'Heç kim topilmadi') })); return; }
  const rows = r.data.users.map(u => {
    const tr = h('tr', { class: 'adm-click', tabindex: 0, onclick: () => openUser(u.id),
      onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openUser(u.id); } } },
      h('td', { text: u.name }), h('td', { text: u.email }), h('td', { text: fmtD(u.created_at) }), h('td', { text: fmtDT(u.last_seen) }),
      h('td', { class: 'n', text: num(u.results) }), h('td', { text: u.last_field ? fieldName(u.last_field) : '—' }),
      h('td', { class: 'n', text: num(u.favorites) }), h('td', { class: 'n', text: num(u.calcs) }), h('td', { class: 'n', text: num(u.leads) }));
    return tr;
  });
  list.replaceChildren(
    h('p', { class: 'adm-note', text: T3('Всего аккаунтов: ', 'Total accounts: ', 'Jami hisoblar: ') + num(r.data.total) }),
    table([T3('Имя', 'Name', 'Ism'), 'Email', T3('Регистрация', 'Registered', 'Röyxatdan ötgan'), T3('Был(а) на сайте', 'Last seen', 'Oxirgi taşrif'),
      T3('Тестов', 'Tests', 'Testlar'), T3('Направление', 'Field', 'Yönaliş'), '♥', T3('Расчётов', 'Calcs', 'Hisoblar'), T3('Заявок', 'Leads', 'Arizalar')], rows, 'adm-wide'),
    pager(r.data.total, r.data.offset, o => { U.offset = o; loadUsers(); }));
}
async function openUser(id) {
  S.detail = { id, data: null };
  showDetail();
}
async function showDetail() {
  const my = ++seq, id = S.detail.id;
  const body = h('div', {}, loading());
  shell(h('div', {}, h('button', { type: 'button', class: 'btn btn-ghost adm-back', text: '← ' + T3('Все аккаунты', 'All accounts', 'Barça hisoblar'),
    onclick: () => { S.detail = null; showUsers(); } }), body));
  const r = await api('/api/admin/users/' + id).catch(() => ({ ok: false, status: 0, data: {} }));
  if (my !== seq || !S.detail) return;
  if (!guard(r)) return;
  if (!r.ok) { body.replaceChildren(failed()); return; }
  const d = r.data, u = d.user;
  const empty = () => h('p', { class: 'adm-note', text: '—' });
  const sec = (title, count, content) => h('div', { class: 'adm-sec' }, h('h2', { text: `${title} (${num(count)})` }), content);
  body.replaceChildren(
    h('div', { class: 'adm-sec' },
      h('h2', { text: u.name }),
      h('p', { class: 'adm-note' }, u.email, ' · ', T3('регистрация: ', 'registered: ', 'röyxatdan ötgan: '), fmtDT(u.created_at))),
    sec(T3('Результаты теста', 'Test results', 'Test natijalari'), d.results.length, d.results.length
      ? table([T3('Дата', 'Date', 'Sana'), T3('Тест', 'Test', 'Test'), T3('Направление', 'Field', 'Yönaliş')],
        d.results.map(x => h('tr', {}, h('td', { text: fmtDT(x.created_at) }), h('td', { text: catTitle(x.category) || x.category }), h('td', { text: x.field ? fieldName(x.field) : '—' })))) : empty()),
    sec(T3('Избранные вузы', 'Saved universities', 'Saralangan oliygohlar'), d.favorites.length, d.favorites.length
      ? table([T3('Вуз', 'University', 'Oliygoh'), T3('Страна', 'Country', 'Davlat'), T3('Дата', 'Date', 'Sana')],
        d.favorites.map(x => h('tr', {}, h('td', { text: x.name }), h('td', { text: placeName(x.place) }), h('td', { text: fmtD(x.created_at) })))) : empty()),
    sec(T3('Расчёты', 'Calculations', 'Hisob-kitoblar'), d.calcs.length, d.calcs.length
      ? table([T3('Дата', 'Date', 'Sana'), T3('Калькулятор', 'Calculator', 'Kalkulyator')],
        d.calcs.map(x => h('tr', {}, h('td', { text: fmtDT(x.created_at) }), h('td', { text: kindName(x.kind) })))) : empty()),
    sec(T3('Заявки', 'Leads', 'Arizalar'), d.leads.length, d.leads.length
      ? table([T3('Дата', 'Date', 'Sana'), T3('Курс', 'Course', 'Kurs'), T3('Центр', 'Center', 'Markaz'), T3('Телефон', 'Phone', 'Telefon'), T3('Статус', 'Status', 'Holat')],
        d.leads.map(x => h('tr', {}, h('td', { text: fmtDT(x.created_at) }), h('td', { text: x.course_title }), h('td', { text: x.center_name }),
          h('td', { text: x.phone }), h('td', { text: statusName(x.status) })))) : empty()),
    sec(T3('Заказы', 'Orders', 'Buyurtmalar'), (d.orders || []).length, (d.orders || []).length
      ? table([T3('Дата', 'Date', 'Sana'), T3('Код', 'Code', 'Kod'), T3('Способ', 'Method', 'Usul'), T3('Сумма', 'Amount', 'Summa'), T3('Статус', 'Status', 'Holat')],
        d.orders.map(x => h('tr', {}, h('td', { text: fmtDT(x.created_at) }), h('td', { text: x.code }), h('td', { text: methodName(x.method) }),
          h('td', { text: orderSum(x) }), h('td', { text: orderStatusName(x.status) })))) : empty()),
    sec(T3('Дорожные карты', 'Roadmaps', 'Yöl xaritalari'), (d.roadmaps || []).length, (d.roadmaps || []).length
      ? table([T3('Дата', 'Date', 'Sana'), T3('Направление', 'Field', 'Yönaliş'), T3('Степень', 'Degree', 'Daraja'), T3('Страны', 'Countries', 'Davlatlar')],
        d.roadmaps.map(x => h('tr', {}, h('td', { text: fmtDT(x.created_at) }), h('td', { text: x.field ? fieldName(x.field) : '—' }),
          h('td', { text: x.degree === 'master' ? T3('Магистратура', 'Master’s', 'Magistratura') : x.degree === 'bachelor' ? T3('Бакалавриат', 'Bachelor’s', 'Bakalavriat') : '—' }),
          h('td', {}, (x.countries || []).map(placeName).join(', ') || '—', x.refunded ? h('span', { class: 'chip adm-chip-refunded adm-refchip', text: T3('возврат', 'refunded', 'qaytarilgan') }) : null)))) : empty()),
    sec(T3('Последние посещения', 'Recent visits', 'Oxirgi taşriflar'), d.visits.length, d.visits.length
      ? table([T3('Время', 'Time', 'Vaqt'), T3('Страница', 'Page', 'Sahifa'), T3('Устройство', 'Device', 'Qurilma')],
        d.visits.map(x => h('tr', {}, h('td', { text: fmtDT(x.ts) }), h('td', { text: x.path }), h('td', { text: deviceName(x.device) })))) : empty()));
}

// ---------- заявки ----------
async function showLeads() {
  const L_ = S.leads;
  const sel = h('select', { class: 'select', 'aria-label': T3('Фильтр по статусу', 'Filter by status', 'Holat böyiça filtr') },
    h('option', { value: '', text: T3('Все статусы', 'All statuses', 'Barça holatlar') }),
    STATUSES.map(s => h('option', { value: s, text: statusName(s) })));
  sel.value = L_.status;
  sel.addEventListener('change', () => { L_.status = sel.value; L_.offset = 0; showLeads(); });
  const csv = h('a', { class: 'btn btn-ghost', href: '/api/admin/leads.csv' + (L_.status ? '?status=' + L_.status : ''), download: 'noventis-leads.csv',
    text: T3('Скачать CSV', 'Download CSV', 'CSV yuklab oliş') });
  const list = h('div', {}, loading());
  shell(h('div', {}, h('div', { class: 'adm-search' }, sel, csv), list));
  const my = ++seq;
  const qs = new URLSearchParams({ limit: PAGE, offset: L_.offset });
  if (L_.status) qs.set('status', L_.status);
  const r = await api('/api/admin/leads?' + qs).catch(() => ({ ok: false, status: 0, data: {} }));
  if (my !== seq || S.tab !== 'leads') return;
  if (!guard(r)) return;
  if (!r.ok) { list.replaceChildren(failed()); return; }
  const rows = r.data.leads.map(x => {
    const st = h('select', { class: 'select adm-st st-' + x.status, 'aria-label': T3('Статус заявки', 'Lead status', 'Ariza holati') }, STATUSES.map(s => h('option', { value: s, text: statusName(s) })));
    st.value = x.status;
    st.addEventListener('change', async () => {
      const prev = x.status, next = st.value;
      st.disabled = true;
      const pr = await api('/api/admin/leads/' + x.id, { method: 'PATCH', body: { status: next } }).catch(() => ({ ok: false }));
      st.disabled = false;
      if (pr.ok) { x.status = next; st.className = 'select adm-st st-' + next; toast(T3('Статус сохранён', 'Status saved', 'Holat saqlandi')); }
      else { st.value = prev; toast(T3('Не удалось сохранить статус', 'Could not save status', 'Holatni saqlab bölmadi')); }
    });
    return h('tr', {}, h('td', { text: fmtDT(x.created_at) }), h('td', { text: x.name }), h('td', { text: x.phone }), h('td', { text: x.city }),
      h('td', {}, x.course_title, x.is_demo ? h('span', { class: 'chip adm-demo', text: T3('пример', 'sample', 'namuna') }) : null,
        x.legacy === true ? h('span', { class: 'chip', title: T3('Курса уже нет в каталоге', 'This course is no longer in the catalogue', 'Bu kurs endi katalogda yöq'), text: T3('устаревшая', 'outdated', 'eskirgan') }) : null,
        h('small', { class: 'adm-sub', text: x.center_name })),
      h('td', { text: x.field ? fieldName(x.field) : '—' }), h('td', {}, st));
  });
  list.replaceChildren(
    h('p', { class: 'adm-note', text: T3('Всего заявок: ', 'Total leads: ', 'Jami arizalar: ') + num(r.data.total) }),
    rows.length ? table([T3('Дата', 'Date', 'Sana'), T3('Имя', 'Name', 'Ism'), T3('Телефон', 'Phone', 'Telefon'), T3('Город', 'City', 'Şahar'),
      T3('Курс', 'Course', 'Kurs'), T3('Направление', 'Field', 'Yönaliş'), T3('Статус', 'Status', 'Holat')], rows, 'adm-wide')
      : h('p', { class: 'adm-note', text: T3('Заявок нет', 'No leads', 'Arizalar yöq') }),
    pager(r.data.total, r.data.offset, o => { L_.offset = o; showLeads(); }));
}

// ---------- заказы «Дорожной карты» ----------
async function showOrders() {
  const O = S.orders;
  const sel = h('select', { class: 'select', 'aria-label': T3('Фильтр по статусу', 'Filter by status', 'Holat böyiça filtr') },
    h('option', { value: '', text: T3('Все статусы', 'All statuses', 'Barça holatlar') }),
    ORDER_STATUSES.map(s => h('option', { value: s, text: orderStatusName(s) })));
  sel.value = O.status;
  sel.addEventListener('change', () => { O.status = sel.value; O.offset = 0; showOrders(); });
  const refresh = h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Обновить', 'Refresh', 'Yangilaş'), onclick: () => showOrders() });
  const list = h('div', { class: 'adm-orders' }, loading());
  shell(h('div', {}, h('div', { class: 'adm-search' }, sel, refresh), list));
  const my = ++seq;
  const qs = new URLSearchParams({ limit: PAGE, offset: O.offset });
  if (O.status) qs.set('status', O.status);
  const r = await api('/api/admin/orders?' + qs).catch(() => ({ ok: false, status: 0, data: {} }));
  if (my !== seq || S.tab !== 'orders') return;
  if (!guard(r)) return;
  if (!r.ok) { list.replaceChildren(failed()); return; }
  const rows = r.data.orders.map(o => {
    const act = h('div', { class: 'adm-oact' });
    const stCell = h('td', {});
    const draw = () => {
      act.replaceChildren();
      stCell.replaceChildren(h('span', { class: 'chip adm-chip-' + o.status, text: orderStatusName(o.status) }));
      // платежи Click, с которыми нужно разобраться в кабинете Click: вернуть деньги или проверить, списались ли они
      (o.click || []).forEach(c => {
        const due = c.status === 'refund_due';
        const note = h('p', { class: 'adm-note', style: 'margin:8px 0;white-space:normal;max-width:260px', text: due
          ? T3(`Деньги списаны, но заказ ими не оплачен. Верните платёж Click № ${c.trans}`, `Money was charged but not used for the order. Refund Click payment No. ${c.trans}`, `Pul yeçilgan, lekin buyurtma uçun işlatilmagan. Click tölovini qaytaring: № ${c.trans}`)
          : T3(`Платёж Click № ${c.trans} завис. Проверьте в кабинете Click, списались ли деньги`, `Click payment No. ${c.trans} is stuck. Check in the Click account whether the money was charged`, `Click tölovi № ${c.trans} töxtab qoldi. Pul yeçilganini Click kabinetida tekşiring`) });
        stCell.append(note);
        if (!due) return;
        const b = h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Деньги возвращены', 'Money refunded', 'Pul qaytarildi'), onclick: async () => {
          b.disabled = true;
          const cr = await api('/api/admin/click/' + c.id + '/refunded', { method: 'POST' }).catch(() => ({ ok: false }));
          if (!cr.ok) { b.disabled = false; toast(T3('Не удалось сохранить', 'Could not save', 'Saqlab bölmadi')); return; }
          o.click = o.click.filter(x => x !== c);
          toast(T3('Сохранено', 'Saved', 'Saqlandi'));
          draw();
        } });
        stCell.append(b);
      });
      if (o.status === 'pending' || o.status === 'cancelled') act.append(h('button', { type: 'button', class: 'btn btn-gold', text: T3('Оплачен', 'Mark paid', 'Tölangan'), onclick: () => ask1('paid') }));
      if (o.status === 'pending') act.append(h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Отменить', 'Cancel', 'Bekor qiliş'), onclick: () => ask1('cancelled') }));
      if (o.status === 'paid') act.append(h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Возврат', 'Refund', 'Qaytariş'), onclick: () => ask1('refunded') }));
    };
    // своё подтверждение внутри строки (без alert/confirm браузера)
    const ask1 = status => {
      const msg = status === 'paid'
        ? T3(`Подтвердить оплату ${o.code} (${orderSum(o)})?`, `Confirm payment ${o.code} (${orderSum(o)})?`, `${o.code} (${orderSum(o)}) tölovini tasdiqlaysizmi?`)
        : status === 'refunded'
          ? T3(`Отметить возврат по заказу ${o.code} (${orderSum(o)})? Деньги верните через Click вручную; готовая карта останется у клиента.`, `Mark order ${o.code} (${orderSum(o)}) as refunded? Return the money via Click manually; a finished map stays with the client.`, `${o.code} (${orderSum(o)}) buyurtmasini qaytarilgan deb belgilaysizmi? Pulni Click orqali qölda qaytaring; tayyor xarita mijozda qoladi.`)
          : T3(`Отменить заказ ${o.code}?`, `Cancel order ${o.code}?`, `${o.code} buyurtmasini bekor qilasizmi?`);
      act.replaceChildren(h('div', { class: 'adm-confirm', role: 'alertdialog' }, h('span', { text: msg }),
        h('button', { type: 'button', class: 'btn btn-gold', text: T3('Да', 'Yes', 'Ha'), onclick: async () => {
          act.querySelectorAll('button').forEach(b => { b.disabled = true; });
          const pr = await api('/api/admin/orders/' + o.id, { method: 'PATCH', body: { status } }).catch(() => ({ ok: false, status: 0, data: {} }));
          if (pr.ok) { o.status = status; if (status === 'paid') o.paid_at = new Date().toISOString().slice(0, 19).replace('T', ' '); toast(T3('Сохранено', 'Saved', 'Saqlandi')); }
          else if (pr.status === 409) { toast(T3('Статус уже изменился — обновляю', 'Status already changed — refreshing', 'Holat allaqaçon özgargan — yangilanmoqda')); showOrders(); return; }
          else toast(T3('Не удалось сохранить', 'Could not save', 'Saqlab bölmadi'));
          draw();
        } }),
        h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Нет', 'No', 'Yöq'), onclick: draw })));
      const y = act.querySelector('button'); if (y) y.focus();
    };
    draw();
    return h('tr', {}, h('td', { text: fmtDT(o.created_at) }), h('td', { text: o.code }), h('td', { text: o.email }), h('td', { text: o.user_name }),
      h('td', { text: methodName(o.method) }), h('td', { text: orderSum(o) }), stCell, h('td', { text: o.paid_at ? fmtDT(o.paid_at) : '—' }),
      h('td', { text: o.used_at ? fmtDT(o.used_at) : '—' }), h('td', {}, act));
  });
  list.replaceChildren(
    h('p', { class: 'adm-note', text: T3('Всего заказов: ', 'Total orders: ', 'Jami buyurtmalar: ') + num(r.data.total) }),
    rows.length ? table([T3('Создан', 'Created', 'Yaratilgan'), T3('Код', 'Code', 'Kod'), 'Email', T3('Имя', 'Name', 'Ism'), T3('Способ', 'Method', 'Usul'),
      T3('Сумма', 'Amount', 'Summa'), T3('Статус', 'Status', 'Holat'), T3('Оплачен', 'Paid', 'Tölangan'), T3('Использован', 'Used', 'Işlatilgan'), T3('Действие', 'Action', 'Amal')], rows, 'adm-wide adm-ord')
      : h('p', { class: 'adm-note', text: T3('Заказов нет', 'No orders', 'Buyurtmalar yöq') }),
    pager(r.data.total, r.data.offset, o => { O.offset = o; showOrders(); }));
}

// ---------- центры: входы в кабинет и статистика ----------
// Список центров берём из start-data.js (грузим только при открытии этой вкладки, чтобы не утяжелять остальные).
const loadJs = src => new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error(src)); document.head.appendChild(s); });
let catalogLoad = null;
function loadCatalog() {
  if (window.START) return Promise.resolve();
  if (!catalogLoad) catalogLoad = loadJs('/js/abroad.js').then(() => loadJs('/js/unis-data.js')).then(() => loadJs('/js/start-data.js')).catch(e => { catalogLoad = null; throw e; });
  return catalogLoad;
}
const centerName = id => { const c = window.START && START.CENTERS.find(x => x.id === id); return c ? tx(c.name) : id; };
const CH_ORDER = ['phone', 'instagram', 'telegram', 'website'];
const chLabel = c => ({ phone: T3('Звонок', 'Phone', 'Qönğiroq'), instagram: 'Instagram', telegram: 'Telegram', website: T3('Сайт', 'Website', 'Sayt') })[c] || c;
const ACCESS_ERR = {
  center_invalid: () => T3('Такого центра нет в каталоге', 'No such centre in the catalogue', 'Katalogda bunday markaz yöq'),
  email_invalid: () => T3('Неверный email', 'Invalid email', 'Email notöğri'),
  password_short: () => T3('Пароль — от 8 символов (или оставь пустым — создадим сами)', 'Password: 8+ characters (or leave empty to generate one)', 'Parol — 8 belgidan (yoki böş qoldiring — özimiz yaratamiz)'),
  email_taken: () => T3('Этот email уже есть у другого входа', 'This email is already used by another login', 'Bu email boşqa kirişda bor'),
  too_many: () => T3('У центра уже 5 входов — удали лишний', 'This centre already has 5 logins — delete one', 'Markazda allaqaçon 5 ta kiriş bor — keraksizini öçiring'),
};
const accessErr = r => (r.data && ACCESS_ERR[r.data.error] ? ACCESS_ERR[r.data.error]() : T3('Не удалось сохранить. Попробуй ещё раз.', 'Could not save. Try again.', 'Saqlab bölmadi. Qayta urinib köring.'));

// пароль показывается один раз: крупно, с кнопкой «Скопировать»
function secretBox(title, email, password) {
  const copy = h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Скопировать пароль', 'Copy password', 'Parolni nusxalaş'),
    onclick: async () => { try { await navigator.clipboard.writeText(password); toast(T3('Пароль скопирован', 'Password copied', 'Parol nusxalandi')); } catch { toast(T3('Выдели пароль и скопируй вручную', 'Select the password and copy by hand', 'Parolni belgilab, qölda nusxalang')); } } });
  return h('div', { class: 'adm-secret', role: 'status' },
    h('b', { text: title }),
    email ? h('p', {}, T3('Email: ', 'Email: ', 'Email: '), h('code', { text: email })) : null,
    h('p', {}, T3('Пароль: ', 'Password: ', 'Parol: '), h('code', { class: 'adm-pw', text: password })),
    h('p', { class: 'adm-note', text: T3('Пароль виден только сейчас — сохрани его и передай центру. Вход: ', 'The password is shown only now — save it and pass it to the centre. Login page: ', 'Parol faqat hozir körinadi — uni saqlab, markazga bering. Kiriş sahifasi: ') + location.origin + '/center' }),
    copy);
}

async function showCenters() {
  const my = ++seq;
  const body = h('div', {}, loading());
  shell(body);
  try { await loadCatalog(); } catch { if (my === seq && S.tab === 'centers') body.replaceChildren(failed()); return; }
  const [ra, rs] = await Promise.all([api('/api/admin/center-access').catch(() => ({ ok: false, status: 0, data: {} })),
    api('/api/admin/center-stats?days=' + S.days).catch(() => ({ ok: false, status: 0, data: {} }))]);
  // правки центров: нет маршрута или ошибка — просто не показываем блок
  const re = await api('/api/admin/center-edits').catch(() => ({ ok: false, status: 0, data: {} }));
  if (my !== seq || S.tab !== 'centers') return;
  if (!guard(ra)) return;
  if (!ra.ok || !rs.ok) { body.replaceChildren(failed()); return; }
  const list = re.ok && re.data ? (Array.isArray(re.data) ? re.data : Array.isArray(re.data.edits) ? re.data.edits : null) : null;
  S.centerEdits = list;
  drawCenters(body, ra.data.access || [], rs.data.centers || []);
}

// правки, которые центры внесли сами (GET /api/admin/center-edits): [{center_id, center_name, course_id|null, data, updated_at}]
const EDIT_KEY = k => ({ phones: T3('телефоны', 'phones', 'telefonlar'), instagram: 'Instagram', telegram: 'Telegram', website: T3('сайт', 'website', 'sayt'), address: T3('адрес', 'address', 'manzil'),
  title: T3('название', 'title', 'nomi'), duration: T3('длительность', 'duration', 'davomiyligi'), priceUzs: T3('цена от', 'price from', 'narx (dan)'), priceUzsMax: T3('цена до', 'price up to', 'narx (gaça)'),
  pricePer: T3('цена за', 'price per', 'narx nima uçun'), priceNote: T3('пояснение к цене', 'price note', 'narx izohi'), format: T3('формат', 'format', 'format'), hidden: T3('скрыт', 'hidden', 'yaşirin') })[k] || k;
function editVal(v) {
  if (v === null || v === undefined || v === '') return '—';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return tx(v) || '—';
  if (typeof v === 'boolean') return v ? T3('да', 'yes', 'ha') : T3('нет', 'no', 'yöq');
  const s = String(v);
  return s.length > 80 ? s.slice(0, 77) + '…' : s;
}
function editsBlock(list) {
  if (!Array.isArray(list)) return null;   // маршрута нет — блок не показываем
  const rows = list.map(e => {
    let d = e && e.data;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = null; } }
    d = d && typeof d === 'object' ? d : {};
    const course = e.course_id ? (window.START && START.COURSES.find(c => c.id === e.course_id)) : null;
    const what = e.course_id ? (course ? tx(course.title) : e.course_id) : T3('Контакты центра', 'Centre contacts', 'Markaz aloqa maʼlumotlari');
    return h('tr', {}, h('td', { text: e.center_name || centerName(e.center_id) }), h('td', { text: what }),
      h('td', { text: Object.entries(d).filter(([k]) => k !== 'phone').map(([k, v]) => `${EDIT_KEY(k)}: ${editVal(v)}`).join('; ') || '—' }),
      h('td', { text: e.updated_at ? fmtDT(e.updated_at) : '—' }));
  });
  return h('div', { class: 'adm-sec' }, h('h2', { text: `${T3('Правки центров', 'Centre edits', 'Markaz tahrirlari')} (${num(rows.length)})` }),
    rows.length ? h('div', { class: 'adm-scroll' }, h('table', { class: 'adm-table adm-wide' },
      h('thead', {}, h('tr', {}, [T3('Центр', 'Centre', 'Markaz'), T3('Что правили', 'What was edited', 'Nima tahrirlandi'), T3('Изменено', 'Changed', 'Özgargan'), T3('Когда', 'When', 'Qaçon')].map(x => h('th', { text: x })))),
      h('tbody', {}, rows))) : h('p', { class: 'adm-note', text: T3('Центры пока ничего не правили', 'Centres have not edited anything yet', 'Markazlar hozirça heç narsani tahrirlamagan') }));
}

function drawCenters(body, access, stats) {
  const secretSlot = h('div', {});
  const pick = h('select', { class: 'select', name: 'center', 'aria-label': T3('Центр', 'Centre', 'Markaz') },
    START.CENTERS.map(c => h('option', { value: c.id, text: tx(c.name) })));
  const email = h('input', { class: 'input', name: 'email', type: 'email', maxlength: 254, required: true, autocomplete: 'off', placeholder: 'email' });
  const pw = h('input', { class: 'input', name: 'password', type: 'text', maxlength: 200, autocomplete: 'off', placeholder: T3('Пароль (пусто — создадим сами)', 'Password (empty — we generate one)', 'Parol (böş — özimiz yaratamiz)') });
  const err = h('p', { class: 'adm-note adm-err', role: 'alert' });
  const form = h('form', { class: 'adm-search adm-form', novalidate: true,
    onsubmit: async e => {
      e.preventDefault();
      err.textContent = '';
      const btn = e.target.querySelector('[type=submit]');
      btn.disabled = true;
      const r = await api('/api/admin/center-access', { method: 'POST', body: { center_id: pick.value, email: email.value.trim(), password: pw.value } }).catch(() => ({ ok: false, status: 0, data: {} }));
      btn.disabled = false;
      if (!guard(r)) return;
      if (!r.ok) { err.textContent = accessErr(r); return; }
      secretSlot.replaceChildren(secretBox(T3('Вход создан: ', 'Login created: ', 'Kiriş yaratildi: ') + centerName(r.data.center_id), r.data.email, r.data.password));
      email.value = pw.value = '';
      refreshCenters(access, stats, body, secretSlot);
    } },
    pick, email, pw, h('button', { type: 'submit', class: 'btn btn-gold', text: T3('Выдать вход', 'Create login', 'Kiriş beriş') }));

  const accRows = access.map(a => {
    const act = h('div', { class: 'adm-oact' },
      h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Сбросить пароль', 'Reset password', 'Parolni tiklaş'),
        onclick: async () => {
          const v = await ask(T3('Сбросить пароль?', 'Reset the password?', 'Parol tiklansinmi?'), T3(`Для ${a.email} будет создан новый пароль, старые сессии закроются.`, `A new password will be created for ${a.email}; old sessions will be closed.`, `${a.email} uçun yangi parol yaratiladi, eski seanslar yopiladi.`),
            [{ v: 'yes', label: T3('Сбросить', 'Reset', 'Tiklaş'), gold: true }, { v: null, label: t('cancel') }]);
          if (v !== 'yes') return;
          const r = await api('/api/admin/center-access/' + a.id + '/reset', { method: 'POST' }).catch(() => ({ ok: false, status: 0, data: {} }));
          if (!guard(r)) return;
          if (!r.ok) return toast(T3('Не удалось сбросить пароль', 'Could not reset the password', 'Parolni tiklab bölmadi'));
          secretSlot.replaceChildren(secretBox(T3('Новый пароль: ', 'New password: ', 'Yangi parol: ') + (a.center_name || centerName(a.center_id)), a.email, r.data.password));
          secretSlot.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } }),
      h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Удалить', 'Delete', 'Öçiriş'),
        onclick: async () => {
          const v = await ask(T3('Удалить вход?', 'Delete this login?', 'Kiriş öçirilsinmi?'), T3(`Вход ${a.email} исчезнет, его сессии закроются. Статистика центра останется.`, `The login ${a.email} will be removed and its sessions closed. The centre’s statistics stay.`, `${a.email} kirişi öçadi, seanslari yopiladi. Markaz statistikasi qoladi.`),
            [{ v: 'yes', label: T3('Удалить', 'Delete', 'Öçiriş'), gold: true }, { v: null, label: t('cancel') }]);
          if (v !== 'yes') return;
          const r = await api('/api/admin/center-access/' + a.id, { method: 'DELETE' }).catch(() => ({ ok: false, status: 0, data: {} }));
          if (!guard(r)) return;
          if (!r.ok) return toast(T3('Не удалось удалить', 'Could not delete', 'Öçirib bölmadi'));
          toast(T3('Вход удалён', 'Login deleted', 'Kiriş öçirildi'));
          showCenters();
        } }));
    return h('tr', {}, h('td', { text: a.center_name || centerName(a.center_id) }), h('td', { text: a.email }), h('td', { text: fmtDT(a.created_at) }),
      h('td', { text: a.last_login ? fmtDT(a.last_login) : T3('ещё не входил', 'never logged in', 'hali kirmagan') }), h('td', {}, act));
  });

  const periods = h('div', { class: 'chips-pick' }, [7, 30, 90].map(n =>
    h('button', { type: 'button', class: 'chip-btn' + (S.days === n ? ' on' : ''), text: T3(n + ' дн.', n + ' days', n + ' kun'), onclick: () => { S.days = n; showCenters(); } })));
  const stRows = stats.map(c => h('tr', {}, h('td', { text: c.center_name || centerName(c.center_id) }), h('td', { class: 'n', text: num(c.views) }), h('td', { class: 'n', text: num(c.contacts) }),
    ...CH_ORDER.map(k => h('td', { class: 'n', text: num((c.channels || {})[k] || 0) }))));

  body.replaceChildren(
    h('div', { class: 'adm-sec' }, h('h2', { text: T3('Выдать вход центру', 'Give a centre a login', 'Markazga kiriş beriş') }),
      h('p', { class: 'adm-note', text: T3('Центр заходит на /center со своим email и паролем: видит показы и клики, правит контакты и курсы. До 5 входов на центр.', 'The centre signs in at /center with its email and password: sees views and clicks, edits contacts and courses. Up to 5 logins per centre.', 'Markaz /center sahifasiga öz email va paroli bilan kiradi: köriş va bosişlarni köradi, aloqa va kurslarni tahrirlaydi. Har bir markazga 5 tagaça kiriş.') }),
      form, err, secretSlot),
    h('div', { class: 'adm-sec' }, h('h2', { text: `${T3('Входы центров', 'Centre logins', 'Markaz kirişlari')} (${num(access.length)})` }),
      accRows.length ? h('div', { class: 'adm-scroll' }, h('table', { class: 'adm-table adm-wide' },
        h('thead', {}, h('tr', {}, [T3('Центр', 'Centre', 'Markaz'), 'Email', T3('Создан', 'Created', 'Yaratilgan'), T3('Последний вход', 'Last login', 'Oxirgi kiriş'), T3('Действие', 'Action', 'Amal')].map(x => h('th', { text: x })))),
        h('tbody', {}, accRows))) : h('p', { class: 'adm-note', text: T3('Входов пока нет', 'No logins yet', 'Kirişlar hozirça yöq') })),
    editsBlock(S.centerEdits),
    h('div', { class: 'adm-sec' },
      h('div', { class: 'adm-row' }, h('h2', { text: T3('Статистика всех центров', 'Statistics for all centres', 'Barça markazlar statistikasi') }), periods),
      stRows.length ? h('div', { class: 'adm-scroll' }, h('table', { class: 'adm-table adm-wide' },
        h('thead', {}, h('tr', {}, [T3('Центр', 'Centre', 'Markaz'), T3('Показы', 'Views', 'Körişlar'), T3('Клики', 'Clicks', 'Bosişlar'), ...CH_ORDER.map(chLabel)].map(x => h('th', { text: x })))),
        h('tbody', {}, stRows))) : h('p', { class: 'adm-note', text: T3('За период показов и кликов пока нет', 'No views or clicks for the period yet', 'Davr uçun köriş va bosişlar hozirça yöq') })));
}
// после выдачи входа обновляем только список входов, не стирая показанный пароль
async function refreshCenters(access, stats, body, secretSlot) {
  const r = await api('/api/admin/center-access').catch(() => null);
  if (!r || !r.ok || S.tab !== 'centers') return;
  const keep = secretSlot.firstChild;
  drawCenters(body, r.data.access || [], stats);
  if (keep) body.querySelector('.adm-form').parentNode.lastChild.replaceChildren(keep);
}

// ---------- запуск ----------
document.addEventListener('langchange', () => {
  if (!ME_ADMIN) return;
  // обзор перерисовываем из уже загруженных данных, без запроса к серверу
  if (S.tab === 'overview' && S.stats) { const body = h('div', {}); shell(body); drawOverview(body); return; }
  show();
});
let rz = 0;
addEventListener('resize', () => {
  clearTimeout(rz);
  rz = setTimeout(() => { const b = document.querySelector('.adm-chart'); if (b && S.stats && S.tab === 'overview') drawChart(b, S.stats.days); }, 200);
});
document.addEventListener('DOMContentLoaded', async () => {
  app.replaceChildren(loading());
  await whenMe();
  if (!ME_ADMIN) return denied();
  show();
});
