// Общая оценка шанса поступления: один вуз + баллы → «с запасом / реально / мечта» и чего не хватает.
// Используют /chances (chances.js) и /start (start.js), чтобы логика была в одном месте.
// Нужны (подключать раньше): common.js (t), unis-data.js (UNIS: строка [название, страна, IELTS, SAT, балл, сложность, пометки, ...]).
// Баллы клиента лежат в localStorage 'kj_chances' (их пишут /chances, /grades, кабинет и форма в /start).
const CH_STORE = 'kj_chances';

function judge(u, me) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Пометка вуза — один код ('', 'f', 's', 'sat', 'ru'); сравниваем целиком, а не подстроку.
  const hasFlag = f => u[6].split(/[\s,]+/).includes(f);
  const [, , reqI, reqS, reqG, tier] = u;
  const notes = [], gaps = [];
  let blocked = false;
  if (reqI && (me.ielts == null || me.ielts < reqI)) { notes.push(`${t('ch_need_ielts')} ${reqI.toFixed(1)}`); gaps.push('ielts'); blocked = true; }
  if (hasFlag('ru') && !me.ru) { notes.push(t('ch_need_ru')); gaps.push('ru'); blocked = true; }
  if (hasFlag('sat') && me.sat == null) { notes.push(t('ch_need_sat')); gaps.push('sat'); blocked = true; }
  if (hasFlag('f')) notes.push(t('ch_found'));
  if (hasFlag('s')) notes.push(t('ch_kolleg'));
  if (tier === 1) notes.push(t('ch_lottery'));

  let m = (me.gpa - reqG) * 2 + [0, .3, .8, 1.5][me.olymp];
  if (reqI && me.ielts != null) m += clamp(me.ielts - reqI, -2, 1.5);
  if (reqS) m += me.sat != null ? clamp((me.sat - reqS) / 100, -3, 1.5) : (tier <= 2 ? -.5 : 0);
  if (!blocked && m < -1) gaps.push('gpa');

  let cat;
  if (blocked || tier === 1) cat = 'reach';
  else if (tier === 2) cat = m >= 1 ? 'match' : 'reach';
  else if (tier === 3) cat = m >= 1 ? 'safe' : m >= -.3 ? 'match' : 'reach';
  else cat = m >= 0 ? 'safe' : m >= -1 ? 'match' : 'reach';
  return { cat, m, notes, gaps };
}

// ---------- баллы клиента в браузере ----------
// Формат kj_chances (строки, как в форме /chances): { ielts: '6.5'|'', sat: '1400'|'', gpa: '4.5', olymp: '0'..'3', ru: bool, field: '' }
function chancesLoad() {
  try { const s = JSON.parse(localStorage.getItem(CH_STORE) || 'null'); return s && typeof s === 'object' ? s : null; } catch { return null; }
}
// Баллы есть, если сохранён средний балл (без него оценить вуз нельзя)
const chancesHas = s => !!s && s.gpa !== undefined && s.gpa !== null && s.gpa !== '' && Number(s.gpa) >= 3 && Number(s.gpa) <= 5;
// Сохранённое → объект «я» для judge()
function chancesMe(s) {
  s = s || {};
  const sat = parseInt(s.sat, 10);
  const ol = Number(s.olymp);
  return {
    ielts: s.ielts !== undefined && s.ielts !== '' && s.ielts !== null && !isNaN(Number(s.ielts)) ? Number(s.ielts) : null,
    sat: sat >= 400 && sat <= 1600 ? sat : null,
    gpa: Number(s.gpa),
    olymp: ol >= 0 && ol <= 3 ? Math.round(ol) : 0,
    ru: !!s.ru,
    field: s.field || '',
  };
}
// Дописать поля к сохранённому, остальные не трогать
function chancesSave(patch) {
  let cur = chancesLoad() || {};
  try { localStorage.setItem(CH_STORE, JSON.stringify({ ielts: '', sat: '', olymp: '0', ru: false, field: '', ...cur, ...patch })); } catch {}
}

// Какому пункту «чего не хватает» соответствуют курсы (ключ курса из start-data.js COURSES[].key); для остальных курсов нет
const GAP_COURSE_KEY = { ielts: 'ielts', sat: 'sat' };
