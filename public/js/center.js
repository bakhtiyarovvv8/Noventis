// Кабинет учебного центра (/center). Вход выдаёт админ (раздел «Центры» в /admin). В меню сайта страницы нет — только прямая ссылка.
// Что видит центр: показы и клики по контактам (по дням, каналам, курсам), заявки и CSV, правка контактов и курсов, смена пароля.
// API: /api/center/* (cookie nv_center, ставит сервер). Все тексты из данных выводим через textContent (функция h), innerHTML для данных не используем.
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
const parseTs = s => (s ? new Date(String(s).replace(' ', 'T') + 'Z') : null);
const fmtDT = s => { const d = parseTs(s); return d && !isNaN(d) ? d.toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) : '—'; };
const fmtDay = day => new Date(day + 'T00:00:00Z').toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
const num = n => Number(n || 0).toLocaleString(locale());
const tr = v => (v && typeof v === 'object' ? (v[LANG] || v.ru || v.en || v.uz || '') : v || '');   // {ru,en,uz} с запасным языком

const CHANNELS = ['phone', 'instagram', 'telegram', 'website'];
const chName = c => ({ phone: T3('Звонок', 'Phone', 'Qoʻngʻiroq'), instagram: 'Instagram', telegram: 'Telegram', website: T3('Сайт', 'Website', 'Sayt') })[c] || c;
const STATUS = s => ({ new: T3('Новая', 'New', 'Yangi'), sent: T3('Передана', 'Sent', 'Yuborilgan'), done: T3('Выполнена', 'Done', 'Bajarilgan'), rejected: T3('Отклонена', 'Rejected', 'Rad etilgan') })[s] || s;

const S = { tab: 'stats', days: 30, me: null, stats: null, leads: { offset: 0 }, profile: null };
const PAGE = 50;
let seq = 0;

// сообщения об ошибках сервера
const ERRORS = {
  bad_credentials: () => T3('Неверный email или пароль', 'Wrong email or password', 'Email yoki parol notoʻgʻri'),
  too_many: () => t('err_too_many'),
  password_short: () => T3('Новый пароль — минимум 8 символов', 'The new password must be at least 8 characters', 'Yangi parol — kamida 8 belgi'),
  center_gone: () => T3('Этого центра больше нет в каталоге', 'This centre is no longer in the catalogue', 'Bu markaz endi katalogda yoʻq'),
};
function errText(r) {
  const e = r && r.data && r.data.error;
  if (ERRORS[e]) return ERRORS[e]();
  if (typeof e === 'string' && e.startsWith('bad_value:')) {
    const f = e.slice(10);
    const names = { phones: T3('телефоны (формат +998 90 123 45 67, до 5)', 'phones (format +998 90 123 45 67, up to 5)', 'telefonlar (+998 90 123 45 67 koʻrinishida, 5 tagacha)'),
      instagram: T3('ссылка Instagram (https://instagram.com/…)', 'Instagram link (https://instagram.com/…)', 'Instagram havolasi (https://instagram.com/…)'),
      telegram: T3('ссылка Telegram (https://t.me/…)', 'Telegram link (https://t.me/…)', 'Telegram havolasi (https://t.me/…)'),
      website: T3('адрес сайта (https://…)', 'website address (https://…)', 'sayt manzili (https://…)'),
      address: T3('адрес (до 300 символов)', 'address (up to 300 characters)', 'manzil (300 belgigacha)'),
      title: T3('название курса (до 120 символов)', 'course title (up to 120 characters)', 'kurs nomi (120 belgigacha)'),
      duration: T3('длительность (до 60 символов)', 'duration (up to 60 characters)', 'davomiyligi (60 belgigacha)'),
      priceUzs: T3('цена (целое число, сум)', 'price (whole number, UZS)', 'narx (butun son, soʻm)'),
      priceUzsMax: T3('верхняя цена (целое число, сум)', 'upper price (whole number, UZS)', 'yuqori narx (butun son, soʻm)'),
      priceNote: T3('пояснение к цене (до 200 символов)', 'price note (up to 200 characters)', 'narx izohi (200 belgigacha)') };
    return T3('Проверь поле: ', 'Check the field: ', 'Maydonni tekshiring: ') + (names[f] || f);
  }
  return t(r && r.status === 429 ? 'err_too_many' : 'err_server');
}
const call = (path, opts) => api(path, opts).catch(() => ({ ok: false, status: 0, data: {} }));

