// Платная «Дорожная карта»: оплата → форма → карта (требования, гранты, что подтянуть, этапы, сроки).
// Все тексты (и из плана, и от пользователя) выводятся через textContent (функция h); innerHTML для данных не используется.
const X = (ru, en, uz) => tx({ ru, en, uz });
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
// текст плана: {ru,en,uz} → строка на языке сайта; обычная строка/число — как есть
const P = v => (v == null ? '' : typeof v === 'object' ? String(tx(v) ?? '') : String(v));
const https = u => (typeof u === 'string' && /^https:\/\/[^\s]+$/i.test(u) ? u : null);
const ext = (url, label, cls) => {
  const u = https(url);
  return u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', class: cls || 'rm-link', text: label + ' ↗' }) : null;
};
const flag = cc => /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map(c => 0x1f1e6 + c.charCodeAt(0) - 65)) : '';
const cname = cc => { const c = RM_COUNTRIES.find(x => x.cc === cc); return c ? tx(c.name) : cc; };
const fname = id => (FIELDS[id] ? tx(FIELDS[id].name) : id || '—');
const isoDate = s => {
  const d = new Date(String(s) + 'T00:00:00Z');
  return isNaN(d) ? P(s) : d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const shortDate = s => {
  const d = new Date(String(s) + 'T00:00:00Z');
  return isNaN(d) ? P(s) : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
};
const stamp = s => { const d = new Date(String(s || '').replace(' ', 'T') + 'Z'); return isNaN(d) ? '' : d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }); };
const money = n => Number(n).toLocaleString(locale());

const S = {
  me: null, price: null, orders: [], maps: [], view: 'home', mapId: 0, map: null, focus: '', pollUntil: 0,
  form: null, formOrder: '', testField: '', fieldsFromTest: false, busy: false, copyOf: null,
};
let pollTimer = 0, progSaving = false, progDirty = false;

const clearPoll = () => { clearTimeout(pollTimer); pollTimer = 0; };

// ---------- ошибки API ----------
function errText(r, ctx) {
  const e = (r.data && r.data.error) || '';
  if (r.status === 429) return e === 'too_many_orders'
    ? X('Слишком много неоплаченных заказов за сутки. Оплатите существующий заказ или подождите.', 'Too many unpaid orders in a day. Pay an existing order or wait.', 'Bir kunda juda köp tölanmagan buyurtma. Mavjud buyurtmani tölang yoki kuting.')
    : t('err_too_many');
  if (r.status === 401) return X('Войдите в аккаунт.', 'Please log in.', 'Hisobingizga kiring.');
  if (r.status === 402) return X('Оплата ещё не подтверждена.', 'Payment is not confirmed yet.', 'Tölov hali tasdiqlanmagan.');
  if (r.status === 409) return X('По этому заказу карта уже создана.', 'A map has already been created for this order.', 'Bu buyurtma böyiça xarita allaqaçon yaratilgan.');
  if (r.status === 502) return X('Платёжная система сейчас недоступна. Попробуйте позже или выберите другой способ.', 'The payment system is unavailable. Try later or pick another method.', 'Tölov tizimi hozir işlamayapti. Keyinroq urinib köring yoki boşqa usulni tanlang.');
  if (r.status === 503) return X('Генератор карты временно недоступен. Заказ сохранён — попробуйте позже.', 'The map generator is temporarily unavailable. Your order is kept — try later.', 'Xarita generatori vaqtinça işlamayapti. Buyurtma saqlangan — keyinroq urinib köring.');
  if (e === 'method_unavailable') return X('Этот способ оплаты сейчас недоступен.', 'This payment method is unavailable now.', 'Bu tölov usuli hozir mavjud emas.');
  if (e === 'bad_order_code' || r.status === 404) return X('Заказ не найден.', 'Order not found.', 'Buyurtma topilmadi.');
  if (r.status === 413) return X('Данных слишком много. Сократите список сертификатов.', 'Too much data. Shorten the certificates list.', 'Maʼlumot juda köp. Sertifikatlar röyxatini qisqartiring.');
  void ctx;
  return t('err_server');
}

// ---------- загрузка ----------
async function loadOrders() {
  const r = await api('/api/roadmap/orders').catch(() => ({ ok: false, data: {} }));
  if (r.ok) S.orders = r.data.orders || [];
  return r.ok;
}
async function loadMaps() {
  const r = await api('/api/roadmaps').catch(() => ({ ok: false, data: {} }));
  if (r.ok) S.maps = r.data.roadmaps || [];
  return r.ok;
}
const freePaid = () => S.orders.filter(o => o.status === 'paid' && !o.used_at && !o.roadmap_id);
const pending = () => S.orders.filter(o => o.status === 'pending');

// ---------- общие куски ----------
function head(title, lead) {
  return h('div', { class: 'page-head' }, h('span', { class: 'kicker', text: 'Noventis' }), h('h1', { text: title }), lead ? h('p', { text: lead }) : null);
}
const setView = (...nodes) => {
  app.replaceChildren(...nodes);
  window.scrollTo({ top: 0 });
};
function copyBtn(value, label) {
  return h('button', { type: 'button', class: 'btn btn-ghost rm-copy', text: label || X('Скопировать', 'Copy', 'Nusxalaş'), onclick: async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(value); ok = true; } catch {}
    if (!ok) {
      const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = value; document.body.append(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
    }
    toast(ok ? X('Скопировано', 'Copied', 'Nusxalandi') : X('Не удалось скопировать — выделите вручную', 'Could not copy — select it manually', 'Nusxalab bölmadi — qölda belgilang'));
  } });
}
const loginBox = () => setView(
  head(X('Дорожная карта', 'Roadmap', 'Yöl xaritasi'), X('Персональный план поступления за границу: требования, гранты, что подтянуть и этапы по неделям.', 'A personal plan for studying abroad: requirements, grants, what to improve and week-by-week stages.', 'Çet elda öqiş uçun şaxsiy reja: talablar, grantlar, nimani yaxşilaş va haftalik bosqiçlar.')),
  h('div', { class: 'card' }, h('p', { text: X('Войдите, чтобы купить и сохранить свою карту.', 'Log in to buy and save your map.', 'Xaritani sotib oliş va saqlaş uçun kiring.') }),
    h('div', { class: 'more-row', style: 'justify-content:flex-start' }, h('a', { class: 'btn btn-gold', href: '/auth?next=/roadmap', text: X('Войдите', 'Log in', 'Kiring') + ' →' }))));

// ---------- главная: покупка / оплата / форма / мои карты ----------
const INCLUDED = () => [
  X('Требования по каждой стране: что у вас уже есть (✓), чего не хватает (✗) и что уточнить (?)', 'Requirements per country: what you already have (✓), what is missing (✗) and what to check (?)', 'Har bir davlat talablari: sizda nima bor (✓), nima yetişmaydi (✗) va nimani aniqlaş kerak (?)'),
  X('Гранты: на какие вы проходите, на какие нет и почему, ближайшие сроки', 'Grants: which ones you qualify for, which not and why, nearest deadlines', 'Grantlar: qaysilariga mos kelasiz, qaysilariga yöq va nega, yaqin muddatlar'),
  X('Что подтянуть: от вашего уровня до нужного, часы и недели', 'What to improve: from your level to the required one, hours and weeks', 'Nimani yaxşilaş: darajangizdan kerakligigaça, soat va haftalar'),
  X('Этапы по неделям с датами и задачами, которые можно отмечать', 'Week-by-week stages with dates and tasks you can tick off', 'Sana va belgilanadigan vazifalar bilan haftalik bosqiçlar'),
  X('Виза: документы, сроки, подтверждение средств', 'Visa: documents, timing, proof of funds', 'Viza: hujjatlar, muddatlar, mablağ tasdiği'),
];

