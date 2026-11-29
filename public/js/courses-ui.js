// Общие карточки курсов и центров: «Вузы для меня» (/start) и «Учебные центры» (/centers).
// Правки центров из кабинета /center (GET /api/catalog-overrides) поверх каталога start-data.js, статистика показов и кликов (POST /api/track),
// цена, контакты и карточка курса. Нужны (подключать раньше): common.js (tx, t, api, escapeHtml, locale), start-data.js (START).
// Экспорт (глобально): OVR, withOverrides, loadOverrides, sendTrack, observeCourses, priceHtml, contactsHtml, courseHtml, leadOn, openLeadForm.
const cuX = (ru, en, uz) => tx({ ru, en, uz });
const cuNum = v => Math.round(v).toLocaleString(locale());
const cuUzs = v => cuNum(v) + ' ' + t('sum');
let OVR = null;         // правки центров поверх каталога; null — API недоступен, работаем на каталоге

// ---------- правки центров (кабинет /center) ----------
// В правках тексты {ru,en,uz} могут быть неполными — недостающий язык берём из соседнего
const fullT = o => o && typeof o === 'object' ? { ru: o.ru || o.en || o.uz || '', en: o.en || o.ru || o.uz || '', uz: o.uz || o.ru || o.en || '' } : null;
function withOverrides(c) {
  if (!OVR) return c;
  const co = OVR.courses[c.id] || {}, ce = OVR.centers[c.centerId] || {};
  const out = { ...c, center: { ...c.center } };
  for (const k of ['phones', 'phone', 'instagram', 'telegram', 'website']) if (k in ce) out.center[k] = ce[k];
  if ('address' in ce) out.center.address = fullT(ce.address);
  if (co.title) out.title = fullT(co.title);
  if ('duration' in co) out.duration = fullT(co.duration);
  for (const k of ['priceUzs', 'priceUzsMax', 'pricePer']) if (k in co) out[k] = co[k];
  if ('priceNote' in co) out.priceNote = fullT(co.priceNote);
  if ('format' in co) { out.format = co.format; out.formatLabel = co.format ? START.FORMAT[co.format] : null; }
  out.hidden = co.hidden === true;
  return out;
}
async function loadOverrides() {
  try {
    const r = await api('/api/catalog-overrides');
    if (r.ok && r.data && typeof r.data === 'object') OVR = { centers: r.data.centers || {}, courses: r.data.courses || {}, leadForm: Array.isArray(r.data.leadForm) ? r.data.leadForm : [] };
  } catch { /* API недоступен — каталог как есть */ }
}

// ---------- статистика: показы и клики по контактам центра ----------
// Ошибки молча игнорируем; ответ не ждём.
let TRACK_VID = '';
function trackVid() {
  if (TRACK_VID) return TRACK_VID;
  const ok = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v);
  try { const v = localStorage.getItem('nv_vid'); if (ok(v)) return (TRACK_VID = v); } catch { /* нет доступа к хранилищу */ }
  const a = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
  else a.forEach((_, i) => { a[i] = Math.random() * 256; });
  TRACK_VID = Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('nv_vid', TRACK_VID); } catch { /* id живёт до закрытия страницы */ }
  return TRACK_VID;
}
// код Noventis: NV- + 6 знаков id браузера. Человек называет его центру; центр проверяет код в кабинете (сервер помнит клики по контактам)
const noventisCode = () => 'NV-' + trackVid().replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase().padEnd(6, '0');
function sendTrack(body) {
  try {
    const data = JSON.stringify({ ...body, vid: trackVid(), ...(body.type === 'contact' ? { code: noventisCode() } : {}) });
    if (navigator.sendBeacon && navigator.sendBeacon('/api/track', new Blob([data], { type: 'text/plain' }))) return;
    fetch('/api/track', { method: 'POST', body: data, headers: { 'Content-Type': 'text/plain' }, keepalive: true, credentials: 'same-origin' }).catch(() => {});
  } catch { /* не мешаем странице */ }
}
const VIEWED = new Set();   // курсы, показ которых уже посчитан в этой загрузке страницы
let viewObs = null;
function observeCourses(sel = '.st-course[data-cid]') {
  const cards = [...document.querySelectorAll(sel)];
  if (!cards.length) return;
  const count = el => {
    const id = el.dataset.cid;
    if (VIEWED.has(id)) return;
    VIEWED.add(id);
    sendTrack({ type: 'view', centerId: el.dataset.center, courseId: id });
  };
  if (!('IntersectionObserver' in window)) { cards.forEach(count); return; }
  if (viewObs) viewObs.disconnect();
  viewObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { count(e.target); viewObs.unobserve(e.target); } }), { threshold: .4 });
  cards.forEach(el => { if (!VIEWED.has(el.dataset.cid)) viewObs.observe(el); });
}