// ---------- вход ----------
function drawLogin(msg) {
  const email = h('input', { class: 'input', name: 'email', type: 'email', autocomplete: 'username', required: true, maxlength: 254 });
  const pass = h('input', { class: 'input', name: 'password', type: 'password', autocomplete: 'current-password', required: true, maxlength: 200 });
  const err = h('p', { class: 'st-err', role: 'alert', text: msg || '' });
  const btn = h('button', { type: 'submit', class: 'btn btn-gold', text: T3('Войти', 'Log in', 'Kirish') });
  const form = h('form', { class: 'adm-sec cc-login', novalidate: true,
    onsubmit: async e => {
      e.preventDefault();
      err.textContent = '';
      if (btn.disabled) return;
      btn.disabled = true;
      const r = await call('/api/center/login', { method: 'POST', body: { email: email.value.trim(), password: pass.value } });
      btn.disabled = false;
      if (!r.ok) { err.textContent = errText(r); return; }
      boot();
    } },
    h('h2', { text: T3('Вход для учебных центров', 'Sign in for learning centres', 'Oʻquv markazlari uchun kirish') }),
    h('p', { class: 'adm-note', text: T3('Доступ выдаёт Noventis. Нет входа — напишите нам.', 'Access is issued by Noventis. No login yet — write to us.', 'Kirish huquqini Noventis beradi. Kirish yoʻq boʻlsa — bizga yozing.') }),
    h('label', { class: 'calc-field' }, h('span', { text: 'Email' }), email),
    h('label', { class: 'calc-field' }, h('span', { text: T3('Пароль', 'Password', 'Parol') }), pass),
    err, h('div', { class: 'row' }, btn));
  app.replaceChildren(h('div', { class: 'page-head' }, h('span', { class: 'kicker', text: 'Noventis' }), h('h1', { text: T3('Кабинет центра', 'Centre dashboard', 'Markaz kabineti') })), form);
  email.focus();
}