function buyBlock() {
  const pr = S.price;
  const items = h('ul', { class: 'rm-list' }, INCLUDED().map(x => h('li', { text: x })));
  let body;
  if (!pr) body = h('p', { class: 'note', text: X('Не удалось загрузить цену. Обновите страницу.', 'Could not load the price. Reload the page.', 'Narxni yuklab bölmadi. Sahifani yangilang.') });
  else if (!pr.methods || !pr.methods.length) body = h('p', { class: 'rm-soon', text: X('Оплата скоро появится.', 'Payment is coming soon.', 'Tölov tez orada paydo böladi.') });
  else {
    const err = h('p', { class: 'st-err', role: 'alert' });
    const btns = pr.methods.map(m => h('button', { type: 'button', class: 'btn btn-gold', 'data-method': m,
      text: m === 'lemon'
        ? X(`Оплатить картой Visa/Mastercard ($${pr.usd})`, `Pay by Visa/Mastercard ($${pr.usd})`, `Visa/Mastercard bilan tölaş ($${pr.usd})`)
        : X(`Оплатить через Click (${money(pr.uzs)} сум)`, `Pay via Click (${money(pr.uzs)} UZS)`, `Click orqali tölaş (${money(pr.uzs)} söm)`),
      onclick: () => buy(m, btns, err) }));
    body = h('div', {}, h('div', { class: 'rm-buy-row' }, btns), err);
  }
  return h('div', { class: 'card rm-buy' },
    h('h2', { class: 'rm-h', text: X('Что входит в карту', 'What the map includes', 'Xaritaga nimalar kiradi') }), items,
    pr ? h('p', { class: 'rm-price' }, h('b', { text: '$' + pr.usd }), h('span', { text: ' ≈ ' + money(pr.uzs) + ' ' + t('sum') + ' · ' + X('за одну карту', 'per map', 'bitta xarita uçun') })) : null,
    h('p', { class: 'note', style: 'margin-top:0', text: X('Сначала оплата, потом форма с вашими данными. Карта сохраняется в кабинете навсегда. Один заказ — одна карта.', 'Payment first, then the form with your data. The map is kept in your dashboard for good. One order — one map.', 'Avval tölov, keyin maʼlumotlar formasi. Xarita kabinetda doimiy saqlanadi. Bitta buyurtma — bitta xarita.') }),
    body);
}

async function buy(method, btns, err) {
  if (S.busy) return;
  S.busy = true; err.textContent = '';
  btns.forEach(b => { b.disabled = true; });
  const r = await api('/api/roadmap/orders', { method: 'POST', body: { method } }).catch(() => ({ ok: false, status: 0, data: {} }));
  S.busy = false;
  btns.forEach(b => { b.disabled = false; });
  if (!r.ok) { err.textContent = errText(r); return; }
  const d = r.data;
  if (method === 'lemon') {
    const u = https(d.checkout_url);
    if (!u) { err.textContent = errText({ status: 502, data: {} }); return; }
    location.href = u;
    return;
  }
  const payUrl = https(d.pay && d.pay.url);
  if (payUrl) { location.href = payUrl; return; }   // Click с автоматическим подтверждением: сразу на страницу оплаты
  if (d.order) {
    // реквизиты Click теперь отдаёт сервер в списке заказов — берём оттуда
    const ok = await loadOrders();
    if (!ok || !S.orders.some(o => o.id === d.order.id)) S.orders = [Object.assign({}, d.order, d.pay ? { pay: d.pay } : {}), ...S.orders.filter(o => o.id !== d.order.id)];
    S.focus = d.order.code;
    history.replaceState(null, '', '/roadmap?order=' + encodeURIComponent(d.order.code));
    renderHome();
  }
}

// своё подтверждение отмены заказа (без confirm браузера)
function cancelBox(o, msg) {
  const box = h('div', { class: 'rm-cancel' });
  const draw = () => {
    box.replaceChildren(h('button', { type: 'button', class: 'btn btn-ghost rm-cancel-btn', text: X('Отменить заказ', 'Cancel the order', 'Buyurtmani bekor qiliş'), onclick: ask }));
  };
  const ask = () => {
    const yes = h('button', { type: 'button', class: 'btn btn-gold', text: X('Да, отменить', 'Yes, cancel', 'Ha, bekor qiliş'), onclick: async () => {
      box.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const r = await api('/api/roadmap/orders/' + encodeURIComponent(o.code) + '/cancel', { method: 'POST' }).catch(() => ({ ok: false, status: 0, data: {} }));
      if (r.ok) {
        toast(X('Заказ отменён', 'Order cancelled', 'Buyurtma bekor qilindi'));
        if (S.focus === o.code) { S.focus = ''; history.replaceState(null, '', '/roadmap'); }
        S.pollUntil = 0;
        await loadOrders();
        renderHome();
        return;
      }
      if (r.status === 409) { await loadOrders(); renderHome(); toast(X('Статус заказа уже изменился', 'The order status has already changed', 'Buyurtma holati allaqaçon özgargan')); return; }
      draw();
      msg.textContent = r.status === 404 ? errText(r) : t('err_server');
    } });
    const no = h('button', { type: 'button', class: 'btn btn-ghost', text: X('Нет', 'No', 'Yöq'), onclick: draw });
    box.replaceChildren(h('div', { class: 'rm-cancel-ask', role: 'alertdialog' },
      h('span', { text: X(`Отменить заказ ${o.code}? Если вы уже заплатили — не отменяйте.`, `Cancel order ${o.code}? If you have already paid, do not cancel.`, `${o.code} buyurtmasini bekor qilasizmi? Agar tölagan bölsangiz — bekor qilmang.`) }), yes, no));
    yes.focus();
  };
  draw();
  return box;
}

function pendingCard(o, big) {
  const pay = o.method === 'click' && o.pay ? o.pay : null;
  // ссылка, по которой оплата подтверждается сама (Lemon или Click); без неё у Click — ручной перевод по реквизитам
  const payUrl = https(o.method === 'lemon' ? o.checkout_url : pay && pay.url);
  const manual = o.method === 'click' && !payUrl;
  const msg = h('p', { class: 'note', role: 'status', style: 'margin-top:10px' });
  const check = h('button', { type: 'button', class: 'btn btn-ghost', text: X('Проверить', 'Check', 'Tekşiriş'), onclick: async () => {
    check.disabled = true;
    const ok = await loadOrders();
    check.disabled = false;
    if (!ok) { msg.textContent = t('err_server'); return; }
    const cur = S.orders.find(x => x.id === o.id);
    if (cur && cur.status === 'paid') { toast(X('Оплата подтверждена', 'Payment confirmed', 'Tölov tasdiqlandi')); renderHome(); }
    else if (cur && cur.status === 'cancelled') { renderHome(); }
    else msg.textContent = manual ? X('Оплата пока не подтверждена. Обычно это занимает до одного дня.', 'Payment is not confirmed yet. It usually takes up to a day.', 'Tölov hali tasdiqlanmadi. Odatda bir kungaça vaqt oladi.')
      : X('Оплата пока не подтверждена. Если вы уже заплатили, подождите минуту и проверьте ещё раз.', 'Payment is not confirmed yet. If you have already paid, wait a minute and check again.', 'Tölov hali tasdiqlanmadi. Agar tölagan bölsangiz, bir daqiqa kutib, yana tekşiring.');
  } });
  const info = pay && pay.info ? (https(pay.info)
    ? h('p', {}, h('a', { class: 'btn btn-gold', href: https(pay.info), target: '_blank', rel: 'noopener noreferrer', text: X('Открыть страницу оплаты', 'Open the payment page', 'Tölov sahifasini oçiş') + ' ↗' }))
    : h('div', { class: 'rm-copy-row' }, h('code', { class: 'rm-code-sm', text: String(pay.info) }), copyBtn(String(pay.info)))) : null;
  const amount = o.method === 'click' ? (pay ? pay.amount_uzs : o.amount) : null;
  return h('div', { class: 'card rm-pay' + (big ? ' rm-pay-big' : '') },
    h('h2', { class: 'rm-h', text: X('Ждём подтверждения оплаты', 'Waiting for payment confirmation', 'Tölov tasdiqlanişi kutilmoqda') }),
    manual ? h('div', {},
      amount ? h('p', { class: 'rm-sum' }, X('Сумма: ', 'Amount: ', 'Summa: '), h('b', { text: money(amount) + ' ' + t('sum') })) : null,
      info ? h('p', { class: 'note', style: 'margin:0 0 6px', text: X('Куда платить (карта или ссылка):', 'Where to pay (card or link):', 'Qayerga tölaş (karta yoki havola):') }) : h('p', { class: 'note', text: X('Реквизиты сейчас не получены. Обновите страницу или напишите нам.', 'The payment details are not available right now. Reload the page or contact us.', 'Rekvizitlar hozir olinmadi. Sahifani yangilang yoki bizga yozing.') }),
      info,
      h('p', { class: 'note', style: 'margin:14px 0 6px', text: X('Код заказа — укажите его в комментарии к переводу:', 'Order code — put it in the transfer comment:', 'Buyurtma kodi — uni pul ötkazmasi izohiga yozing:') }),
      h('div', { class: 'rm-copy-row' }, h('span', { class: 'rm-code', text: pay && pay.comment ? String(pay.comment) : o.code }), copyBtn(pay && pay.comment ? String(pay.comment) : o.code)),
      h('p', { class: 'note', text: X('После проверки оплаты (обычно в течение дня) здесь откроется форма.', 'After the payment is checked (usually within a day) the form will open here.', 'Tölov tekşirilgaç (odatda bir kun içida) bu yerda forma oçiladi.') }))
    : h('div', {},
      h('p', { text: X('Платёжная система подтвердит оплату автоматически — обычно за минуту.', 'The payment system will confirm it automatically — usually within a minute.', 'Tölov tizimi tölovni avtomatik tasdiqlaydi — odatda bir daqiqada.') }),
      amount ? h('p', { class: 'rm-sum' }, X('Сумма: ', 'Amount: ', 'Summa: '), h('b', { text: money(amount) + ' ' + t('sum') })) : null,
      h('p', { class: 'note', text: X('Код заказа: ', 'Order code: ', 'Buyurtma kodi: ') + o.code })),
    h('div', { class: 'rm-acts' },
      payUrl ? h('a', { class: 'btn btn-gold', href: payUrl, text: X('Вернуться к оплате', 'Back to payment', 'Tölovga qaytiş') + ' →' }) : null,
      check),
    msg, cancelBox(o, msg));
}