// Цена: нет опубликованной → «уточняйте в центре»; диапазон; за что цена; пояснение
function priceHtml(c) {
  if (c.priceUzs == null) return `<b class="st-price-na">${cuX('Цену уточняйте в центре', 'Ask the centre for the price', 'Narxni markazdan soʻrang')}</b>`;
  const per = c.pricePer === 'month' ? ' / ' + cuX('мес.', 'month', 'oy') : c.pricePer === 'course' ? ' ' + cuX('за курс', 'per course', 'kurs uchun') : '';
  const sum = c.priceUzsMax && c.priceUzsMax > c.priceUzs ? `${cuNum(c.priceUzs)} – ${cuUzs(c.priceUzsMax)}` : cuUzs(c.priceUzs);
  return `<b>${sum}${per}</b>`;
}
// http(s)-ссылка для href (иначе пусто); телефон → tel:
const safeUrl = u => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(u.trim())) ? u.trim() : '';
const telHref = p => 'tel:' + String(p).replace(/[^\d+]/g, '');
// номера из правок центра приходят как +998XXXXXXXXX — показываем привычно: +998 90 123 45 67
const showPhone = p => { const m = String(p).match(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/); return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : String(p); };
function contactsHtml(c) {
  const ce = c.center, d = `data-center="${escapeHtml(c.centerId)}" data-course-id="${escapeHtml(c.id)}"`;
  const phones = (Array.isArray(ce.phones) && ce.phones.length ? ce.phones : ce.phone ? [ce.phone] : []).filter(p => /^[\d\s()+-]{5,25}$/.test(p));
  const out = [];
  if (phones.length) out.push(`<a class="btn btn-gold" href="${telHref(phones[0])}" data-track="phone" ${d}>${cuX('Позвонить', 'Call', 'Qoʻngʻiroq qilish')} ${escapeHtml(showPhone(phones[0]))}</a>`);
  const link = (ch, label) => { const h = safeUrl(ce[ch]); return h ? `<a class="btn btn-ghost" href="${escapeHtml(h)}" target="_blank" rel="noopener noreferrer" data-track="${ch}" ${d}>${label} ↗</a>` : ''; };
  out.push(link('instagram', 'Instagram'), link('telegram', 'Telegram'), link('website', cuX('Сайт', 'Website', 'Sayt')));
  const more = phones.slice(1).map(p => `<a href="${telHref(p)}" data-track="phone" ${d}>${escapeHtml(showPhone(p))}</a>`).join(' · ');
  const addr = ce.address ? `<small class="st-addr">${cuX('Адрес', 'Address', 'Manzil')}: ${escapeHtml(tx(ce.address))}</small>` : '';
  const none = !out.some(Boolean);
  // пометка к телефону (например, «общий номер университета») — только если номер показан
  const pnote = phones.length && ce.phoneNote ? `<small class="st-phones">${escapeHtml(tx(ce.phoneNote))}</small>` : '';
  return `<div class="st-contacts">${out.join('')}${none ? `<small>${cuX('Контакты центра уточняйте на его странице в соцсетях или 2GIS.', 'Look up the centre’s contacts on its social media page or 2GIS.', 'Markaz aloqa maʼlumotlarini uning ijtimoiy tarmoq sahifasi yoki 2GIS dan toping.')}</small>` : ''}</div>
    ${pnote}${more ? `<small class="st-phones">${cuX('Другие номера', 'Other numbers', 'Boshqa raqamlar')}: ${more}</small>` : ''}${addr}`;
}
function courseHtml(c, lead = false) {
  const ce = c.center;
  const tags = [tx(c.duration), tx(c.formatLabel)].filter(Boolean).map(s => `<em>${escapeHtml(s)}</em>`).join('');
  return `<div class="st-course" data-cid="${escapeHtml(c.id)}" data-center="${escapeHtml(c.centerId)}">
    <div class="st-course-top"><b>${escapeHtml(tx(c.title))}</b></div>
    <span>${escapeHtml(tx(ce.name))} · ${escapeHtml(tx(ce.city))}</span>
    ${tags ? `<div class="uni-tags">${tags}</div>` : ''}
    <div class="st-course-bot">${priceHtml(c)}${lead ? `<button type="button" class="btn btn-gold" data-course="${c.id}">${cuX('Записаться', 'Sign up', 'Yozilish')}</button>` : ''}</div>
    ${c.priceNote && tx(c.priceNote) ? `<small class="st-note">${escapeHtml(tx(c.priceNote))}</small>` : ''}
    ${contactsHtml(c)}
    ${ce.srcType === 'directory' ? `<small class="st-note st-dir">${cuX('Данные из справочника — перед записью уточните у центра.', 'Data from a directory — confirm with the centre before signing up.', 'Maʼlumot maʼlumotnomadan olingan — yozilishdan oldin markazdan aniqlang.')}</small>` : ''}
  </div>`;
}

