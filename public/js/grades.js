// Конвертер оценок: школьный балл → GPA / немецкая оценка / вузы; IELTS ↔ TOEFL ↔ CEFR; перенос в калькулятор шансов.
// Расчёты — чистые функции (без DOM), чтобы их можно было проверить отдельно.
// Таблицы английского — ETS «Compare scores» (https://www.ets.org/toefl/score-users/ibt/compare-scores.html), тесты с 21.01.2026.

// A) [IELTS, новый TOEFL 1–6, CEFR по шкале IELTS (D)] — от большего к меньшему
const GR_IELTS = [
  [9, 6, 'C2'], [8.5, 6, 'C2'], [8, 6, 'C1'], [7.5, 5.5, 'C1'], [7, 5, 'C1'], [6.5, 4.5, 'B2'],
  [6, 4, 'B2'], [5.5, 3.5, 'B2'], [5, 2.5, 'B1'], [4.5, 2, 'B1'], [4, 1.5, 'B1'],
];
// B + C) [новый TOEFL 1–6, старый 0–120 от, до, CEFR по шкале нового TOEFL]
const GR_T6 = [
  [6, 114, 120, 'C2'], [5.5, 107, 113, 'C1'], [5, 95, 106, 'C1'], [4.5, 86, 94, 'B2'], [4, 72, 85, 'B2'],
  [3.5, 58, 71, 'B1'], [3, 44, 57, 'B1'], [2.5, 34, 43, 'A2'], [2, 24, 33, 'A2'], [1.5, 12, 23, 'A1'], [1, 0, 11, 'A1'],
];

function grClamp(x, a, b) { return Math.min(b, Math.max(a, x)); }

// GPA США ≈ балл − 1, в пределах 0–4 (приблизительно)
function grGpaUS(g) { return grClamp(g - 1, 0, 4); }

// Немецкая оценка (модифицированная баварская формула), второй знак отбрасывается; null — ниже 3, не сдано
function grGerman(g) {
  if (g < 3) return null;
  const x = 1 + 3 * (5 - Math.min(g, 5)) / (5 - 3);
  return Math.floor(x * 10 + 1e-9) / 10;
}

// вузы из базы с минимальным баллом не выше g
function grUnisByGrade(g, unis) {
  return unis.filter(u => u[4] <= g + 1e-9).length;
}

// строка таблицы по IELTS / по новому TOEFL
function grRowByIelts(v) { return GR_IELTS.find(r => r[0] === v) || null; }
function grRowByT6(v) { return GR_T6.find(r => r[0] === v) || null; }

// IELTS → новый TOEFL 1–6
function grT6FromIelts(v) { const r = grRowByIelts(v); return r ? r[1] : null; }

// новый TOEFL 1–6 → IELTS (осторожно): самый низкий IELTS с этим баллом; иначе самый высокий IELTS с баллом ниже; ниже 1.5 — null
function grIeltsFromT6(x) {
  if (!Number.isFinite(x)) return null;
  const exact = GR_IELTS.filter(r => r[1] === x);
  if (exact.length) return exact[exact.length - 1][0];
  const lower = GR_IELTS.find(r => r[1] < x);   // список идёт от большего IELTS к меньшему
  return lower ? lower[0] : null;
}

// старый TOEFL 0–120 → новый 1–6 (напрямую)
function grT6FromOld(x) {
  if (!Number.isFinite(x)) return null;
  x = grClamp(Math.round(x), 0, 120);
  const r = GR_T6.find(r => x >= r[1] && x <= r[2]);
  return r ? r[0] : null;
}

// вузы, где указан IELTS: подходящие / все с требованием
function grIeltsUnis(ielts, unis) {
  const all = unis.filter(u => u[2] != null);
  return { ok: ielts == null ? 0 : all.filter(u => u[2] <= ielts).length, all: all.length };
}

// следующая ступень IELTS (+0.5), до 9
function grNextIelts(v) { return v == null ? 4 : v >= 9 ? null : v + 0.5; }