function mapsList() {
  if (!S.maps.length) return null;
  return h('div', { class: 'rm-maps' },
    h('h2', { class: 'rm-h', text: X('Мои карты', 'My maps', 'Mening xaritalarim') }),
    h('div', { class: 'res-list' }, S.maps.map(m => {
      const cs = (m.countries || []).filter(c => typeof c === 'string').map(c => flag(c) + ' ' + cname(c)).join(', ');
      return h('div', { class: 'res-item' }, h('div', { class: 'glyph', text: '№' + m.id }),
        h('div', { class: 'meta' }, h('b', { text: [m.field ? fname(m.field) : '', m.degree === 'master' ? X('Магистратура', 'Master’s', 'Magistratura') : m.degree === 'bachelor' ? X('Бакалавриат', 'Bachelor’s', 'Bakalavriat') : ''].filter(Boolean).join(' · ') || X('Дорожная карта', 'Roadmap', 'Yöl xaritasi') }),
          h('span', {}, [cs, stamp(m.created_at)].filter(Boolean).join(' · '), m.refunded ? h('em', { class: 'rm-chip rm-no rm-refchip', text: X('возврат', 'refunded', 'qaytarilgan') }) : null)),
        h('div', { class: 'actions' }, h('a', { class: 'btn btn-gold', href: '/roadmap?map=' + m.id, onclick: e => { e.preventDefault(); openMap(m.id, true); }, text: t('open') })));
    })));
}

function renderHome() {
  S.view = 'home';
  clearPoll();
  const free = freePaid();
  const focusOrder = S.focus ? S.orders.find(o => o.code === S.focus) : null;
  const nodes = [head(X('Дорожная карта', 'Roadmap', 'Yöl xaritasi'),
    X('Персональный план поступления: требования по странам, гранты, что подтянуть и этапы по неделям.', 'A personal admission plan: requirements per country, grants, what to improve and week-by-week stages.', 'Şaxsiy qabul rejasi: davlatlar talablari, grantlar, nimani yaxşilaş va haftalik bosqiçlar.'))];

  if (focusOrder && (focusOrder.used_at || focusOrder.roadmap_id) && focusOrder.roadmap_id) {
    nodes.push(h('div', { class: 'card' }, h('p', { text: X('По этому заказу карта уже создана.', 'A map has already been created for this order.', 'Bu buyurtma böyiça xarita allaqaçon yaratilgan.') }),
      h('a', { class: 'btn btn-gold', href: '/roadmap?map=' + focusOrder.roadmap_id, onclick: e => { e.preventDefault(); openMap(focusOrder.roadmap_id, true); }, text: X('Открыть карту', 'Open the map', 'Xaritani oçiş') + ' →' })));
  } else if (focusOrder && focusOrder.status === 'pending') {
    nodes.push(pendingCard(focusOrder, true));
  }
  if (free.length && !(focusOrder && focusOrder.status === 'pending')) {
    const o = (focusOrder && free.find(x => x.id === focusOrder.id)) || free[0];
    nodes.push(formBlock(o));
  } else if (!free.length) {
    const others = pending().filter(o => !(focusOrder && o.id === focusOrder.id));
    others.forEach(o => nodes.push(pendingCard(o, false)));
    if (!(focusOrder && focusOrder.status === 'pending')) nodes.push(buyBlock());
  }
  const ml = mapsList();
  if (ml) nodes.push(ml);
  setView(...nodes);
  if (focusOrder && focusOrder.status === 'pending') startPoll(focusOrder);
  gsap.from('.page-head > *, .card', { y: 24, opacity: 0, stagger: .06, duration: .8, ease: 'expo.out' });
}

// после возврата с Lemon или Click: раз в 5 секунд, до 2 минут
function startPoll(o) {
  if (o.status !== 'pending') return;
  if (!S.pollUntil) S.pollUntil = Date.now() + 120000;
  if (Date.now() >= S.pollUntil) return;
  pollTimer = setTimeout(async () => {
    if (S.view !== 'home') return;
    const ok = await loadOrders();
    const cur = S.orders.find(x => x.id === o.id);
    if (ok && cur && cur.status !== 'pending') { S.pollUntil = 0; renderHome(); return; }
    if (S.view === 'home') startPoll(o);
  }, 5000);
}

// ---------- форма ----------
const STAGES = () => [
  ['school9', X('9 класс школы', 'Grade 9', '9-sinf')], ['school10', X('10 класс школы', 'Grade 10', '10-sinf')], ['school11', X('11 класс школы', 'Grade 11', '11-sinf')],
  ['college', X('Колледж / лицей', 'College / lyceum', 'Kollej / litsey')],
  ['bachelor1', X('Бакалавриат, 1 курс', 'Bachelor’s, year 1', 'Bakalavriat, 1-kurs')], ['bachelor2', X('Бакалавриат, 2 курс', 'Bachelor’s, year 2', 'Bakalavriat, 2-kurs')],
  ['bachelor3', X('Бакалавриат, 3 курс', 'Bachelor’s, year 3', 'Bakalavriat, 3-kurs')], ['bachelor4', X('Бакалавриат, 4 курс', 'Bachelor’s, year 4', 'Bakalavriat, 4-kurs')],
  ['graduate', X('Выпускник вуза', 'University graduate', 'Oliygoh bitiruvçisi')], ['work', X('Работаю', 'Working', 'Işlayman')],
];
const stageName = k => (STAGES().find(x => x[0] === k) || [, k])[1];
const DEGREES = () => [['bachelor', X('Бакалавриат', 'Bachelor’s', 'Bakalavriat')], ['master', X('Магистратура', 'Master’s', 'Magistratura')]];
const GRANT_OPTS = () => [['need', X('Нужен: без гранта не смогу', 'Needed: I can’t go without one', 'Kerak: grantsiz öqiy olmayman')], ['want', X('Хочу попробовать', 'I’d like to try', 'Urinib körmoqçiman')], ['no', X('Не нужен', 'Not needed', 'Kerak emas')]];
const ENG = () => [['none', X('Нет сертификата', 'No certificate', 'Sertifikat yöq')], ['ielts', 'IELTS'], ['toefl', 'TOEFL iBT'], ['duolingo', 'Duolingo'], ['cefr', X('Уровень CEFR (без сертификата)', 'CEFR level (no certificate)', 'CEFR darajasi (sertifikatsiz)')]];