// ---------- запись на курс через сайт ----------
// Только центры-партнёры: флаг leadForm у центра в каталоге или список leadForm из /api/catalog-overrides (сервер проверяет то же самое).
const leadOn = c => !!c && !!c.center && (c.center.leadForm === true || !!(OVR && Array.isArray(OVR.leadForm) && OVR.leadForm.includes(c.centerId)));
const LEAD_ERR = {
  name_invalid: () => cuX('Введите имя (от 2 до 60 символов)', 'Enter your name (2 to 60 characters)', 'Ismingizni kiriting (2 dan 60 gacha belgi)'),
  phone_invalid: () => cuX('Введите номер в формате +998 90 123 45 67', 'Enter a number like +998 90 123 45 67', 'Raqamni +998 90 123 45 67 koʻrinishida kiriting'),
  city_invalid: () => cuX('Введите город (от 2 до 60 символов)', 'Enter your city (2 to 60 characters)', 'Shaharni kiriting (2 dan 60 gacha belgi)'),
};
const LEAD_FIELD_OF_ERR = { name_invalid: 'name', phone_invalid: 'phone', city_invalid: 'city' };

// Форма записи на курс (модальное окно). opts.auto — доп. строки «что передаём центру» [[подпись, значение]], opts.payload(v) → тело POST /api/leads.
function openLeadForm(course, opts = {}) {
  if (!course) return;
  const X = cuX;
  const back = document.createElement('div');
  back.className = 'modal-back';
  const auto = [[X('Курс', 'Course', 'Kurs'), tx(course.title)], [X('Центр', 'Centre', 'Markaz'), tx(course.center.name)], ...(opts.auto || [])].filter(([, v]) => v);
  back.innerHTML = `<div class="modal st-modal" role="dialog" aria-modal="true"><h3>${X('Запись на курс', 'Sign up for the course', 'Kursga yozilish')}</h3>
    <form id="st-form" novalidate>
      <label class="calc-field"><span>${X('Имя', 'Name', 'Ism')}</span><input class="input" name="name" autocomplete="name" maxlength="60" value="${escapeHtml(ME ? ME.name : '')}"><small class="st-err" data-e="name"></small></label>
      <label class="calc-field"><span>${X('Телефон', 'Phone', 'Telefon')}</span><input class="input" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="25" placeholder="+998 90 123 45 67" value="+998 "><small class="st-err" data-e="phone"></small></label>
      <label class="calc-field"><span>${X('Город', 'City', 'Shahar')}</span><input class="input" name="city" autocomplete="address-level2" maxlength="60"><small class="st-err" data-e="city"></small></label>
      <dl class="st-auto">${auto.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join('')}</dl>
      <p class="st-err" id="st-gen" role="alert"></p>
      <div class="row"><button type="submit" class="btn btn-gold" id="st-send">${X('Отправить заявку', 'Send request', 'Ariza yuborish')}</button><button type="button" class="btn btn-ghost" data-close>${t('cancel')}</button></div>
    </form></div>`;
  const close = () => { back.remove(); removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(back);
  const form = back.querySelector('#st-form');
  form.name.focus();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    back.querySelectorAll('.st-err').forEach(el => { el.textContent = ''; });
    const btn = back.querySelector('#st-send');
    if (btn.disabled) return;
    const btnText = btn.textContent;
    btn.disabled = true;
    btn.textContent = X('Отправляем…', 'Sending…', 'Yuborilmoqda…');
    const r = await api('/api/leads', { method: 'POST', body: opts.payload({ name: form.name.value.trim(), phone: form.phone.value.trim(), city: form.city.value.trim() }) }).catch(() => ({ ok: false, status: 0, data: {} }));
    btn.disabled = false;
    btn.textContent = btnText;
    if (r.ok) {
      back.querySelector('.modal').innerHTML = `<h3>${X('Заявка сохранена', 'Request saved', 'Ariza saqlandi')}</h3>
        <p>${X('Заявка сохранена, мы передадим её центру.', 'Request saved, we will pass it to the centre.', 'Ariza saqlandi, uni markazga topshiramiz.')}</p>
        <div class="row">${ME ? `<a class="btn btn-ghost" href="/profile#leads">${X('Мои заявки', 'My requests', 'Arizalarim')}</a>` : ''}<button type="button" class="btn btn-gold" data-close>${X('Готово', 'Done', 'Tayyor')}</button></div>`;
      return;
    }
    const code = r.data && r.data.error;
    if (r.status === 429 && r.data.message) { back.querySelector('#st-gen').textContent = r.data.message; return; }
    if (LEAD_FIELD_OF_ERR[code]) { back.querySelector(`[data-e="${LEAD_FIELD_OF_ERR[code]}"]`).textContent = LEAD_ERR[code](); form[LEAD_FIELD_OF_ERR[code]].focus(); return; }
    back.querySelector('#st-gen').textContent = code === 'field_too_large'
      ? X('Слишком много данных: выбери меньше стран.', 'Too much data: pick fewer countries.', 'Maʼlumot juda koʻp: kamroq davlat tanlang.')
      : code === 'course_invalid'
      ? X('Курс не найден, обновите страницу.', 'Course not found, please refresh the page.', 'Kurs topilmadi, sahifani yangilang.')
      : t(r.status === 429 ? 'err_too_many' : 'err_server');
  });
}
