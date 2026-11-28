// Общие карточки курсов и центров: «Вузы для меня» (/start) и «Учебные центры» (/centers).
// Правки центров из кабинета /center (GET /api/catalog-overrides) поверх каталога start-data.js, статистика показов и кликов (POST /api/track),
// цена, контакты и карточка курса. Нужны (подключать раньше): common.js (tx, t, api, escapeHtml, locale), start-data.js (START).
// Экспорт (глобально): OVR, withOverrides, loadOverrides, sendTrack, observeCourses, priceHtml, contactsHtml, courseHtml.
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
    if (r.ok && r.data && typeof r.data === 'object') OVR = { centers: r.data.centers || {}, courses: r.data.courses || {} };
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
function sendTrack(body) {
  try {
    const data = JSON.stringify({ ...body, vid: trackVid() });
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