function intakeOptions() {
  const now = new Date(), out = [];
  for (let y = now.getFullYear(); y <= now.getFullYear() + 3; y++) {
    for (const m of ['02', '09']) {
      if (new Date(y, +m - 1, 1) > now) out.push([`${y}-${m}`, `${m === '02' ? X('Февраль', 'February', 'Fevral') : X('Сентябрь', 'September', 'Sentabr')} ${y}`]);
    }
  }
  return out;
}
const blankForm = () => ({ age: '', degree: 'bachelor', field: S.testField || '', grant: 'want', countries: [], engKind: 'none', engScore: '', gpaValue: '', gpaScale: '5',
  stage: 'school11', workYears: '0', sat: '', certs: '', intake: (intakeOptions()[1] || intakeOptions()[0] || [''])[0], hours: '10' });

function numOf(v) { const s = String(v == null ? '' : v).trim().replace(',', '.'); return s === '' ? NaN : Number(s); }

// собрать input как ждёт сервер (lib/roadmap.js); errs — ошибки по полям
function buildInput(F) {
  const errs = {}, bad = (k, msg) => { errs[k] = msg; };
  const need = X('Заполните поле', 'Fill in this field', 'Maydonni töldiring');
  const age = numOf(F.age);
  if (!Number.isInteger(age) || age < 14 || age > 60) bad('age', X('Возраст — целое число от 14 до 60', 'Age — a whole number from 14 to 60', 'Yoş — 14 dan 60 gaça butun son'));
  if (!FIELDS[F.field]) bad('field', X('Выберите направление', 'Pick a field', 'Yönalişni tanlang'));
  if (!F.countries.length) bad('countries', X('Выберите от 1 до 5 стран', 'Pick 1 to 5 countries', '1 dan 5 gaça davlat tanlang'));
  const en = { kind: F.engKind, score: null };
  if (F.engKind === 'cefr') { if (!['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(F.engScore)) bad('level.english', X('Выберите уровень', 'Pick a level', 'Darajani tanlang')); else en.score = F.engScore; }
  else if (F.engKind !== 'none') {
    const rng = { ielts: [0, 9], toefl: [0, 120], duolingo: [10, 160] }[F.engKind], s = numOf(F.engScore);
    if (!(s >= rng[0] && s <= rng[1])) bad('level.english', X(`Балл от ${rng[0]} до ${rng[1]}`, `Score from ${rng[0]} to ${rng[1]}`, `Ball ${rng[0]} dan ${rng[1]} gaça`)); else en.score = s;
  }
  const gv = numOf(F.gpaValue), sc = +F.gpaScale;
  if (!(gv > 0 && gv <= sc)) bad('level.gpa', X(`Средний балл — больше 0 и не больше ${sc}`, `Average — above 0 and at most ${sc}`, `Örtaça ball — 0 dan katta va ${sc} dan oşmasligi kerak`));
  const wy = numOf(F.workYears === '' ? '0' : F.workYears);
  if (!(wy >= 0 && wy <= 40)) bad('level.work_years', X('Стаж — от 0 до 40 лет', 'Experience — 0 to 40 years', 'Tajriba — 0 dan 40 yilgaça'));
  let sat = null;
  if (String(F.sat).trim() !== '') { sat = numOf(F.sat); if (!(sat >= 400 && sat <= 1600)) bad('level.sat', X('SAT — от 400 до 1600', 'SAT — 400 to 1600', 'SAT — 400 dan 1600 gaça')); }
  const certs = String(F.certs).split(',').map(x => x.trim()).filter(Boolean);
  if (certs.length > 20 || certs.some(c => c.length > 80)) bad('level.certs', X('Не больше 20 сертификатов, каждый до 80 символов', 'Up to 20 certificates, each up to 80 characters', '20 tagaça sertifikat, har biri 80 belgigaça'));
  if (!STAGES().some(s => s[0] === F.stage)) bad('level.stage', need);
  if (!intakeOptions().some(o => o[0] === F.intake)) bad('intake', X('Выберите начало учёбы', 'Pick a start date', 'Öqiş boşlanişini tanlang'));
  const hours = numOf(F.hours);
  if (!(hours >= 2 && hours <= 60)) bad('hours', X('Часов в неделю — от 2 до 60', 'Hours a week — 2 to 60', 'Haftasiga soat — 2 dan 60 gaça'));
  const input = { age, degree: F.degree, field: F.field, grant: F.grant, countries: F.countries.slice(),
    level: { english: en, gpa: { value: gv, scale: sc }, stage: F.stage, work_years: wy, sat, certs }, intake: F.intake, hours };
  return { input, errs };
}

function formBlock(order) {
  if (!S.form || S.formOrder !== order.code) { S.form = blankForm(); S.formOrder = order.code; }
  const F = S.form;
  const rerender = () => renderHome();
  const wrap = (name, label, ctrl, hint) => h('div', { class: 'calc-field rm-f', 'data-f': name }, h('span', { text: label }), ctrl, hint ? h('small', { class: 'rm-hint', text: hint }) : null, h('p', { class: 'st-err', role: 'alert' }));
  const pick = (key, opts, multiTo) => h('div', { class: 'chips-pick' }, opts.map(([v, label]) => {
    const on = multiTo ? F[key].includes(v) : F[key] === v;
    return h('button', { type: 'button', class: 'chip-btn' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', text: label, onclick: () => {
      if (multiTo) {
        const i = F[key].indexOf(v);
        if (i >= 0) F[key].splice(i, 1); else if (F[key].length < multiTo) F[key].push(v); else { toast(X('Не больше 5 стран', 'No more than 5 countries', '5 tadan ortiq davlat mumkin emas')); return; }
      } else F[key] = v;
      collectKeep(); rerender();
    } });
  }));
  const inp = (key, attrs) => { const e = h('input', Object.assign({ class: 'input', value: F[key], 'data-k': key }, attrs)); e.value = F[key]; e.addEventListener('input', () => { F[key] = e.value; }); return e; };
  const sel = (key, opts, empty) => {
    const e = h('select', { class: 'select', 'data-k': key }, empty ? h('option', { value: '', text: empty }) : null, opts.map(([v, l]) => h('option', { value: v, text: l })));
    e.value = F[key];
    e.addEventListener('change', () => { if (key === 'engKind') { collectKeep(); F.engKind = e.value; F.engScore = ''; rerender(); } else F[key] = e.value; });
    return e;
  };
  // направление: выбор из списка FIELDS (fieldOptions строит option из наших данных, значения экранируются)
  const fieldSel = h('select', { class: 'select', 'data-k': 'field' }, h('option', { value: '', text: X('— выбрать —', '— choose —', '— tanlang —') }));
  const seenF = new Set();
  AREAS.forEach(a => {
    const fs = a.f.filter(f => FIELDS[f] && !seenF.has(f) && seenF.add(f)).map(f => [f, tx(FIELDS[f].name)]).sort((x, y) => x[1].localeCompare(y[1], LANG));
    if (fs.length) fieldSel.append(h('optgroup', { label: tx(a.t) }, fs.map(([f, n]) => h('option', { value: f, text: n }))));
  });
  fieldSel.value = F.field;
  fieldSel.addEventListener('change', () => { F.field = fieldSel.value; });

  const engCtl = h('div', { class: 'rm-row' }, sel('engKind', ENG()),
    F.engKind === 'cefr' ? sel('engScore', ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(x => [x, x]), X('Уровень', 'Level', 'Daraja'))
      : F.engKind !== 'none' ? inp('engScore', { type: 'text', inputmode: 'decimal', placeholder: X('Балл', 'Score', 'Ball'), 'aria-label': X('Балл', 'Score', 'Ball'), maxlength: 6 }) : null);
  const gpaCtl = h('div', { class: 'rm-row' }, inp('gpaValue', { type: 'text', inputmode: 'decimal', maxlength: 6, 'aria-label': X('Средний балл', 'Average', 'Örtaça ball') }),
    sel('gpaScale', [['5', X('из 5', 'out of 5', '5 dan')], ['100', X('из 100', 'out of 100', '100 dan')], ['4', X('из 4', 'out of 4', '4 dan')]]));
  const ccs = RM_COUNTRIES;

  const msg = h('p', { class: 'st-err', role: 'alert', id: 'rm-form-err' });
  const submit = h('button', { type: 'submit', class: 'btn btn-gold btn-lg', text: X('Создать карту', 'Create the map', 'Xaritani yaratiş') + ' →' });
  const form = h('form', { class: 'card rm-form', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    collectKeep();
    const { input, errs } = buildInput(F);
    markErrors(form, errs);
    if (Object.keys(errs).length) { msg.textContent = X('Проверьте отмеченные поля.', 'Check the highlighted fields.', 'Belgilangan maydonlarni tekşiring.'); focusFirstError(form); return; }
    msg.textContent = '';
    const v = await ask(X('Проверьте данные', 'Check your data', 'Maʼlumotlarni tekşiring'),
      X('Один заказ — одна карта. Проверьте данные: после создания их нельзя изменить.', 'One order — one map. Check your data: it can’t be changed after creation.', 'Bitta buyurtma — bitta xarita. Maʼlumotlarni tekşiring: yaratilgaç özgartirib bölmaydi.'),
      [{ v: 'go', label: X('Создать карту', 'Create the map', 'Xaritani yaratiş'), gold: true }, { v: null, label: X('Назад', 'Back', 'Orqaga') }]);
    if (v !== 'go' || S.busy) return;
    S.busy = true; submit.disabled = true;
    const r = await api('/api/roadmap', { method: 'POST', body: { order_code: order.code, input } }).catch(() => ({ ok: false, status: 0, data: {} }));
    S.busy = false; submit.disabled = false;
    if (r.ok) {
      S.form = null; S.focus = '';
      toast(X('Карта готова', 'Your map is ready', 'Xarita tayyor'));
      await Promise.all([loadOrders(), loadMaps()]);
      S.map = { id: r.data.id, input: r.data.input, plan: r.data.plan, progress: {}, created_at: '', refunded: false };
      S.mapId = r.data.id; history.pushState(null, '', '/roadmap?map=' + r.data.id);
      renderMap();
      return;
    }
    const m = /^bad_input:(.+)$/.exec((r.data && r.data.error) || '');
    if (r.status === 400 && m) {
      const key = m[1];
      markErrors(form, { [key]: X('Проверьте это поле', 'Check this field', 'Bu maydonni tekşiring') });
      msg.textContent = X('Сервер не принял данные — проверьте отмеченное поле.', 'The server did not accept the data — check the highlighted field.', 'Server maʼlumotni qabul qilmadi — belgilangan maydonni tekşiring.');
      focusFirstError(form);
      return;
    }
    msg.textContent = errText(r);
    if (r.status === 402 || r.status === 409) { await Promise.all([loadOrders(), loadMaps()]); setTimeout(renderHome, 1500); }
  } },
  h('h2', { class: 'rm-h', text: X('Оплата подтверждена — расскажите о себе', 'Payment confirmed — tell us about you', 'Tölov tasdiqlandi — özingiz haqingizda yozing') }),
  h('p', { class: 'note', style: 'margin-top:0', text: X('Код заказа: ', 'Order code: ', 'Buyurtma kodi: ') + order.code }),
  h('div', { class: 'rm-warn-note', text: X('Один заказ — одна карта. Проверьте данные.', 'One order — one map. Check your data.', 'Bitta buyurtma — bitta xarita. Maʼlumotlarni tekşiring.') }),
  h('div', { class: 'rm-grid' },
    wrap('age', X('Возраст', 'Age', 'Yoş'), inp('age', { type: 'number', min: 14, max: 60, inputmode: 'numeric' })),
    wrap('degree', X('Что хотите получить', 'What you want to study', 'Nimani öqimoqçisiz'), pick('degree', DEGREES())),
    wrap('field', X('Направление', 'Field', 'Yönaliş'), fieldSel, S.fieldsFromTest && F.field === S.testField ? X('Подставлено из вашего теста — можно изменить', 'Filled in from your test — you can change it', 'Testingizdan olindi — özgartiriş mumkin') : null),
    wrap('grant', X('Грант', 'Grant', 'Grant'), pick('grant', GRANT_OPTS())),
    wrap('countries', X('Страны (от 1 до 5)', 'Countries (1 to 5)', 'Davlatlar (1 dan 5 gaça)'), h('div', { class: 'chips-pick st-countries' }, ccs.map(c => {
      const on = F.countries.includes(c.cc);
      return h('button', { type: 'button', class: 'chip-btn' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', text: `${flag(c.cc)} ${tx(c.name)}`, onclick: () => {
        const i = F.countries.indexOf(c.cc);
        if (i >= 0) F.countries.splice(i, 1); else if (F.countries.length < 5) F.countries.push(c.cc); else { toast(X('Не больше 5 стран', 'No more than 5 countries', '5 tadan ortiq davlat mumkin emas')); return; }
        collectKeep(); rerender();
      } });
    }))),
    wrap('level.english', X('Английский', 'English', 'Ingliz tili'), engCtl),
    wrap('level.gpa', X('Средний балл', 'Average grade', 'Örtaça ball'), gpaCtl),
    wrap('level.stage', X('Класс или курс сейчас', 'Current grade or year', 'Hozirgi sinf yoki kurs'), sel('stage', STAGES())),
    wrap('level.work_years', X('Стаж работы, лет', 'Work experience, years', 'Iş tajribasi, yil'), inp('workYears', { type: 'text', inputmode: 'decimal', maxlength: 5 })),
    wrap('level.sat', X('SAT (необязательно)', 'SAT (optional)', 'SAT (ixtiyoriy)'), inp('sat', { type: 'number', min: 400, max: 1600, inputmode: 'numeric' })),
    wrap('level.certs', X('Сертификаты (необязательно)', 'Certificates (optional)', 'Sertifikatlar (ixtiyoriy)'), inp('certs', { type: 'text', maxlength: 400 }), X('Через запятую: например GMAT, TestDaF, Goethe B1', 'Comma-separated, e.g. GMAT, TestDaF, Goethe B1', 'Vergul bilan: masalan GMAT, TestDaF, Goethe B1')),
    wrap('intake', X('Когда поступать', 'When to start', 'Qaçon öqişga kiriş'), sel('intake', intakeOptions())),
    wrap('hours', X('Часов в неделю на подготовку', 'Hours a week for preparation', 'Tayyorgarlikka haftasiga soat'), inp('hours', { type: 'number', min: 2, max: 60, inputmode: 'numeric' }))),
  h('div', { class: 'more-row', style: 'justify-content:flex-start' }, submit), msg);
  return form;
}