// ---------- каркас ----------
const loading = () => h('p', { class: 'adm-note', text: T3('Загрузка…', 'Loading…', 'Yuklanmoqda…') });
const failed = () => h('p', { class: 'adm-note adm-err', text: T3('Не удалось загрузить данные. Попробуй ещё раз.', 'Could not load data. Try again.', 'Maʼlumotlarni yuklab boʻlmadi. Qayta urinib koʻring.') });
function shell(body) {
  const tabs = [['stats', T3('Статистика', 'Statistics', 'Statistika')], ['leads', T3('Заявки', 'Leads', 'Arizalar')], ['profile', T3('Контакты и курсы', 'Contacts and courses', 'Aloqa va kurslar')], ['password', T3('Пароль', 'Password', 'Parol')]];
  app.replaceChildren(
    h('div', { class: 'page-head' }, h('span', { class: 'kicker', text: S.me.email }),
      h('h1', { text: S.me.center.name }),
      h('p', {}, h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Выйти', 'Log out', 'Chiqish'), onclick: logoutCenter }))),
    h('div', { class: 'chips-pick adm-tabs', role: 'tablist' }, tabs.map(([id, name]) =>
      h('button', { type: 'button', role: 'tab', class: 'chip-btn' + (S.tab === id ? ' on' : ''), 'aria-selected': S.tab === id ? 'true' : 'false',
        text: name, onclick: () => { S.tab = id; show(); } }))),
    body);
}
async function logoutCenter() {
  await call('/api/center/logout', { method: 'POST' });
  S.me = null; drawLogin();
}
const guard = r => { if (r.status === 401) { S.me = null; drawLogin(T3('Сессия закончилась — войдите снова.', 'Your session has ended — log in again.', 'Seans tugadi — qaytadan kiring.')); return false; } return true; };
function show() {
  if (S.tab === 'stats') return showStats();
  if (S.tab === 'leads') return showLeads();
  if (S.tab === 'profile') return showProfile();
  return showPassword();
}

// ---------- статистика ----------
function card(label, value, sub) {
  return h('div', { class: 'adm-card' }, h('b', { text: value }), h('span', { text: label }), sub ? h('small', { text: sub }) : null);
}
function barList(rows, empty) {
  if (!rows.length) return h('p', { class: 'adm-note', text: empty });
  const max = Math.max(1, ...rows.map(r => r.n));
  return h('div', { class: 'adm-bars' }, rows.map(r => h('div', { class: 'adm-bar' },
    h('span', { class: 'adm-bar-l', text: r.label, title: r.label }),
    h('span', { class: 'adm-bar-t' }, h('i', { style: `width:${Math.max(2, Math.round(r.n / max * 100))}%` })),
    h('span', { class: 'adm-bar-n', text: num(r.n) }))));
}
async function showStats() {
  const my = ++seq;
  const body = h('div', {}, loading());
  shell(body);
  const r = await call('/api/center/stats?days=' + S.days);
  if (my !== seq || S.tab !== 'stats') return;
  if (!guard(r)) return;
  if (!r.ok) { body.replaceChildren(failed()); return; }
  S.stats = r.data;
  drawStats(body);
}
function drawStats(body) {
  const d = S.stats, tot = d.totals;
  const periods = h('div', { class: 'chips-pick' }, [7, 30, 90].map(n =>
    h('button', { type: 'button', class: 'chip-btn' + (S.days === n ? ' on' : ''), text: T3(n + ' дн.', n + ' days', n + ' kun'),
      onclick: () => { S.days = n; showStats(); } })));
  const chartBox = h('div', { class: 'adm-chart' });
  const chRows = CHANNELS.map(c => ({ label: chName(c), n: (d.channels && d.channels[c]) || 0 }));
  const ctr = tot.views ? Math.round(tot.contacts / tot.views * 1000) / 10 : 0;
  const courseRows = (d.courses || []).slice().sort((a, b) => b.views + b.contacts - a.views - a.contacts).map(c =>
    h('tr', {}, h('td', { text: c.title }), h('td', { class: 'n', text: num(c.views) }), h('td', { class: 'n', text: num(c.contacts) }),
      h('td', { text: CHANNELS.filter(k => c.channels && c.channels[k]).map(k => `${chName(k)} ${c.channels[k]}`).join(' · ') || '—' })));
  body.replaceChildren(
    codeBox(),
    h('div', { class: 'adm-row' }, h('h2', { text: T3('Показы и клики', 'Views and clicks', 'Koʻrishlar va bosishlar') }), periods),
    h('div', { class: 'adm-cards' },
      card(T3('Показы курсов', 'Course views', 'Kurs koʻrishlari'), num(tot.views), T3('карточка курса попала на экран', 'a course card was shown on screen', 'kurs kartochkasi ekranda koʻrsatildi')),
      card(T3('Клики по контактам', 'Contact clicks', 'Aloqa boʻyicha bosishlar'), num(tot.contacts), T3('звонок, Instagram, Telegram, сайт', 'phone, Instagram, Telegram, website', 'qoʻngʻiroq, Instagram, Telegram, sayt')),
      card(T3('Клики на 100 показов', 'Clicks per 100 views', '100 koʻrishga bosishlar'), String(ctr).replace('.', LANG === 'en' ? '.' : ',')),
      card(T3('Заявки (с нашей формы)', 'Leads (our form)', 'Arizalar (bizning forma)'), num(tot.leads), T3('запись через сайт — для центров-партнёров', 'website sign-up — for partner centres', 'sayt orqali yozilish — hamkor markazlar uchun'))),
    h('div', { class: 'adm-sec' },
      h('div', { class: 'adm-legend' },
        h('span', {}, h('i', { class: 'lg-v' }), T3('Показы', 'Views', 'Koʻrishlar')),
        h('span', {}, h('i', { class: 'lg-u' }), T3('Клики по контактам', 'Contact clicks', 'Aloqa boʻyicha bosishlar'))),
      chartBox,
      h('p', { class: 'adm-note adm-tz', text: T3('Время: Ташкент (', 'Time: Tashkent (', 'Vaqt: Toshkent (') + (d.tz || 'UTC+5') + ')' })),
    h('div', { class: 'adm-grid2' },
      h('div', { class: 'adm-sec' }, h('h2', { text: T3('Куда нажимают', 'What people click', 'Nimani bosishadi') }), barList(chRows, T3('Пока нет кликов', 'No clicks yet', 'Hozircha bosishlar yoʻq'))),
      h('div', { class: 'adm-sec' }, h('h2', { text: T3('Как читать', 'How to read it', 'Qanday oʻqish') }),
        h('p', { class: 'adm-note', text: T3('Показ — карточка вашего курса была на экране у человека, который подбирал вуз. Клик — он нажал «Позвонить», Instagram, Telegram или сайт. Повторные показы и клики одного человека за короткое время считаются один раз.', 'A view means your course card was on screen for someone choosing a university. A click means they tapped Call, Instagram, Telegram or the website. Repeat views and clicks by the same person within a short time are counted once.', 'Koʻrish — oliygoh tanlayotgan odamning ekranida kursingiz kartochkasi paydo boʻldi. Bosish — u «Qoʻngʻiroq», Instagram, Telegram yoki saytni bosdi. Bir odamning qisqa vaqtdagi takroriy koʻrish va bosishlari bir marta hisoblanadi.') }))),
    h('div', { class: 'adm-sec' }, h('h2', { text: T3('По курсам', 'By course', 'Kurslar boʻyicha') }),
      courseRows.length ? h('div', { class: 'adm-scroll' }, h('table', { class: 'adm-table' },
        h('thead', {}, h('tr', {}, [T3('Курс', 'Course', 'Kurs'), T3('Показы', 'Views', 'Koʻrishlar'), T3('Клики', 'Clicks', 'Bosishlar'), T3('Каналы', 'Channels', 'Kanallar')].map(x => h('th', { text: x })))),
        h('tbody', {}, courseRows))) : h('p', { class: 'adm-note', text: '—' })));
  drawChart(chartBox, d.byDay || []);
}

// проверка кода Noventis (NV-XXXXXX): клиент называет код — видно, нажимал ли он контакт вашего центра на нашем сайте
function codeBox() {
  const inp = h('input', { class: 'input', placeholder: 'NV-1A2B3C', maxlength: '9', autocomplete: 'off', 'aria-label': T3('Код Noventis', 'Noventis code', 'Noventis kodi') });
  const msg = formMsg();
  const go = async e => {
    e.preventDefault();
    const c = inp.value.trim().toUpperCase().replace(/^NV(?!-)/, 'NV-');
    if (!/^NV-[0-9A-F]{6}$/.test(c)) return setMsg(msg, false, T3('Код выглядит так: NV-1A2B3C', 'A code looks like NV-1A2B3C', 'Kod shunday koʻrinadi: NV-1A2B3C'));
    const r = await call('/api/center/code?c=' + encodeURIComponent(c));
    if (!guard(r)) return;
    if (!r.ok) return setMsg(msg, false, errText(r));
    if (!r.data.found) return setMsg(msg, false, T3('Этот код не нажимал контакты вашего центра на Noventis за последние 180 дней.', 'This code has not clicked your centre’s contacts on Noventis in the last 180 days.', 'Bu kod soʻnggi 180 kunda Noventis da markazingiz kontaktlarini bosmagan.'));
    setMsg(msg, true, T3('Клиент от Noventis', 'Client from Noventis', 'Noventis mijozi') + ': ' + r.data.day + ' · ' + chName(r.data.channel) + (r.data.course ? ' · ' + r.data.course : ''));
  };
  return h('form', { class: 'adm-sec cc-code', onsubmit: go },
    h('h2', { text: T3('Проверить код Noventis', 'Check a Noventis code', 'Noventis kodini tekshirish') }),
    h('p', { class: 'adm-note', text: T3('Клиент называет код вида NV-1A2B3C — проверьте, пришёл ли он от Noventis.', 'The client names a code like NV-1A2B3C — check whether they came from Noventis.', 'Mijoz NV-1A2B3C koʻrinishidagi kodni aytadi — u Noventis orqali kelganini tekshiring.') }),
    h('div', { class: 'cc-code-row' }, inp, h('button', { type: 'submit', class: 'btn btn-gold', text: T3('Проверить', 'Check', 'Tekshirish') })), msg);
}

// простой SVG-график: показы (золото, с заливкой) и клики по контактам (бирюза); подсказка по наведению / касанию
function drawChart(box, days) {
  box.replaceChildren();
  if (!days.length) return;
  const W = Math.max(200, Math.min(900, box.clientWidth || 600));
  const H = Math.round(W < 520 ? Math.max(170, W * 0.62) : 260);
  const pl = 40, pr = 10, pt = 12, pb = 28, pw = W - pl - pr, ph = H - pt - pb;
  const n = days.length;
  const raw = Math.max(4, ...days.map(x => x.views), ...days.map(x => x.contacts));
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const top = [1, 2, 5, 10].map(m => m * mag).find(v => v >= raw);
  const X = i => pl + (n > 1 ? pw * i / (n - 1) : pw / 2);
  const Y = v => pt + ph - ph * v / top;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet', class: 'adm-svg', role: 'img',
    'aria-label': T3('График показов и кликов по дням', 'Views and clicks per day chart', 'Kunlar boʻyicha koʻrish va bosishlar grafigi') });
  for (let k = 0; k <= 4; k++) {
    const v = top * k / 4, y = Y(v);
    svg.append(svgEl('line', { x1: pl, x2: W - pr, y1: y, y2: y, class: 'g-grid' }));
    const tt = svgEl('text', { x: pl - 6, y: y + 4, 'text-anchor': 'end', class: 'g-txt' }); tt.textContent = String(Math.round(v) === v ? v : v.toFixed(1)); svg.append(tt);
  }
  const labels = Math.min(n, W < 520 ? 4 : 7);
  for (let k = 0; k < labels; k++) {
    const i = labels === 1 ? 0 : Math.round((n - 1) * k / (labels - 1));
    const tl = svgEl('text', { x: X(i), y: H - 8, 'text-anchor': k === 0 ? 'start' : k === labels - 1 ? 'end' : 'middle', class: 'g-txt' });
    tl.textContent = fmtDay(days[i].day); svg.append(tl);
  }
  const line = key => days.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x[key]).toFixed(1)}`).join(' ');
  svg.append(svgEl('path', { d: `${line('views')} L${X(n - 1).toFixed(1)} ${Y(0)} L${X(0).toFixed(1)} ${Y(0)} Z`, class: 'g-area' }));
  svg.append(svgEl('path', { d: line('views'), class: 'g-line-v' }));
  svg.append(svgEl('path', { d: line('contacts'), class: 'g-line-u' }));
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
    du.setAttribute('cx', x); du.setAttribute('cy', Y(d.contacts)); du.setAttribute('visibility', 'visible');
    const chs = CHANNELS.filter(k => d.channels && d.channels[k]).map(k => `${chName(k)} ${d.channels[k]}`).join(' · ');
    tip.replaceChildren(h('b', { text: fmtDay(d.day) }),
      h('span', { text: T3('Показы: ', 'Views: ', 'Koʻrishlar: ') + num(d.views) }),
      h('span', { text: T3('Клики: ', 'Clicks: ', 'Bosishlar: ') + num(d.contacts) }), chs ? h('span', { text: chs }) : null);
    tip.hidden = false;
    const tw = tip.offsetWidth, cw = box.getBoundingClientRect().width;
    tip.style.left = Math.max(0, Math.min(cw - tw, x * (rc.width / W) - tw / 2)) + 'px';
  };
  hit.addEventListener('pointermove', at);
  hit.addEventListener('pointerdown', at);
  hit.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); dv.setAttribute('visibility', 'hidden'); du.setAttribute('visibility', 'hidden'); } });
  svg.append(hit);
  box.append(svg, tip);
}

// ---------- заявки ----------
function pager(total, offset, go) {
  if (total <= PAGE) return document.createDocumentFragment();
  const to = Math.min(total, offset + PAGE);
  return h('div', { class: 'adm-pager' },
    h('button', { type: 'button', class: 'btn btn-ghost', disabled: offset <= 0, onclick: () => go(Math.max(0, offset - PAGE)), text: '←' }),
    h('span', { text: `${num(offset + 1)}–${num(to)} / ${num(total)}` }),
    h('button', { type: 'button', class: 'btn btn-ghost', disabled: to >= total, onclick: () => go(offset + PAGE), text: '→' }));
}
async function showLeads() {
  const my = ++seq;
  const list = h('div', {}, loading());
  shell(h('div', {}, h('div', { class: 'adm-search' },
    h('a', { class: 'btn btn-ghost', href: '/api/center/leads.csv', download: 'leads.csv', text: T3('Скачать CSV', 'Download CSV', 'CSV yuklab olish') })), list));
  const r = await call(`/api/center/leads?limit=${PAGE}&offset=${S.leads.offset}`);
  if (my !== seq || S.tab !== 'leads') return;
  if (!guard(r)) return;
  if (!r.ok) { list.replaceChildren(failed()); return; }
  const rows = r.data.leads.map(x => h('tr', {}, h('td', { text: fmtDT(x.created_at) }), h('td', { text: x.name }),
    h('td', {}, h('a', { href: 'tel:' + String(x.phone).replace(/[^\d+]/g, ''), text: x.phone })), h('td', { text: x.city }), h('td', { text: x.course_title }),
    h('td', { text: (x.countries || []).map(placeName).join(', ') || '—' }), h('td', { text: STATUS(x.status) })));
  list.replaceChildren(
    h('p', { class: 'adm-note', text: T3('Всего заявок: ', 'Total leads: ', 'Jami arizalar: ') + num(r.data.total) }),
    rows.length ? h('div', { class: 'adm-scroll' }, h('table', { class: 'adm-table adm-wide' },
      h('thead', {}, h('tr', {}, [T3('Дата', 'Date', 'Sana'), T3('Имя', 'Name', 'Ism'), T3('Телефон', 'Phone', 'Telefon'), T3('Город', 'City', 'Shahar'), T3('Курс', 'Course', 'Kurs'), T3('Страны', 'Countries', 'Davlatlar'), T3('Статус', 'Status', 'Holat')].map(x => h('th', { text: x })))),
      h('tbody', {}, rows)))
      : h('p', { class: 'adm-note', text: T3('Заявок пока нет. Сейчас люди связываются с центрами напрямую — смотрите клики по контактам в статистике.', 'No leads yet. People now contact centres directly — see contact clicks in the statistics.', 'Hozircha arizalar yoʻq. Odamlar hozir markazlar bilan bevosita bogʻlanadi — statistikadagi bosishlarni koʻring.') }),
    pager(r.data.total, r.data.offset, o => { S.leads.offset = o; showLeads(); }));
}

// ---------- контакты и курсы ----------
const field = (label, control, hint) => h('label', { class: 'calc-field cc-f' }, h('span', { text: label }), control, hint ? (typeof hint === 'string' ? h('small', { class: 'adm-note', text: hint }) : hint) : null);
const txt = (name, value, ph, max) => { const e = h('input', { class: 'input', name, type: 'text', maxlength: max || 200, placeholder: ph || '' }); e.value = value || ''; return e; };
const area = (name, value, ph, max) => { const e = h('textarea', { class: 'input cc-area', name, rows: 2, maxlength: max || 300, placeholder: ph || '' }); e.value = value || ''; return e; };
const langs = [['ru', 'RU'], ['en', 'EN'], ['uz', 'UZ']];
// три поля одного текста на трёх языках → {ru,en,uz} без пустых или null, если все пустые
const readLangs = (form, prefix) => {
  const o = {};
  for (const [l] of langs) { const v = (form.elements[prefix + '_' + l].value || '').trim(); if (v) o[l] = v; }
  return Object.keys(o).length ? o : null;
};
// сравнение значений формы с тем, что показано сейчас: пусто = null, тексты по языкам в одном порядке
const normVal = v => {
  if (v === undefined || v === null || v === '') return null;
  if (Array.isArray(v)) return v.length ? JSON.stringify(v) : null;
  if (typeof v === 'object') { const o = {}; for (const [l] of langs) if (v[l]) o[l] = v[l]; return Object.keys(o).length ? JSON.stringify(o) : null; }
  return JSON.stringify(v);
};
// только поля, которые отличаются от base
const onlyChanged = (payload, base) => Object.fromEntries(Object.entries(payload).filter(([k, v]) => normVal(v) !== normVal(base[k]) && !(k === 'hidden' && !v && !base[k])));
const noChanges = () => T3('Ничего не изменено.', 'Nothing has changed.', 'Hech narsa oʻzgarmadi.');
// сообщение «сохранено» после перерисовки формы: { id: ''|id курса, text }
let FLASH = null;
const savedText = () => T3('Сохранено. На сайте изменения появятся в течение минуты.', 'Saved. Changes appear on the site within a minute.', 'Saqlandi. Oʻzgarishlar saytda bir daqiqa ichida paydo boʻladi.');
const langFields = (label, prefix, val, multiline, max) => h('div', { class: 'cc-langs' }, h('b', { text: label }),
  langs.map(([l, name]) => field(name, (multiline ? area : txt)(prefix + '_' + l, val && val[l], '', max))));

async function showProfile() {
  const my = ++seq;
  const body = h('div', {}, loading());
  shell(body);
  const r = await call('/api/center/profile');
  if (my !== seq || S.tab !== 'profile') return;
  if (!guard(r)) return;
  if (!r.ok) { body.replaceChildren(r.data && r.data.error === 'center_gone' ? h('p', { class: 'adm-note adm-err', text: errText(r) }) : failed()); return; }
  S.profile = r.data;
  drawProfile(body);
}

function formMsg() { return h('p', { class: 'cc-msg', role: 'status' }); }
function setMsg(el, ok, text) { el.textContent = text; el.className = 'cc-msg ' + (ok ? 'ok' : 'bad'); }

function drawProfile(body) {
  const { center, courses } = S.profile;
  const ph = (center.phones && center.phones.length ? center.phones : center.phone ? [center.phone] : []);
  const msg = formMsg();
  const centerEdited = Object.keys(S.profile.edits || {}).length > 0;
  if (FLASH && FLASH.id === '') { setMsg(msg, true, FLASH.text); FLASH = null; }
  const phones = area('phones', ph.join('\n'), '+998 90 123 45 67', 200); phones.rows = 3;
  const form = h('form', { class: 'adm-sec cc-form', novalidate: true,
    onsubmit: async e => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector('[type=submit]');
      btn.disabled = true;
      const payload = { phones: phones.value.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean), instagram: f.instagram.value.trim(), telegram: f.telegram.value.trim(),
        website: f.website.value.trim(), address: readLangs(f, 'addr') };
      const changed = onlyChanged(payload, { phones: ph, instagram: center.instagram, telegram: center.telegram, website: center.website, address: center.address });
      if (!Object.keys(changed).length) { btn.disabled = false; setMsg(msg, false, noChanges()); return; }
      const r = await call('/api/center/profile', { method: 'PUT', body: changed });
      btn.disabled = false;
      if (!guard(r)) return;
      if (r.ok) { FLASH = { id: '', text: savedText() }; showProfile(); }   // перерисовать форму: метка «изменён» и кнопка «Вернуть»
      else setMsg(msg, false, errText(r));
    } },
    h('h2', {}, T3('Контакты центра', 'Centre contacts', 'Markaz aloqa maʼlumotlari'), centerEdited ? h('span', { class: 'chip gold', text: T3('изменён', 'edited', 'oʻzgartirilgan') }) : null),
    h('p', { class: 'adm-note', text: T3('Эти контакты показываются на карточках ваших курсов в разделе «Вузы для меня».', 'These contacts are shown on your course cards in “My universities”.', 'Bu aloqa maʼlumotlari «Men uchun oliygohlar» boʻlimida kurs kartochkalaringizda koʻrsatiladi.') }),
    field(T3('Телефоны (по одному в строке, до 5)', 'Phones (one per line, up to 5)', 'Telefonlar (har qatorda bittadan, 5 tagacha)'), phones),
    h('div', { class: 'cc-grid' },
      field('Instagram', txt('instagram', center.instagram, 'https://www.instagram.com/…')),
      field('Telegram', txt('telegram', center.telegram, 'https://t.me/…')),
      field(T3('Сайт', 'Website', 'Sayt'), txt('website', center.website, 'https://…'))),
    langFields(T3('Адрес', 'Address', 'Manzil'), 'addr', center.address, true, 300),
    msg,
    h('div', { class: 'row' },
      h('button', { type: 'submit', class: 'btn btn-gold', text: T3('Сохранить контакты', 'Save contacts', 'Aloqani saqlash') }),
      centerEdited ? h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Вернуть как в каталоге', 'Restore catalogue values', 'Katalogdagidek qaytarish'),
        onclick: async () => {
          const r = await call('/api/center/profile', { method: 'PUT', body: { reset: true } });
          if (!guard(r)) return;
          if (r.ok) showProfile(); else setMsg(msg, false, errText(r));
        } }) : null));
  body.replaceChildren(form,
    h('h2', { class: 'rm-h', text: T3('Курсы', 'Courses', 'Kurslar') }),
    h('p', { class: 'adm-note', text: T3('Цена — в сумах, целым числом. Пустая цена показывается как «уточняйте в центре». Скрытый курс не показывается на сайте.', 'Price is in UZS, a whole number. An empty price is shown as “ask the centre”. A hidden course is not shown on the site.', 'Narx soʻmda, butun son. Boʻsh narx «markazdan soʻrang» deb koʻrsatiladi. Yashirilgan kurs saytda koʻrsatilmaydi.') }),
    ...courses.map(courseForm));
}

function courseForm(c) {
  const edited = c.edits && Object.keys(c.edits).length > 0;
  const msg = formMsg();
  const sel = (name, value, opts) => { const e = h('select', { class: 'select', name }, opts.map(([v, l]) => h('option', { value: v, text: l }))); e.value = value || ''; return e; };
  const numIn = (name, value) => { const e = h('input', { class: 'input', name, type: 'number', min: 0, step: 1000, inputmode: 'numeric' }); e.value = value == null ? '' : String(value); return e; };
  const hidden = h('input', { type: 'checkbox', name: 'hidden' }); hidden.checked = c.hidden === true;
  const reset = h('button', { type: 'button', class: 'btn btn-ghost', text: T3('Вернуть как в каталоге', 'Restore catalogue values', 'Katalogdagidek qaytarish'),
    onclick: async () => {
      const r = await call('/api/center/courses/' + encodeURIComponent(c.id), { method: 'PUT', body: { reset: true } });
      if (!guard(r)) return;
      if (r.ok) showProfile(); else setMsg(msg, false, errText(r));
    } });
  const flashed = !!(FLASH && FLASH.id === c.id);
  if (flashed) { setMsg(msg, true, FLASH.text); FLASH = null; }
  const priceIn = numIn('priceUzs', c.priceUzs);
  const zeroHint = h('small', { class: 'adm-note', text: T3('Оставьте пустым, если цены нет.', 'Leave empty if there is no price.', 'Narx boʻlmasa, boʻsh qoldiring.'), hidden: !(c.priceUzs === 0) });
  priceIn.addEventListener('input', () => { zeroHint.hidden = priceIn.value.trim() !== '0'; });
  const form = h('form', { class: 'cc-course', novalidate: true,
    onsubmit: async e => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector('[type=submit]');
      const title = readLangs(f, 'title');
      if (!title) { setMsg(msg, false, T3('Укажите название курса хотя бы на одном языке.', 'Enter the course title in at least one language.', 'Kurs nomini kamida bitta tilda kiriting.')); return; }
      const toInt = v => { const s = String(v).trim(); return s === '' ? null : Number(s); };
      const payload = { title, duration: readLangs(f, 'dur'), priceUzs: toInt(f.priceUzs.value), priceUzsMax: toInt(f.priceUzsMax.value),
        pricePer: f.pricePer.value || null, priceNote: readLangs(f, 'note'), format: f.format.value || null, hidden: f.hidden.checked };
      if ([payload.priceUzs, payload.priceUzsMax].some(v => v !== null && !(Number.isInteger(v) && v > 0))) { setMsg(msg, false, T3('Цена — целое число сум больше нуля. Если цены нет, оставьте поле пустым.', 'The price must be a whole number of UZS above zero. Leave it empty if there is no price.', 'Narx — noldan katta butun son (soʻm). Narx boʻlmasa, maydonni boʻsh qoldiring.')); return; }
      const changed = onlyChanged(payload, c);   // шлём только изменённые поля
      if (!Object.keys(changed).length) { setMsg(msg, false, noChanges()); return; }
      btn.disabled = true;
      const r = await call('/api/center/courses/' + encodeURIComponent(c.id), { method: 'PUT', body: changed });
      btn.disabled = false;
      if (!guard(r)) return;
      if (r.ok) { FLASH = { id: c.id, text: savedText() }; showProfile(); }   // перерисовать: метка «изменён» и кнопка «Вернуть»
      else setMsg(msg, false, errText(r));
    } },
    langFields(T3('Название', 'Title', 'Nomi'), 'title', c.title, false, 120),
    langFields(T3('Длительность (необязательно)', 'Duration (optional)', 'Davomiyligi (ixtiyoriy)'), 'dur', c.duration, false, 60),
    h('div', { class: 'cc-grid' },
      field(T3('Цена, сум (от)', 'Price, UZS (from)', 'Narx, soʻm (dan)'), priceIn, zeroHint),
      field(T3('Цена до (если диапазон)', 'Price up to (if a range)', 'Narx gacha (diapazon boʻlsa)'), numIn('priceUzsMax', c.priceUzsMax)),
      field(T3('За что цена', 'Price is per', 'Narx nima uchun'), sel('pricePer', c.pricePer, [['', '—'], ['month', T3('в месяц', 'per month', 'oyiga')], ['course', T3('за весь курс', 'per course', 'butun kurs uchun')]])),
      field(T3('Формат', 'Format', 'Format'), sel('format', c.format, [['', '—'], ['offline', T3('очно', 'in person', 'oflayn')], ['online', T3('онлайн', 'online', 'onlayn')], ['hybrid', T3('очно + онлайн', 'in person + online', 'oflayn + onlayn')]]))),
    langFields(T3('Пояснение к цене (необязательно)', 'Price note (optional)', 'Narx izohi (ixtiyoriy)'), 'note', c.priceNote, true, 200),
    h('label', { class: 'pick' }, hidden, h('span', { text: T3('Скрыть курс на сайте', 'Hide this course on the site', 'Kursni saytda yashirish') })),
    msg,
    h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn btn-gold', text: T3('Сохранить курс', 'Save course', 'Kursni saqlash') }), edited ? reset : null));
  return h('details', { class: 'adm-sec cc-det' + (edited ? ' edited' : ''), open: flashed },
    h('summary', {}, h('b', { text: tr(c.title) }), edited ? h('span', { class: 'chip gold', text: T3('изменён', 'edited', 'oʻzgartirilgan') }) : null,
      c.hidden === true ? h('span', { class: 'chip', text: T3('скрыт', 'hidden', 'yashirin') }) : null), form);
}

// ---------- пароль ----------
function showPassword() {
  ++seq;
  const msg = formMsg();
  const cur = h('input', { class: 'input', name: 'password', type: 'password', autocomplete: 'current-password', required: true, maxlength: 200 });
  const nw = h('input', { class: 'input', name: 'new_password', type: 'password', autocomplete: 'new-password', required: true, minlength: 8, maxlength: 200 });
  const nw2 = h('input', { class: 'input', name: 'new2', type: 'password', autocomplete: 'new-password', required: true, maxlength: 200 });
  const form = h('form', { class: 'adm-sec cc-login', novalidate: true,
    onsubmit: async e => {
      e.preventDefault();
      if (nw.value.length < 8) return setMsg(msg, false, ERRORS.password_short());
      if (nw.value !== nw2.value) return setMsg(msg, false, T3('Новые пароли не совпадают', 'The new passwords do not match', 'Yangi parollar mos kelmadi'));
      const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
      const r = await call('/api/center/password', { method: 'POST', body: { password: cur.value, new_password: nw.value } });
      btn.disabled = false;
      if (!guard(r)) return;
      if (r.ok) { setMsg(msg, true, T3('Пароль изменён. На других устройствах войдите заново.', 'Password changed. Log in again on other devices.', 'Parol oʻzgartirildi. Boshqa qurilmalarda qaytadan kiring.')); cur.value = nw.value = nw2.value = ''; }
      else setMsg(msg, false, errText(r));
    } },
    h('h2', { text: T3('Смена пароля', 'Change password', 'Parolni almashtirish') }),
    field(T3('Текущий пароль', 'Current password', 'Joriy parol'), cur),
    field(T3('Новый пароль (минимум 8 символов)', 'New password (at least 8 characters)', 'Yangi parol (kamida 8 belgi)'), nw),
    field(T3('Повторите новый пароль', 'Repeat the new password', 'Yangi parolni takrorlang'), nw2),
    msg, h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn btn-gold', text: T3('Сменить пароль', 'Change password', 'Parolni almashtirish') })));
  shell(form);
}

// ---------- запуск ----------
async function boot() {
  app.replaceChildren(loading());
  const r = await call('/api/center/me');
  if (r.ok) { S.me = r.data; S.tab = S.tab || 'stats'; return show(); }
  S.me = null;
  if (r.status === 401) return drawLogin();
  app.replaceChildren(failed());
}
document.addEventListener('langchange', () => {
  document.title = 'Noventis — ' + T3('кабинет центра', 'centre dashboard', 'markaz kabineti');
  if (!S.me) return drawLogin();
  if (S.tab === 'stats' && S.stats) { const body = h('div', {}); shell(body); drawStats(body); return; }
  if (S.tab === 'profile' && S.profile) { const body = h('div', {}); shell(body); drawProfile(body); return; }
  show();
});
let rz = 0;
addEventListener('resize', () => {
  clearTimeout(rz);
  rz = setTimeout(() => { const b = document.querySelector('.adm-chart'); if (b && S.stats && S.tab === 'stats') drawChart(b, S.stats.byDay || []); }, 200);
});
document.addEventListener('DOMContentLoaded', () => {
  document.title = 'Noventis — ' + T3('кабинет центра', 'centre dashboard', 'markaz kabineti');
  boot();
});