// что записать в kj_chances (gpa: 3–5, шаг 0.1, строкой; ielts строкой, как в списке калькулятора шансов)
function grChancesPatch(g, ielts) {
  const gg = grClamp(Math.round(g * 10) / 10, 3, 5);
  return { gpa: gg.toFixed(1), ielts: String(ielts) };
}

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const T3 = (ru, en, uz) => tx({ ru, en, uz });
  const num = (x, d) => { const s = Number(x).toFixed(d); return LANG === 'en' ? s : s.replace('.', ','); };
  const oldTxt = r => r ? r[1] + '–' + r[2] : '—';
  let grade = 4.5;
  let exam = 'ielts';   // ielts | t6 | t120
  let ielts = 6.5;      // эквивалент в IELTS (null — ниже 4.0)
  let t6 = 4.5;         // эквивалент в новом TOEFL (null — не определён)

  const tile = (label, value, hint) => `<div class="gr-tile"><small>${label}</small><b>${value}</b>${hint ? `<small>${hint}</small>` : ''}</div>`;

  function renderStatic() {
    document.title = T3('Noventis — конвертер оценок', 'Noventis — grade converter', 'Noventis — baholar konverteri');
    $('gTitle').textContent = T3('Конвертер оценок', 'Grade converter', 'Baholar konverteri');
    $('gLead').textContent = T3('Переведи школьный балл и результат английского в привычные для вузов шкалы.', 'Convert your school grade and English score to the scales universities use.', 'Maktab bahosi va ingliz tili natijasini oliygohlar ishlatadigan shkalalarga oʻtkazing.');
    $('sTitle').textContent = T3('Школьный балл', 'School grade', 'Maktab bahosi');
    $('sLabel').textContent = T3('Средний балл (2–5)', 'Average grade (2–5)', 'Oʻrtacha baho (2–5)');
    $('eTitle').textContent = T3('Английский', 'English', 'Ingliz tili');
    $('eExamL').textContent = T3('Экзамен', 'Exam', 'Imtihon');
    $('eValL').textContent = T3('Результат', 'Score', 'Natija');
    $('toCh').textContent = T3('Перенести в калькулятор шансов', 'Send to the chances calculator', 'Imkoniyat kalkulyatoriga oʻtkazish');
    $('tSum').textContent = T3('Полная таблица соответствия', 'Full conversion table', 'Toʻliq moslik jadvali');
    $('gSrc').innerHTML = T3(
      'Источник: <a href="https://www.ets.org/toefl/score-users/ibt/compare-scores.html" target="_blank" rel="noopener">ETS, «Compare scores»</a>, новая шкала TOEFL 1–6 действует с 21.01.2026. Это ориентир, а не официальный перевод. IELTS эту таблицу не подтверждал. Вузы ставят отдельные требования для каждого экзамена — смотри их сайты.',
      'Source: <a href="https://www.ets.org/toefl/score-users/ibt/compare-scores.html" target="_blank" rel="noopener">ETS, “Compare scores”</a>. The new TOEFL 1–6 scale applies from 21 January 2026. This is a rough guide, not an official conversion. IELTS has not confirmed this table. Universities set separate requirements for each exam, so check their sites.',
      'Manba: <a href="https://www.ets.org/toefl/score-users/ibt/compare-scores.html" target="_blank" rel="noopener">ETS, “Compare scores”</a>. TOEFL ning yangi 1–6 shkalasi 2026-yil 21-yanvardan amal qiladi. Bu rasmiy emas, taxminiy yoʻl-yoʻriq. IELTS bu jadvalni tasdiqlamagan. Oliygohlar har bir imtihon uchun alohida talab qoʻyadi — ularning saytlarini tekshiring.');
    $('eExam').innerHTML = [['ielts', 'IELTS'], ['t6', T3('TOEFL 1–6 (с 2026)', 'TOEFL 1–6 (from 2026)', 'TOEFL 1–6 (2026-yildan)')], ['t120', T3('TOEFL 0–120 (до 2026)', 'TOEFL 0–120 (before 2026)', 'TOEFL 0–120 (2026-yilgacha)')]]
      .map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
    $('eExam').value = exam;
    fillValueControl();
    $('tBox').innerHTML =
      `<table class="gr-table"><thead><tr><th>IELTS</th><th>TOEFL 1–6</th><th>CEFR (IELTS)</th></tr></thead><tbody>`
      + GR_IELTS.map(r => `<tr data-i="${r[0]}"><td>${num(r[0], 1)}</td><td>${num(r[1], 1)}</td><td>${r[2]}</td></tr>`).join('')
      + `</tbody></table><table class="gr-table" style="margin-top:16px"><thead><tr><th>TOEFL 1–6</th><th>TOEFL 0–120</th><th>CEFR (TOEFL)</th></tr></thead><tbody>`
      + GR_T6.map(r => `<tr data-t="${r[0]}"><td>${num(r[0], 1)}</td><td>${oldTxt(r)}</td><td>${r[3]}</td></tr>`).join('')
      + '</tbody></table>';
  }

  function fillValueControl() {
    const sel = $('eSel'), n = $('eNum');
    if (exam === 'ielts') {
      sel.hidden = false; n.hidden = true;
      sel.innerHTML = GR_IELTS.map(r => `<option value="${r[0]}">${num(r[0], 1)}</option>`).join('');
      sel.value = String(ielts == null ? 4 : ielts);
    } else if (exam === 't6') {
      sel.hidden = false; n.hidden = true;
      sel.innerHTML = GR_T6.map(r => `<option value="${r[0]}">${num(r[0], 1)}</option>`).join('');
      sel.value = String(t6 == null ? 4.5 : t6);
    } else {
      sel.hidden = true; n.hidden = false;
      const r = grRowByT6(t6);
      if (r) n.value = Math.round((r[1] + r[2]) / 2);
    }
  }

  function renderEnglish() {
    if (exam === 'ielts') { ielts = Number($('eSel').value); t6 = grT6FromIelts(ielts); }
    else if (exam === 't6') { t6 = Number($('eSel').value); ielts = grIeltsFromT6(t6); }
    else { const v = $('eNum').value; t6 = v === '' ? null : grT6FromOld(Number(v)); ielts = t6 == null ? null : grIeltsFromT6(t6); }
    const rI = ielts == null ? null : grRowByIelts(ielts);
    const rT = t6 == null ? null : grRowByT6(t6);
    const iu = grIeltsUnis(ielts, UNIS);
    const nx = grNextIelts(ielts);
    const nxu = nx == null ? null : grIeltsUnis(nx, UNIS);
    const below = T3('ниже 4.0', 'below 4.0', '4.0 dan past').replace('.', LANG === 'en' ? '.' : ',');
    // CEFR — по шкале того экзамена, который ввёл ученик; второй показываем мелко, если он другой
    const cefr = exam === 'ielts' ? (rI && rI[2]) : (rT && rT[3]);
    const other = exam === 'ielts' ? (rT && rT[3]) : (rI && rI[2]);
    const cefrHint = other && other !== cefr
      ? (exam === 'ielts' ? T3(`По шкале нового TOEFL: ${other}.`, `On the new TOEFL scale: ${other}.`, `Yangi TOEFL shkalasi boʻyicha: ${other}.`)
        : T3(`По шкале IELTS: ${other}.`, `On the IELTS scale: ${other}.`, `IELTS shkalasi boʻyicha: ${other}.`)) : '';
    $('eOut').innerHTML =
      tile('IELTS', ielts == null ? below : num(ielts, 1), exam === 'ielts' ? '' : T3('Осторожная оценка: берём самый низкий IELTS с этим баллом.', 'Cautious estimate: the lowest IELTS with this score.', 'Ehtiyotkor baho: shu ball uchun eng past IELTS olinadi.'))
      + tile('CEFR', cefr || '—', cefrHint)
      + tile(T3('TOEFL новая шкала (1–6)', 'TOEFL new scale (1–6)', 'TOEFL yangi shkala (1–6)'), t6 == null ? '—' : num(t6, 1))
      + tile(T3('TOEFL старая шкала (0–120)', 'TOEFL old scale (0–120)', 'TOEFL eski shkala (0–120)'), oldTxt(rT))
      + tile(T3('Вузы, где нужен IELTS', 'Universities that ask for IELTS', 'IELTS talab qilinadigan oliygohlar'), `${iu.ok} / ${iu.all}`,
        T3('Вузы с указанным IELTS, где он не выше твоего.', 'Universities with a stated IELTS that is not above yours.', 'IELTS koʻrsatilgan va sizniki yetarli boʻlgan oliygohlar.'))
      + tile(T3('Следующая ступень', 'Next step', 'Keyingi bosqich'), nx == null ? '—' : `IELTS ${num(nx, 1)}`,
        nxu ? T3(`Откроет ещё вузов: +${nxu.ok - iu.ok}.`, `Opens more universities: +${nxu.ok - iu.ok}.`, `Yana oliygohlar ochiladi: +${nxu.ok - iu.ok}.`) : T3('Это максимум.', 'This is the maximum.', 'Bu maksimum.'));
    $('toCh').disabled = ielts == null;
    document.querySelectorAll('#tBox tr[data-i]').forEach(tr => tr.classList.toggle('on', ielts != null && Number(tr.dataset.i) === ielts));
    document.querySelectorAll('#tBox tr[data-t]').forEach(tr => tr.classList.toggle('on', t6 != null && Number(tr.dataset.t) === t6));
  }

  function renderGrade() {
    const g = grade;
    const de = grGerman(g);
    const n = grUnisByGrade(g, UNIS), up = grUnisByGrade(g + 0.1, UNIS);
    const sep = s => LANG === 'en' ? s : s.replace('.', ',');
    $('sOut').innerHTML =
      tile(T3('GPA США (приблизительно)', 'US GPA (approximate)', 'AQSh GPA (taxminan)'), num(grGpaUS(g), 2) + ' / ' + num(4, 2),
        T3('Вузы и оценщики (например WES) считают по-своему.', 'Universities and evaluators such as WES use their own methods.', 'Oliygohlar va baholovchilar (masalan, WES) oʻz usulida hisoblaydi.'))
      + tile(T3('Германия (1,0 — лучшая)', 'Germany (1.0 is best)', 'Germaniya (1,0 — eng yaxshi)'), de == null ? sep(T3('> 4,0, не сдано', '> 4.0, fail', '> 4,0, oʻtmagan')) : num(de, 1),
        T3('Модифицированная баварская формула, второй знак отбрасывается.', 'Modified Bavarian formula, the second decimal is cut off.', 'Oʻzgartirilgan Bavariya formulasi, ikkinchi raqam tashlab yuboriladi.'))
      + tile(T3('Вузы из базы', 'Universities in our base', 'Bazadagi oliygohlar'), `${n} / ${UNIS.length}`,
        T3(`При балле на 0,1 выше: ${up} (+${up - n}).`, `With a grade 0.1 higher: ${up} (+${up - n}).`, `Baho 0,1 yuqori boʻlsa: ${up} (+${up - n}).`));
    $('sNote').textContent = T3('Это ориентир: у каждого вуза и страны свои правила пересчёта.', 'This is only a guide: each university and country has its own rules.', 'Bu faqat yoʻl-yoʻriq: har bir oliygoh va davlatning oʻz qoidalari bor.');
  }

  function setGrade(v, fromNum) {
    grade = grClamp(v, 2, 5);
    $('gRange').value = grade;
    if (!fromNum) $('gNum').value = String(Math.round(grade * 100) / 100);
    renderGrade();
  }

  $('gNum').addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    if (Number.isFinite(v) && v >= 2 && v <= 5) setGrade(v, true);
  });
  $('gNum').addEventListener('change', e => { const v = parseFloat(e.target.value); setGrade(Number.isFinite(v) ? v : grade); });
  $('gRange').addEventListener('input', e => setGrade(parseFloat(e.target.value)));
  $('eExam').addEventListener('change', e => { exam = e.target.value; fillValueControl(); renderEnglish(); });
  $('eSel').addEventListener('change', renderEnglish);
  $('eNum').addEventListener('input', renderEnglish);

  $('toCh').addEventListener('click', () => {
    if (ielts == null) return;
    const patch = grChancesPatch(grade, ielts);
    try {
      let cur = {};
      try { cur = JSON.parse(localStorage.getItem('kj_chances') || '{}') || {}; } catch {}
      localStorage.setItem('kj_chances', JSON.stringify({ ielts: '', sat: '', olymp: '', ru: false, field: '', ...cur, ...patch }));
    } catch {}
    location.href = '/chances';
  });

  document.addEventListener('langchange', () => { renderStatic(); renderGrade(); renderEnglish(); });

  document.addEventListener('DOMContentLoaded', async () => {
    try { await loadMe(); } catch {}
    renderStatic(); renderGrade(); renderEnglish();
    gsap.from('.page-head > *, .card', { y: 30, opacity: 0, stagger: .06, duration: 1, ease: 'expo.out' });
  });
}