// значения полей из DOM → S.form (перед перерисовкой)
function collectKeep() {
  const F = S.form; if (!F) return;
  document.querySelectorAll('.rm-form [data-k]').forEach(el => { if (el.value !== undefined) F[el.dataset.k] = el.value; });
}
function markErrors(form, errs) {
  form.querySelectorAll('.rm-f').forEach(w => { w.classList.remove('rm-bad'); w.querySelector('.st-err').textContent = ''; });
  Object.entries(errs).forEach(([k, msg]) => {
    const w = form.querySelector(`.rm-f[data-f="${CSS.escape(k)}"]`);
    if (w) { w.classList.add('rm-bad'); w.querySelector('.st-err').textContent = msg; }
  });
}
function focusFirstError(form) {
  const w = form.querySelector('.rm-bad');
  if (w) { w.scrollIntoView({ behavior: 'smooth', block: 'center' }); const c = w.querySelector('input,select,button'); if (c) c.focus({ preventScroll: true }); }
}

// ---------- показ карты ----------
async function openMap(id, push) {
  clearPoll();
  setView(head(X('Дорожная карта', 'Roadmap', 'Yöl xaritasi')), h('div', { class: 'loader' }, h('div', { class: 'orbit' })));
  const r = await api('/api/roadmaps/' + id).catch(() => ({ ok: false, status: 0, data: {} }));
  if (!r.ok) {
    setView(head(X('Дорожная карта', 'Roadmap', 'Yöl xaritasi')), h('div', { class: 'card' }, h('p', { text: r.status === 404 ? X('Карта не найдена.', 'Map not found.', 'Xarita topilmadi.') : t('err_server') }),
      h('a', { class: 'btn btn-gold', href: '/roadmap', text: X('К моим картам', 'To my maps', 'Xaritalarim'), onclick: e => { e.preventDefault(); history.pushState(null, '', '/roadmap'); renderHome(); } })));
    return;
  }
  S.map = r.data; S.mapId = id;
  if (push) history.pushState(null, '', '/roadmap?map=' + id);
  renderMap();
}

const STATUS_MARK = { ok: ['✓', 'rm-ok'], no: ['✗', 'rm-no'], unknown: ['?', 'rm-unk'] };
const todayIso = () => new Date().toISOString().slice(0, 10);

function chipRow(items) { return h('div', { class: 'uni-tags rm-tags' }, items.filter(Boolean).map(x => h('em', { text: x }))); }
// пометки достоверности: «проверено по официальному сайту» (verified) или «уточнить» (с текстом, куда идти)
const CHECK_TXT = {
  uni: () => X('уточните на сайте вуза', 'check on the university website', 'oliygoh saytida aniqlang'),
  grant: () => X('уточните на сайте программы', 'check on the programme website', 'dastur saytida aniqlang'),
  visa: () => X('уточните на сайте посольства или консульства', 'check on the embassy or consulate website', 'elçixona yoki konsullik saytida aniqlang'),
  any: () => X('уточните на официальном сайте', 'check on the official website', 'rasmiy saytda aniqlang'),
};
const verMark = () => h('span', { class: 'rm-ver', text: '✓ ' + X('проверено по официальному сайту', 'checked against the official website', 'rasmiy sayt böyiça tekşirilgan') });
const checkTag = (kind, verified, url) => (verified ? verMark()
  : h('span', { class: 'rm-chk' }, CHECK_TXT[kind](), url && https(url) ? [' · ', ext(url, X('источник', 'source', 'manba'), '')] : null));
const sec = (title, ...kids) => h('section', { class: 'card rm-sec' }, h('h2', { class: 'rm-h', text: title }), ...kids);

function renderMap() {
  S.view = 'map';
  const m = S.map, plan = m.plan || {}, inp = m.input || plan.input || {};
  const sm = plan.summary || {};
  const nodes = [];
  nodes.push(h('div', { class: 'page-head' }, h('span', { class: 'kicker', text: 'Noventis' }),
    h('h1', { text: X('Дорожная карта', 'Roadmap', 'Yöl xaritasi') + (m.id ? ' №' + m.id : '') }),
    h('div', { class: 'rm-acts' }, h('a', { class: 'btn btn-ghost', href: '/roadmap', text: '← ' + X('Мои карты', 'My maps', 'Xaritalarim'), onclick: e => { e.preventDefault(); history.pushState(null, '', '/roadmap'); backHome(); } }),
      h('a', { class: 'btn btn-ghost', href: '/profile', text: t('to_profile') }))));
  if (m.refunded) nodes.push(h('div', { class: 'rm-banner rm-banner-warn', text: X('Заказ по этой карте возвращён. Карта остаётся для просмотра.', 'The order for this map was refunded. The map stays available to view.', 'Bu xarita uçun buyurtma qaytarilgan. Xarita köriş uçun qoladi.') }));

  nodes.push(h('p', { class: 'rm-honest', text: X('Сведения из официальных и открытых источников на 2026 год. Пункты с пометкой «уточнить» проверьте перед подачей.', 'Information from official and open sources for 2026. Check the items marked “check” before applying.', '2026-yil uçun rasmiy va oçiq manbalardagi maʼlumotlar. «Aniqlang» deb belgilangan bandlarni topşirişdan oldin tekşiring.') }));

  // шапка с вводом
  const cs =(inp.countries || []).map(c => flag(c) + ' ' + cname(c));
  const lv = inp.level || {}, en = lv.english || {};
  const enTxt = !en.kind || en.kind === 'none' ? X('нет сертификата', 'no certificate', 'sertifikat yöq') : `${{ ielts: 'IELTS', toefl: 'TOEFL', duolingo: 'Duolingo', cefr: 'CEFR' }[en.kind] || en.kind} ${en.score ?? ''}`;
  const dg = (DEGREES().find(d => d[0] === inp.degree) || [, ''])[1];
  nodes.push(h('div', { class: 'card rm-input' },
    h('div', { class: 'rm-input-top' }, h('b', { text: [fname(inp.field), dg].filter(Boolean).join(' · ') }),
      m.created_at ? h('span', { class: 'note', style: 'margin:0', text: stamp(m.created_at) }) : null),
    chipRow([cs.join(', '), inp.age ? X('возраст ', 'age ', 'yoş ') + inp.age : '', inp.intake ? X('начало ', 'start ', 'boşlaniş ') + inp.intake : '',
      `${X('грант: ', 'grant: ', 'grant: ')}${({ need: X('нужен', 'needed', 'kerak'), want: X('хочу', 'wanted', 'xohlayman'), no: X('не нужен', 'not needed', 'kerak emas') })[inp.grant] || '—'}`,
      X('английский: ', 'English: ', 'ingliz tili: ') + enTxt, lv.gpa ? `${X('ср. балл: ', 'avg: ', 'ört. ball: ')}${lv.gpa.value}/${lv.gpa.scale}` : '',
      lv.stage ? stageName(lv.stage) : '', inp.hours ? inp.hours + ' ' + X('ч/нед', 'h/week', 'soat/hafta') : ''])));

  // сводка
  if (sm && Object.keys(sm).length) {
    const feas = { ok: [X('График реальный', 'The schedule is realistic', 'Jadval real'), 'rm-ok'], tight: [X('График плотный', 'The schedule is tight', 'Jadval ziç'), 'rm-unk'], late: [X('Лучше сдвинуть поступление', 'Better move the start later', 'Qabulni keçiktirgan maʼqul'), 'rm-no'] }[sm.feasibility];
    const cell = (v, label) => h('div', { class: 'adm-card rm-stat' }, h('b', { text: String(v) }), h('span', { text: label }));
    nodes.push(sec(X('Коротко', 'In short', 'Qisqaça'),
      feas ? h('p', { class: 'rm-feas ' + feas[1], text: feas[0] }) : null,
      h('div', { class: 'adm-cards' },
        sm.weeksToIntake != null ? cell(sm.weeksToIntake, X('нед. до начала учёбы', 'weeks until the start', 'öqişgaça hafta')) : null,
        sm.earliestApplyDeadline ? cell(shortDate(sm.earliestApplyDeadline), X('ближайший срок подачи', 'earliest application deadline', 'eng yaqin topşiriş muddati')) : null,
        sm.prepWeeks != null ? cell(sm.prepWeeks, X('нед. подготовки', 'weeks of preparation', 'tayyorgarlik haftasi')) : null,
        sm.prepHours ? cell(sm.prepHours, X('часов подготовки', 'hours of preparation', 'tayyorgarlik soati')) : null,
        sm.grantsTotal != null && inp.grant !== 'no' ? cell(`${sm.grantsEligible ?? 0}/${sm.grantsTotal}`, X('грантов подходит', 'grants fit', 'grant mos')) : null,
        sm.grantsMaybe && inp.grant !== 'no' ? cell(sm.grantsMaybe, X('грантов — возможно, проверьте условие', 'grants — maybe, check the condition', 'grant — balki, şartni tekşiring')) : null,
        sm.englishNow != null || sm.englishTarget != null ? cell(`${sm.englishNow ?? '—'} → ${sm.englishTarget ?? '—'}`, X('английский (IELTS)', 'English (IELTS)', 'ingliz tili (IELTS)')) : null)));
  }

  // предупреждения
  const warns = (plan.warnings || []).slice().sort((a, b) => (b.severity === 'warn') - (a.severity === 'warn'));
  if (warns.length) nodes.push(h('div', { class: 'rm-warns' }, warns.map(w => h('div', { class: 'rm-banner ' + (w.severity === 'warn' ? 'rm-banner-warn' : 'rm-banner-info') },
    h('b', { text: w.severity === 'warn' ? '⚠ ' + X('Важно', 'Important', 'Muhim') : 'ℹ' }), h('span', { text: ' ' + P(w.text) })))));

  // требования
  (plan.requirements || []).forEach(rq => nodes.push(requirementCard(rq)));
  (plan.requirements || []).filter(rq => rq.visa).forEach(rq => nodes.push(visaCard(rq)));

  // гранты
  if (inp.grant === 'no') nodes.push(sec(X('Гранты', 'Grants', 'Grantlar'), h('p', { class: 'note', style: 'margin:0', text: X('Вы указали, что грант не нужен, поэтому гранты не считались.', 'You said no grant is needed, so grants were not calculated.', 'Siz grant kerak emasligini körsatdingiz, şuning uçun grantlar hisoblanmadi.') })));
  else if ((plan.grants || []).length) nodes.push(grantsCard(plan.grants));

  // что подтянуть
  if ((plan.gaps || []).length) nodes.push(gapsCard(plan.gaps));

  // этапы
  if ((plan.stages || []).length) nodes.push(stagesCard(plan.stages, m));

  // сроки
  if ((plan.deadlines || []).length) nodes.push(sec(X('Ключевые сроки', 'Key deadlines', 'Asosiy muddatlar'), h('div', { class: 'rm-dls' }, plan.deadlines.map(d => h('div', { class: 'st-item' },
    h('b', {}, shortDate(d.date), ' · ', P(d.title)), h('p', { text: isoDate(d.date) + (d.approx ? ' · ' + X('ориентир', 'approximate', 'taxminiy') : '') }),
    d.check ? checkTag('any', false, d.url) : (d.url ? h('p', {}, ext(d.url, X('Ссылка', 'Link', 'Havola'))) : null))))));

  // источники
  if ((plan.sources || []).length) nodes.push(sec(X('Источники', 'Sources', 'Manbalar'), h('ul', { class: 'rm-list' }, plan.sources.map(s => {
    const a = ext(s.url, P(s.what) || s.url);
    return a ? h('li', {}, a, h('span', { class: 'note', style: 'margin:0 0 0 8px', text: s.year ? String(s.year) : '' }), s.check ? h('span', { class: 'rm-chk', style: 'margin-left:8px', text: X('уточнить', 'check', 'aniqlang') }) : null) : null;
  })), h('p', { class: 'note', text: X('Пометка «✓ проверено» — пункт сверен с официальным сайтом. «Уточнить» — ориентир из открытых источников: проверьте на сайте вуза, программы или посольства.', '“✓ checked” — the item was compared with the official website. “Check” — a benchmark from open sources: confirm it on the university, programme or embassy website.', '«✓ tekşirilgan» — band rasmiy sayt bilan soliştirilgan. «Aniqlang» — oçiq manbalardagi mezon: oliygoh, dastur yoki elçixona saytida tekşiring.') })));

  clearPoll();
  app.replaceChildren(...nodes);
  window.scrollTo({ top: 0 });
  gsap.from('.page-head > *, .rm-sec, .rm-input', { y: 20, opacity: 0, stagger: .04, duration: .7, ease: 'expo.out' });
}

function requirementCard(rq) {
  const items = (rq.items || []).map(it => {
    const [mark, cls] = STATUS_MARK[it.status] || STATUS_MARK.unknown;
    return h('div', { class: 'rm-req' },
      h('span', { class: 'rm-mark ' + cls, 'aria-label': { ok: X('есть', 'have it', 'bor'), no: X('нет', 'missing', 'yöq'), unknown: X('уточнить', 'to check', 'aniqlaş kerak') }[it.status] || '', text: mark }),
      h('div', { class: 'rm-req-body' },
        h('b', {}, P(it.title), it.optional ? h('em', { class: 'rm-opt', text: X('по желанию', 'optional', 'ixtiyoriy') }) : null),
        it.need ? h('p', { text: P(it.need) }) : null,
        it.detail ? h('p', { class: 'rm-detail ' + cls, text: P(it.detail) }) : null,
        Array.isArray(it.list) && it.list.length ? h('ul', { class: 'rm-list rm-sm' }, it.list.map(d => h('li', { text: P(d.text) }))) : null,
        it.url ? h('p', {}, ext(it.url, X('Подробнее', 'More', 'Batafsil'))) : null,
        it.verified ? verMark() : (it.check ? checkTag(it.id === 'funds' ? 'visa' : 'uni', false) : null)));
  });
  return sec(`${flag(rq.cc)} ${P(rq.name) || cname(rq.cc)}`,
    chipRow([rq.intake ? X('начало учёбы: ', 'start: ', 'boşlanişi: ') + isoDate(rq.intake) : '', rq.applyDeadline ? X('подача до: ', 'apply by: ', 'topşiriş: ') + isoDate(rq.applyDeadline) : '']),
    h('div', { class: 'rm-reqs' }, items),
    rq.src ? h('p', { class: 'note' }, ext(rq.src, X('Официальный источник', 'Official source', 'Rasmiy manba'), ''), rq.verified ? h('span', { style: 'margin-left:8px' }, verMark()) : (rq.check ? h('span', { style: 'margin-left:8px' }, checkTag('uni', false)) : null)) : null);
}

function visaCard(rq) {
  const v = rq.visa;
  return sec(`${X('Виза', 'Visa', 'Viza')}: ${flag(rq.cc)} ${P(rq.name) || cname(rq.cc)}`,
    h('div', { class: 'st-item' },
      v.exempt ? h('p', { style: 'margin:0 0 8px' }, h('span', { class: 'rm-chip rm-ok', text: X('виза не нужна', 'no visa needed', 'viza kerak emas') })) : null,
      h('b', { text: P(v.type) }),
      v.where ? h('p', { text: (v.exempt ? '' : X('Куда подавать: ', 'Where to apply: ', 'Qayerga topşiriş: ')) + P(v.where) }) : null),
    v.exempt ? null : chipRow([Array.isArray(v.procWeeks) ?`${X('рассмотрение: ', 'processing: ', 'körib çiqiş: ')}${v.procWeeks[0]}–${v.procWeeks[1]} ${X('нед.', 'wk', 'hafta')}` : '',
      v.startBeforeWeeks != null ? `${X('начинать за ', 'start ', 'boşlaş: ')}${v.startBeforeWeeks} ${X('нед. до старта', 'weeks before the start', 'hafta oldin')}` : '']),
    Array.isArray(v.docs) && v.docs.length ? h('div', { class: 'st-group' }, h('h3', { text: X('Документы', 'Documents', 'Hujjatlar') }), h('ul', { class: 'rm-list rm-sm' }, v.docs.map(d => h('li', { text: P(d) })))) : null,
    v.funds && !v.exempt ? h('div', { class: 'st-item' }, h('b', { text: X('Подтверждение средств', 'Proof of funds', 'Mablağ tasdiği') }), h('p', { text: P(v.funds) + (v.fundsUsd ? ` (~$${money(v.fundsUsd)})` : '') }),
      (v.verifiedFields || []).includes('funds') ? h('p', {}, verMark()) : null) : null,
    v.fee && !v.exempt ? h('div', { class: 'st-item' }, h('b', { text: X('Сбор', 'Fee', 'Yiğim') }), h('p', { text: P(v.fee) })) : null,
    h('p', { class: 'note' }, ext(v.url, X('Официальный источник', 'Official source', 'Rasmiy manba'), ''),
      v.verified ? h('span', { style: 'margin-left:8px' }, verMark()) : (v.check ? h('span', { style: 'margin-left:8px' }, checkTag('visa', false)) : null)));
}

function grantsCard(grants) {
  const label = { eligible: [X('подходите', 'you qualify', 'mos kelasiz'), 'rm-ok'], maybe: [X('возможно подходите — проверьте условие', 'you may qualify — check the condition', 'balki mos kelarsiz — şartni tekşiring'), 'rm-maybe'], passed: [X('срок прошёл', 'deadline passed', 'muddat ötgan'), 'rm-unk'], ineligible: [X('не подходите', 'not eligible', 'mos kelmaysiz'), 'rm-no'] };
  return sec(X('Гранты', 'Grants', 'Grantlar'), h('div', { class: 'rm-grants' }, grants.map(g => {
    const [lb, cls] = label[g.status] || label.ineligible;
    return h('div', { class: 'st-item rm-grant' },
      h('div', { class: 'rm-grant-top' }, h('b', { text: P(g.name) }), h('span', { class: 'rm-chip ' + cls, text: lb })),
      Array.isArray(g.countries) && g.countries.length ? h('p', { class: 'note', style: 'margin:4px 0 0', text: g.countries.map(cname).join(', ') }) : null,
      g.covers ? h('p', { text: X('Что покрывает: ', 'Covers: ', 'Nimani qoplaydi: ') + P(g.covers) }) : null,
      g.lang ? h('p', { text: X('Требования: ', 'Requirements: ', 'Talablar: ') + P(g.lang) }) : null,
      (g.reasons || []).length ? h('ul', { class: 'rm-list rm-sm ' + (g.status === 'ineligible' ? 'rm-reasons-no' : g.status === 'maybe' ? 'rm-reasons-maybe' : '') }, g.reasons.map(r => h('li', { text: P(r.text) }))) : null,
      g.start ? h('p', { class: 'rm-detail', text: X('Начало учёбы по программе: ', 'Study starts under the programme: ', 'Dastur böyiça öqiş boşlanişi: ') + isoDate(g.start)
        + (g.startAligned === false ? ' — ' + X('не совпадает с выбранным вами началом', 'differs from the start you chose', 'siz tanlagan boşlanişdan farq qiladi') : '') }) : null,
      g.deadline ? h('p', { class: 'rm-detail', text: (g.status === 'passed' ? X('Срок этого набора: ', 'This round’s deadline: ', 'Bu qabul muddati: ') : X('Подать до: ', 'Apply by: ', 'Topşiriş muddati: ')) + isoDate(g.deadline)
        + (g.deadlineApprox ? ' (' + X('ориентир', 'approximate', 'taxminiy') + ')' : '') }) : null,
      g.deadlineText ? h('p', { class: 'note', style: 'margin:4px 0 0', text: P(g.deadlineText) }) : null,
      g.note ? h('p', { class: 'note', style: 'margin:6px 0 0', text: P(g.note) }) : null,
      g.verified ? h('p', {}, verMark(), ' ', ext(g.url, X('Сайт программы', 'Programme site', 'Dastur sayti'))) : (g.check ? checkTag('grant', false, g.url) : (g.url ? h('p', {}, ext(g.url, X('Сайт программы', 'Programme site', 'Dastur sayti'))) : null)));
  })));
}

function gapsCard(gaps) {
  return sec(X('Что подтянуть', 'What to improve', 'Nimani yaxşilaş'), h('div', { class: 'rm-gaps' }, gaps.map(g => h('div', { class: 'st-item' },
    h('b', {}, P(g.skill), g.optional ? h('em', { class: 'rm-opt', text: X('по желанию', 'optional', 'ixtiyoriy') }) : null),
    h('p', { class: 'rm-gap-line' }, h('span', { text: P(g.from) }), h('i', { text: ' → ' }), h('b', { text: P(g.to) })),
    chipRow([g.hoursRange ? `~${g.hoursRange[0]}–${g.hoursRange[1]} ${X('ч', 'h', 'soat')}` : g.hours ? `~${g.hours} ${X('ч', 'h', 'soat')}` : '', g.weeks ? `~${g.weeks} ${X('нед.', 'weeks', 'hafta')}` : '', g.hoursPerWeek ? `${g.hoursPerWeek} ${X('ч/нед', 'h/week', 'soat/hafta')}` : '',
      g.parallel ? X('параллельно с остальным', 'in parallel with the rest', 'boşqalar bilan parallel') : '']),
    g.note ? h('p', { text: P(g.note) }) : null,
    h('div', {}, (g.src || []).map((u, i) => ext(u, X('Источник', 'Source', 'Manba') + (g.src.length > 1 ? ' ' + (i + 1) : ''), 'rm-link rm-link-sp'))),
    g.check ? checkTag('any', false) : null))));
}

// прогресс: ключ задачи — `${stage.key}:${индекс}`
function progOf(m) { return m.progress && typeof m.progress === 'object' ? m.progress : (m.progress = {}); }
async function saveProgress() {
  if (progSaving) { progDirty = true; return; }
  progSaving = true;
  const id = S.mapId, snap = Object.assign({}, progOf(S.map));
  const r = await api('/api/roadmaps/' + id, { method: 'PATCH', body: { progress: snap } }).catch(() => ({ ok: false, data: {} }));
  progSaving = false;
  if (!r.ok) toast(X('Не удалось сохранить отметку', 'Could not save the tick', 'Belgini saqlab bölmadi'));
  if (progDirty) { progDirty = false; saveProgress(); }
}
function stagesCard(stages, m) {
  const prog = progOf(m), today = todayIso();
  const total = stages.reduce((n, s) => n + (s.tasks || []).length, 0);
  const count = () => Object.keys(prog).filter(k => prog[k]).length;
  const meter = h('div', { class: 'meter', style: 'margin:0 0 18px' }, h('div', { class: 'bar' }, h('span', { style: 'width:0' })), h('b', { text: '' }));
  const paint = () => {
    const done = Math.min(count(), total), pct = total ? Math.round(done / total * 100) : 0;
    meter.querySelector('span').style.width = pct + '%'; meter.querySelector('b').textContent = `${done}/${total}`;
    meter.setAttribute('aria-label', X('Выполнено ', 'Done ', 'Bajarildi ') + pct + '%');
  };
  const list = h('div', { class: 'rm-time' }, stages.map(st => {
    const now = st.from <= today && today <= st.to;
    const tasks = (st.tasks || []).map((tk, i) => {
      const key = `${st.key}:${i}`;
      const cb = h('input', { type: 'checkbox', class: 'rm-cb' }); cb.checked = !!prog[key];
      const row = h('label', { class: 'rm-task' + (prog[key] ? ' done' : '') }, cb,
        h('span', { class: 'rm-task-body' }, h('b', { text: P(tk.title) }), tk.detail ? h('small', { text: P(tk.detail) }) : null,
          tk.due || tk.link ? h('span', { class: 'rm-task-meta' }, tk.due ? h('em', { class: tk.due < today && !prog[key] ? 'rm-late' : '', text: X('до ', 'by ', 'gaça ') + shortDate(tk.due) }) : null,
            tk.link ? ext(tk.link, X('Ссылка', 'Link', 'Havola')) : null) : null));
      cb.addEventListener('change', () => {
        if (cb.checked) prog[key] = true; else delete prog[key];
        row.classList.toggle('done', cb.checked);
        paint(); saveProgress();
      });
      const lnk = row.querySelector('a'); if (lnk) lnk.addEventListener('click', e => e.stopPropagation());
      return row;
    });
    return h('div', { class: 'rm-stage' + (now ? ' now' : '') }, h('span', { class: 'rm-dot' }),
      h('div', { class: 'rm-stage-head' }, h('b', { text: P(st.title) }), now ? h('em', { class: 'rm-nowtag', text: X('сейчас', 'now', 'hozir') }) : null,
        h('span', { class: 'note', style: 'margin:0', text: `${shortDate(st.from)} — ${shortDate(st.to)}` })),
      h('div', { class: 'rm-tasks' }, tasks));
  }));
  paint();
  return sec(X('Этапы по неделям', 'Stages week by week', 'Haftalik bosqiçlar'), meter, list);
}

async function backHome() {
  await Promise.all([loadOrders(), loadMaps()]);
  renderHome();
}

// ---------- запуск ----------
function route() {
  const p = new URLSearchParams(location.search);
  const mid = +p.get('map');
  S.focus = (p.get('order') || '').toUpperCase().slice(0, 12);
  if (mid > 0) return openMap(mid, false);
  renderHome();
}
addEventListener('popstate', () => { if (S.me) route(); });
document.addEventListener('langchange', () => {
  if (!S.me) return loginBoxOrNothing();
  if (S.view === 'map' && S.map) return renderMap();
  if (S.view === 'home') { collectKeep(); renderHome(); }
});
function loginBoxOrNothing() { if (S.view === 'guest') loginBox(); }

document.addEventListener('DOMContentLoaded', async () => {
  if (isHidden('roadmap')) return; // раздел скрыт до выкладки сервера, common.js уже уводит на главную
  app.replaceChildren(h('div', { class: 'loader' }, h('div', { class: 'orbit' })));
  await whenMe();
  if (!ME) { S.view = 'guest'; return loginBox(); }
  S.me = ME;
  try { Object.keys(localStorage).filter(k => k.startsWith('nv_pay_')).forEach(k => localStorage.removeItem(k)); } catch {} // реквизиты теперь с сервера
  const [pr] = await Promise.all([api('/api/roadmap/price').catch(() => ({ ok: false, data: {} })), loadOrders(), loadMaps(), (async () => {
    // направление из последнего теста — как в start.js
    const r = await api('/api/results').catch(() => ({ ok: false, data: {} }));
    const last = (r.data.results || []).find(x => x.category === 'university' && x.summary && Array.isArray(x.summary.fields) && x.summary.fields.length);
    const fs = last ? last.summary.fields.filter(f => FIELDS[f.id]) : [];
    if (fs.length) { S.testField = fs[0].id; S.fieldsFromTest = true; }
  })()]);
  S.price = pr.ok ? pr.data : null;
  route();
});
