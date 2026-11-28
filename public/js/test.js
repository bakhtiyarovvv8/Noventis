// Тест: вопросы → расчёт → рекомендации
const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const CAT = CATEGORIES[params.get('cat')] && !isHidden(params.get('cat')) ?params.get('cat') : 'university';
const cat = CATEGORIES[CAT];
const QIDS = cat.questions;

let idx = -1;              // -1 = экран-приветствие
let answers = {};
let view = 'quiz';         // quiz | result
let current = null;        // { category, answers, summary } для рендера результата

const loadProfile = () => { try { return JSON.parse(localStorage.getItem('kj_profile') || '{}'); } catch { return {}; } };
const saveProfile = () => {
  const p = {}; PROFILE.forEach(k => { if (answers[k] !== undefined) p[k] = answers[k]; });
  try { localStorage.setItem('kj_profile', JSON.stringify(p)); } catch {}
};

// ---------- экран вопросов ----------
function sectionLabel(qid) {
  if (qid.startsWith('p_')) return t('section_profile');
  return t({ university: 'section_main', work: 'section_work', prep: 'section_prep' }[CAT]);
}

function isAnswered(qid) {
  const a = answers[qid], q = Q[qid];
  if (q.type === 'multi') return Array.isArray(a) && a.length > 0;
  return a !== undefined && a !== null;
}

function renderIntro() {
  app.innerHTML = `
    <div class="intro">
      <span class="kicker">${catTitle(CAT)} · ${t('minutes')}</span>
      <h1>${catTitle(CAT)}</h1>
      <p>${tx(cat.lead)}</p>
      <button class="btn btn-gold btn-lg" id="go">${t('start')} <span class="arrow">→</span></button>
    </div>`;
  document.getElementById('go').onclick = () => go(1);
  gsap.from('.intro > *', { y: 40, opacity: 0, stagger: .1, duration: 1.1, ease: 'expo.out' });
}

function renderQuestion() {
  const qid = QIDS[idx], q = Q[qid];
  const total = QIDS.length;
  let body = '';
  if (q.type === 'range') {
    if (answers[qid] === undefined) answers[qid] = q.def;
    body = `<div class="range-box">
      <div class="range-val"><span id="rv">${answers[qid]}</span><small>${tx(q.unit)}</small></div>
      <input type="range" id="range" min="${q.min}" max="${q.max}" value="${answers[qid]}">
    </div>`;
  } else {
    const sel = q.type === 'multi' ? (answers[qid] || []) : [answers[qid]];
    const full = q.max && sel.length >= q.max;
    body = `<div class="options">${q.options.map(o => {
      const on = sel.includes(o.v);
      return `<button class="opt ${q.type === 'multi' ? 'multi' : ''} ${on ? 'on' : ''} ${full && !on ? 'dim' : ''}" data-v="${o.v}">${tx(o.t)}</button>`;
    }).join('')}</div>`;
  }
  const last = idx === total - 1;
  app.innerHTML = `
    <div class="progress-row"><span class="sect">${sectionLabel(qid)}</span><span>${t('q_of')} ${idx + 1} / ${total}</span></div>
    <div class="progress"><span style="width:${(idx / total) * 100}%"></span></div>
    <div class="q-card">
      <h2>${tx(q.q)}</h2>
      <p class="hint">${q.hint ? tx(q.hint) : ''}</p>
      ${body}
    </div>
    <div class="q-nav">
      <button class="btn btn-ghost" id="back">← ${t('back')}</button>
      <button class="btn btn-gold" id="next" ${isAnswered(qid) ? '' : 'disabled'}>${last ? t('finish') : t('next')} <span class="arrow">→</span></button>
    </div>`;
  requestAnimationFrame(() => { const bar = app.querySelector('.progress span'); if (bar) bar.style.width = `${((idx + 1) / total) * 100}%`; });

  if (q.type === 'range') {
    const r = document.getElementById('range');
    r.oninput = () => { answers[qid] = +r.value; document.getElementById('rv').textContent = r.value; };
  } else {
    app.querySelectorAll('.opt').forEach(b => b.onclick = () => pick(qid, b.dataset.v));
  }
  document.getElementById('back').onclick = () => go(-1);
  document.getElementById('next').onclick = () => go(1);
  gsap.fromTo('.q-card h2, .q-card .hint', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .06, ease: 'expo.out' });
  gsap.fromTo('.opt, .range-box', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .7, stagger: .025, ease: 'expo.out', delay: .1 });
}

function pick(qid, v) {
  const q = Q[qid];
  if (q.type === 'single') {
    answers[qid] = v;
    renderQuestionState(qid);
    clearTimeout(pick._t);
    pick._t = setTimeout(() => go(1), 320);
    return;
  }
  let arr = [...(answers[qid] || [])];
  if (arr.includes(v)) arr = arr.filter(x => x !== v);
  else {
    if (v === 'none') arr = [];                 // «ничего» исключает остальные
    else arr = arr.filter(x => x !== 'none');
    if (q.max && arr.length >= q.max) return;
    arr.push(v);
  }
  answers[qid] = arr;
  renderQuestionState(qid);
}

function renderQuestionState(qid) {
  const q = Q[qid];
  const sel = q.type === 'multi' ? (answers[qid] || []) : [answers[qid]];
  const full = q.max && sel.length >= q.max;
  app.querySelectorAll('.opt').forEach(b => {
    const on = sel.includes(b.dataset.v);
    b.classList.toggle('on', on);
    b.classList.toggle('dim', !!full && !on);
  });
  document.getElementById('next').disabled = !isAnswered(qid);
}

function go(dir) {
  if (dir > 0 && idx >= 0 && !isAnswered(QIDS[idx])) return;
  const nextIdx = idx + dir;
  if (nextIdx < -1) return;
  if (nextIdx >= QIDS.length) return finish();
  gsap.to(app.children, {
    opacity: 0, y: dir > 0 ? -20 : 20, duration: .25, ease: 'power2.in',
    onComplete: () => { idx = nextIdx; idx === -1 ? renderIntro() : renderQuestion(); scrollTo(0, 0); },
  });
}

// (старое управление клавишами фиксированных тестов отключено — тест теперь адаптивный, см. ниже)

// ---------- расчёт ----------
function scoreFields(ans) {
  const s = Object.fromEntries(Object.keys(FIELDS).map(k => [k, 0]));
  for (const qid of Object.keys(ans)) {
    const q = Q[qid];
    if (!q || !q.options) continue;
    const vals = Array.isArray(ans[qid]) ? ans[qid] : [ans[qid]];
    for (const v of vals) {
      const o = q.options.find(o => o.v === v);
      if (o && o.w) for (const [f, w] of Object.entries(o.w)) s[f] += w;
    }
  }
  const max = Math.max(1, ...Object.values(s));
  return Object.entries(s)
    .map(([id, v]) => ({ id, pct: Math.max(8, Math.round((v / (max * 1.04)) * 100)) }))
    .sort((a, b) => b.pct - a.pct);
}

function buildSummary() {
  const base = { age: answers.p_age, status: answers.p_status, langs: answers.p_langs || [], eng: answers.p_eng, subjects: answers.p_subjects || [] };
  if (CAT === 'university') return { ...base, fields: scoreFields(answers), regions: answers.u_where || [], budget: answers.u_budget };
  if (CAT === 'work') return { ...base, fields: scoreFields(answers), where: answers.w_where || [], exp: answers.w_exp, format: answers.w_format };
  // prep: если направление выбрано — используем его, иначе считаем по предметам
  const f = answers.r_field !== 'none' ? answers.r_field : scoreFields(answers)[0].id;
  return { ...base, field: f, fieldGuessed: answers.r_field === 'none', when: +answers.r_when, targets: answers.r_target || [],
           grades: answers.r_grades, exams: answers.r_exams || [], hours: +answers.r_hours, weak: answers.r_weak || [] };
}

async function finish() {
  saveProfile();
  view = 'result';
  app.innerHTML = `<div class="loader"><div class="orbit"></div><p>${t('analyzing')}</p></div>`;
  const summary = buildSummary();
  current = { category: CAT, answers, summary };
  const saving = saveResult(current);
  await new Promise(r => setTimeout(r, 1600));
  renderResult();
  saving.then(afterSave);
}

// сохранение результата — в фоне; ошибки страницу не ломают. Итог: 'ok' | 'auth' (гость) | 'fail'
async function saveResult(cur) {
  try {
    await whenMe();
    if (!ME && ME_OK) return 'auth';
    const r = await api('/api/results', { method: 'POST', body: cur });
    if (r.ok) { cur.id = r.data.id; return 'ok'; }
    return r.status === 401 ? 'auth' : 'fail';
  } catch { return 'fail'; }
}
function afterSave(res) {
  if (res === 'ok') return toast(t('saved'));
  if (res !== 'auth' || view !== 'result' || document.getElementById('save-note')) return;
  const next = encodeURIComponent(location.pathname + location.search);
  const n = document.createElement('div');
  n.id = 'save-note';
  n.className = 'card';
  n.style.cssText = 'margin:0 0 18px;padding:16px 20px;border:1px solid var(--gold)';
  n.innerHTML = `${T3('Результат не сохранён: войдите, чтобы он появился в кабинете.', 'The result is not saved: log in to keep it in your dashboard.', 'Natija saqlanmadi: kabinetda saqlash uchun kiring.')} <a href="/auth?next=${next}" style="color:var(--gold);font-weight:700">${T3('Войти', 'Log in', 'Kirish')}</a>`;
  app.prepend(n);
}

// ---------- рендер результата ----------
const optLabel = (qid, v) => { const o = Q[qid].options.find(o => o.v === v); return o ? tx(o.t) : v; };
const li = (items, cls = '') => `<ul class="list">${items.map(i => `<li class="${cls}">${i}</li>`).join('')}</ul>`;

function profileChips(s) {
  const chips = [];
  if (s.age) chips.push(`${s.age} ${tx(Q.p_age.unit)}`);
  if (s.status) chips.push(optLabel('p_status', s.status));
  if (s.eng) chips.push('EN: ' + optLabel('p_eng', s.eng));
  s.langs.forEach(l => chips.push(optLabel('p_langs', l)));
  s.subjects.forEach(x => chips.push(`<span class="chip gold">${optLabel('p_subjects', x)}</span>`));
  return `<div class="profile-chips">${chips.map(c => c.startsWith('<span') ? c : `<span class="chip">${c}</span>`).join('')}</div>`;
}

const lowEnglish = s => ['a', 'b1'].includes(s.eng);

function langTips(s) {
  const map = {
    ko: L('Ты знаешь корейский — большой плюс для GKS и вузов Кореи', 'You know Korean — a big plus for GKS and Korean universities'),
    tr: L('Турецкий открывает обучение в Турции на родном языке страны — и Türkiye Bursları', 'Turkish opens studying in Turkey in the local language — and Türkiye Bursları'),
    de: L('Немецкий — путь в бесплатные государственные вузы Германии', 'German is the path to tuition-free public universities in Germany'),
    zh: L('Китайский даёт преимущество для стипендии CSC', 'Chinese gives an edge for the CSC scholarship'),
    ja: L('Японский усиливает заявку на MEXT', 'Japanese strengthens a MEXT application'),
    ru: L('Русский позволяет поступать в вузы России по квоте', 'Russian lets you apply to Russian universities via the quota'),
    fr: L('Французский — плюс для Sciences Po и вузов Франции', 'French is a plus for Sciences Po and French universities'),
    ar: L('Арабский ценится в дипломатии и в странах Залива', 'Arabic is valued in diplomacy and the Gulf states'),
  };
  return s.langs.filter(l => map[l]).map(l => tx(map[l]));
}

function head(titleKey, s) {
  return `<div class="result-head">
    <span class="kicker">${t('res_kicker')} · ${catTitle(current.category)}</span>
    <h1>${t(titleKey)}</h1>
    ${profileChips(s)}
  </div>`;
}

// Какие ответы сильнее всего подняли направление — для блока «Почему тебе подходит»
function whyFor(fid, ans) {
  const items = [];
  for (const qid of Object.keys(ans || {})) {
    const q = Q[qid];
    if (!q || !q.options) continue;
    for (const v of [].concat(ans[qid])) {
      const o = q.options.find(o => o.v === v);
      const w = o && o.w && o.w[fid];
      if (w > 0) items.push({ t: tx(o.t), w });
    }
  }
  return items.sort((a, b) => b.w - a.w).slice(0, 5);
}

function fieldCard(f, rank, inner) {
  const F = FIELDS[f.id];
  const why = whyFor(f.id, current.answers);
  return `<article class="card field-card">
    <div class="top">
      <div class="glyph">${escapeHtml(F.glyph)}</div>
      <div><div class="rank">#${rank}</div><h3>${tx(F.name)}</h3></div>
    </div>
    <div class="meter"><div class="bar"><span data-w="${f.pct}"></span></div><b>${f.pct}%</b></div>
    <p class="desc">${tx(F.desc)}</p>
    ${why.length ? `<div class="why"><h4>${t('why_title')}</h4><div class="profile-chips">${why.map(x => `<span class="chip gold">${escapeHtml(x.t)} <b>+${x.w}</b></span>`).join('')}</div></div>` : ''}
    ${inner}
    ${isHidden('careers') && isHidden('resources') ? '' : `<p class="note">${isHidden('careers') ? '' : `<a href="/careers?f=${f.id}" style="color:var(--gold)">${t('cr_day')} →</a>`}${isHidden('careers') || isHidden('resources') ? '' : ' &nbsp;·&nbsp; '}${isHidden('resources') ? '' : `<a href="/resources?area=${Object.keys(AREAS).find(a => AREAS[a].f.includes(f.id))}" style="color:var(--gold)">${t('rs_field')}</a>`}</p>`}
  </article>`;
}

// Текст на трёх языках для строк, собранных из частей (в словарь uz.js такие не попадают)
const T3 = (ru, en, uz) => tx({ ru, en, uz });

function otherFields(list) {
  return `<article class="card"><h4 class="rank" style="margin:0 0 18px">${T3('Остальные направления', 'Other fields', 'Boshqa yoʻnalishlar')}</h4>
    <div class="mini-bars">${list.map(f => `<div><span>${tx(FIELDS[f.id].name)}</span><i><span style="width:${f.pct}%"></span></i><b>${f.pct}%</b></div>`).join('')}</div></article>`;
}

function renderUniversity(s) {
  const regions = s.regions.filter(r => r !== 'uz');
  const alerts = [];
  if (s.age && s.age < 15) alerts.push(t('age_note_young'));
  if (regions.length && lowEnglish(s)) alerts.push(t('eng_warn'));
  const top = s.fields.slice(0, 3).map((f, i) => {
    const F = FIELDS[f.id];
    const pref = F.world.filter(([, r]) => regions.includes(r));
    const rest = F.world.filter(([, r]) => !regions.includes(r));
    const unis = [...pref, ...rest].slice(0, 7)
      .map(([n, r]) => `<li class="${regions.includes(r) ? 'pref' : ''}">${nm(n)}<span class="tag">${tx(REGIONS[r])}</span>${heart(n, r)}</li>`).join('');
    return fieldCard(f, i + 1, `<div class="cols">
      <div><h4>${t('where_strong')}</h4>${li(F.hubs.map(tx))}</div>
      <div><h4>${t('unis_world')}${pref.length ? ` · <span style="color:var(--gold)">${t('your_regions')}</span>` : ''}</h4><ul class="list">${unis}</ul></div>
      <div><h4>${t('unis_uz')}</h4><ul class="list">${F.uz.map(n => `<li>${nm(n)}<span class="tag"></span>${heart(n, 'uz')}</li>`).join('')}</ul>
        <p class="note"><a href="/catalog" style="color:var(--gold)">${t('cat_all_link')}</a></p></div>
    </div>`);
  }).join('');

  const gKeys = [...new Set([...(s.regions.length ? s.regions : ['uz']), 'all'])];
  const grants = gKeys.flatMap(k => (GRANTS[k] || []).map(tx));
  const tips = langTips(s);
  return head('res_uni_title', s)
    + alerts.map(a => `<div class="alert">${a}</div>`).join('')
    + top
    + `<article class="card"><div class="cols">
        <div><h4>${t('grants')}</h4>${li(grants)}</div>
        ${tips.length ? `<div><h4>${T3('Твои языки — твой козырь', 'Your languages are your edge', 'Tillaringiz — sizning ustunligingiz')}</h4>${li(tips)}</div>` : ''}
      </div>${s.budget === 'grant' || s.budget === 'low' ? `<p class="note">${T3('С твоим бюджетом делай ставку на гранты: Германия, Венгрия, Турция, Корея, Китай и государственный грант в Узбекистане.', 'With your budget, focus on grants: Germany, Hungary, Turkey, Korea, China and the state grant in Uzbekistan.', 'Byudjetingiz bilan grantlarga eʼtibor bering: Germaniya, Vengriya, Turkiya, Koreya, Xitoy va Oʻzbekiston davlat granti.')}</p>` : ''}</article>`
    + otherFields(s.fields.slice(3, 9));
}

const PLATFORMS = {
  uz: 'hh.uz · Telegram: UzDev Jobs, Ishbor · olx.uz', remote: 'LinkedIn · Upwork · Wellfound · Toptal',
  uae: 'LinkedIn · Bayt.com · GulfTalent', eu: 'LinkedIn · EURES · StepStone', us: 'LinkedIn · Indeed · Handshake',
  kr: 'Saramin · JobKorea · LinkedIn Japan', tr: 'Kariyer.net · LinkedIn', ru: 'hh.ru · hh.kz',
};

function renderWork(s) {
  const top = s.fields.slice(0, 3).map((f, i) => {
    const F = FIELDS[f.id];
    const jobs = F.jobs.map(j => `<div class="job"><span class="n">${tx(j.n)}</span>
      <span class="s">${tx(j.uz)}<small>${t('salary_uz')}</small></span>
      <span class="s">${tx(j.w)}<small>${t('salary_w')}</small></span></div>`).join('');
    return fieldCard(f, i + 1, `<div class="jobs">${jobs}</div>
      <div class="cols" style="margin-top:24px">
        <div><h4>${t('where_strong')}</h4>${li(F.hubs.map(tx))}</div>
        <div><h4>${t('first_steps')}</h4>${li(F.start.map(tx))}</div>
      </div>`);
  }).join('');
  const where = s.where.length ? s.where : ['uz', 'remote'];
  const plats = where.map(w => `${optLabel('w_where', w)} — ${PLATFORMS[w]}`);
  const expTip = {
    none: L('Начни со стажировок и пет-проектов — работодатели в Узбекистане охотно берут джунов с портфолио.', 'Start with internships and pet projects — employers in Uzbekistan hire juniors with a portfolio.'),
    part: L('Оформи фриланс-опыт в портфолио с цифрами и отзывами — это засчитывается как опыт.', 'Turn freelance work into a portfolio with numbers and reviews — it counts as experience.'),
    y1: L('Ты готов(а) к позиции Junior+/Middle. Подтяни английский для зарубежных вакансий.', 'You’re ready for Junior+/Middle roles. Improve English for foreign vacancies.'),
    y3: L('С опытом 3+ года — целься в Middle/Senior и релокацию: ОАЭ, Европа, удалёнка.', 'With 3+ years — aim for Middle/Senior and relocation: UAE, Europe, remote.'),
  }[s.exp];
  return head('res_work_title', s)
    + (where.some(w => w !== 'uz') && lowEnglish(s) ? `<div class="alert">${t('eng_warn')}</div>` : '')
    + top
    + `<article class="card"><div class="cols">
        <div><h4>${t('platforms')}</h4>${li(plats)}</div>
        ${expTip ? `<div><h4>${T3('Совет по опыту', 'Experience tip', 'Tajriba boʻyicha maslahat')}</h4>${li([tx(expTip)])}</div>` : ''}
      </div><p class="note">${t('salary_note')}</p></article>`
    + otherFields(s.fields.slice(3, 9));
}

function renderPrep(s) {
  const F = FIELDS[s.field];
  const foreign = s.targets.some(x => x !== 'uz');
  const needEng = foreign && !['c1', 'ielts'].includes(s.eng);
  const M = s.when;
  const alerts = [];
  if (M <= 6) alerts.push(T3('Сжатые сроки: сосредоточься на одном главном экзамене и документах. Остальное — по возможности.', 'Tight timeline: focus on one main exam and documents. Everything else is optional.', 'Muddat qisqa: bitta asosiy imtihon va hujjatlarga eʼtibor bering. Qolgani — imkon boʻlsa.'));
  if (needEng && lowEnglish(s) && M <= 12) alerts.push(t('eng_warn'));
  if (s.fieldGuessed) alerts.push(T3(`Направление ещё не выбрано — по твоим предметам ближе всего «${tx(F.name)}». Пройди тест «Университет», чтобы уточнить.`, `No field chosen yet — based on your subjects, “${tx(F.name)}” fits best. Take the “University” test to confirm.`, `Yoʻnalish hali tanlanmagan — fanlaringiz boʻyicha «${tx(F.name)}» eng yaqin. Aniqlashtirish uchun «Universitet» testidan oʻting.`));

  // экзамены
  const exams = (s.targets.length ? s.targets : ['uz']).map(k => `<li><div><b>${tx(REGIONS[k] || { ru: 'Узбекистан (междунар. вузы)', en: 'Uzbekistan (international unis)', uz: 'Oʻzbekiston (xalqaro oliygohlar)' })}:</b>&nbsp;${tx(EXAMS[k].n)}<br><span style="color:var(--ink-3);font-size:13px">${tx(EXAMS[k].d)}</span></div></li>`);

  // дорожная карта: этапы распределяются по доступным месяцам
  const subj = subjectsOf(s.field).map(tx).join(', ');
  const mocks = { foreign, us: s.targets.includes('us'), uz: s.targets.includes('uz') };
  const examList = (s.targets.length ? s.targets : ['uz']).map(k => tx(EXAMS[k].n)).join('; ');
  const port = needsPortfolio(s.field);
  const stages = [
    { p: .06, h: T3('Диагностика', 'Diagnosis', 'Diagnostika'),
      d: T3(`Пробный тест${mocks.foreign ? ' IELTS' : ''}${mocks.us ? ' и SAT' : ''}${mocks.uz ? ' и пробник uzbmb' : ''}. Определи разрыв до нужного балла.`,
        `Mock test${mocks.foreign ? ' IELTS' : ''}${mocks.us ? ' and SAT' : ''}${mocks.uz ? ' and uzbmb mock' : ''}. Find the gap to your target score.`,
        `Sinov testi${mocks.foreign ? ' IELTS' : ''}${mocks.us ? ' va SAT' : ''}${mocks.uz ? ' va uzbmb sinovi' : ''}. Kerakli ballgacha qancha qolganini aniqlang.`) },
    { p: .45, h: T3('База', 'Foundation', 'Asos'),
      d: T3(`Профильные предметы: ${subj}.${needEng ? ' Английский каждый день — цель IELTS 6.5.' : ''}`, `Core subjects: ${subj}.${needEng ? ' English daily — target IELTS 6.5.' : ''}`, `Profil fanlar: ${subj}.${needEng ? ' Ingliz tili har kuni — maqsad IELTS 6.5.' : ''}`) },
    { p: .7, h: T3('Экзамены', 'Exams', 'Imtihonlar'),
      d: T3(`Сдача: ${examList}. Оставь время на пересдачу.`, `Take: ${examList}. Leave time for a retake.`, `Topshirish: ${examList}. Qayta topshirishga vaqt qoldiring.`) },
    { p: .85, h: T3('Документы', 'Documents', 'Hujjatlar'),
      d: T3(`${foreign ? 'Мотивационное письмо, 2 рекомендации, перевод и апостиль аттестата' : 'Аттестат, паспорт, фото, регистрация на my.gov.uz'}${port ? ', портфолио' : ''}.`,
        `${foreign ? 'Motivation letter, 2 recommendations, translated & apostilled diploma' : 'Diploma, passport, photos, registration on my.gov.uz'}${port ? ', portfolio' : ''}.`,
        `${foreign ? 'Motivatsion xat, 2 ta tavsiyanoma, attestat tarjimasi va apostili' : 'Attestat, pasport, rasm, my.gov.uz da roʻyxatdan oʻtish'}${port ? ', portfolio' : ''}.`) },
    { p: 1, h: T3('Подача и гранты', 'Applications & grants', 'Hujjat topshirish va grantlar'),
      d: T3('Подай в 5–8 вузов: 2 мечты, 3 реальных, 2 запасных. Параллельно — заявки на гранты.', 'Apply to 5–8 universities: 2 dream, 3 match, 2 safety. Apply for grants in parallel.', '5–8 ta oliygohga topshiring: 2 ta orzu, 3 ta real, 2 ta zaxira. Parallel ravishda grantlarga ariza bering.') },
  ];
  let prev = 0;
  const unit = T3('мес.', 'mo', 'oy');
  const tl = stages.map(st => {
    const from = Math.max(1, Math.round(prev * M) + (prev ? 1 : 0)), to = Math.max(from, Math.round(st.p * M));
    prev = st.p;
    return `<div class="tl-item"><div class="when">${from === to ? `${from} ${unit}` : `${from}–${to} ${unit}`}</div><h4>${st.h}</h4><p>${st.d}</p></div>`;
  }).join('');

  // неделя
  const H = s.hours, per = Math.max(1, Math.round(H / 6 * 10) / 10);
  const [s1, s2] = subjectsOf(s.field).map(tx);
  const engL = needEng ? T3('Английский', 'English', 'Ingliz tili') : T3('Практика задач', 'Practice problems', 'Masalalar amaliyoti');
  const days = { ru: ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'], en: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], uz: ['DU', 'SE', 'CHO', 'PA', 'JU', 'SHA', 'YA'] }[LANG] || [];
  const plan = [[s1, engL], [engL, s2], [s1, engL], [s2, engL], [s1, T3('Документы', 'Documents', 'Hujjatlar')],
    [T3('Пробный тест', 'Mock test', 'Sinov testi'), T3('Разбор ошибок', 'Review', 'Xatolar tahlili')], [T3('Отдых', 'Rest', 'Dam olish')]];
  const hr = T3('ч', 'h', 's');
  const week = plan.map((p, i) => `<div class="day ${i === 6 ? 'rest' : ''}"><b>${days[i]}${i < 6 ? ` · ${per}${hr}` : ''}</b>${p.map(x => `<span>${x}</span>`).join('')}</div>`).join('');

  const WEAK = {
    eng: L('Английский: 30 минут в день, подкасты BBC Learning English, пробные тесты IELTS раз в 2 недели.', 'English: 30 min a day, BBC Learning English podcasts, mock IELTS every 2 weeks.'),
    math: L('Математика: Khan Academy по темам + 10 задач в день; веди тетрадь ошибок.', 'Math: Khan Academy by topic + 10 problems a day; keep an error log.'),
    motiv: L('Дисциплина: техника Pomodoro, маленькие ежедневные цели, учись с другом или в Telegram-группе.', 'Discipline: Pomodoro, small daily goals, study with a friend or a Telegram group.'),
    docs: L('Документы: начни мотивационное письмо за 3 месяца, покажи 2–3 людям, перепиши минимум 4 раза.', 'Documents: start your motivation letter 3 months early, show it to 2–3 people, rewrite 4+ times.'),
    money: L('Финансы: целься в полные гранты (Türkiye Bursları, GKS, Stipendium Hungaricum) и бесплатные вузы Германии.', 'Money: aim for full grants (Türkiye Bursları, GKS, Stipendium Hungaricum) and tuition-free German universities.'),
    choice: L('Выбор: пройди тест «Университет» в Noventis и поговори с 2–3 студентами выбранной сферы.', 'Choice: take Noventis’s “University” test and talk to 2–3 students in that field.'),
  };
  const grants = [...new Set([...s.targets.filter(x => x !== 'uzp'), 'all'])].flatMap(k => (GRANTS[k] || []).map(tx));
  const res = ['Khan Academy — ' + T3('математика, наука', 'math, science', 'matematika, fanlar'), 'British Council / IELTS Liz — IELTS',
               ...(s.targets.includes('us') ? ['College Board Bluebook — SAT'] : []), ...(s.targets.includes('uz') ? ['uzbmb.uz — ' + T3('официальные тесты', 'official tests', 'rasmiy testlar')] : []),
               ...(s.targets.includes('kr') ? ['TOPIK Guide, Study in Korea'] : []), 'Coursera / edX — ' + T3('курсы по направлению', 'field courses', 'yoʻnalish boʻyicha kurslar')];

  return head('res_prep_title', s)
    + alerts.map(a => `<div class="alert">${a}</div>`).join('')
    + `<article class="card field-card"><div class="top"><div class="glyph">${escapeHtml(F.glyph)}</div><div><div class="rank">${T3('Направление', 'Field', 'Yoʻnalish')}</div><h3>${tx(F.name)}</h3></div></div>
        <h4 class="rank" style="margin:8px 0 14px">${t('exams_needed')}</h4><ul class="list">${exams.join('')}</ul></article>`
    + `<article class="card"><h4 class="rank" style="margin:0 0 24px">${t('roadmap')}</h4><div class="timeline">${tl}</div></article>`
    + `<article class="card"><h4 class="rank" style="margin:0 0 18px">${t('week_plan')} · ${H}${T3(' ч/нед', ' h/wk', ' soat/hafta')}</h4><div class="week">${week}</div></article>`
    + `<article class="card"><div class="cols">
        ${s.weak.length ? `<div><h4>${t('weak_tips')}</h4>${li(s.weak.map(w => tx(WEAK[w])))}</div>` : ''}
        <div><h4>${t('grants')}</h4>${li(grants)}</div>
        <div><h4>${t('resources')}</h4>${li(res)}</div>
      </div></article>`;
}

function renderResult() {
  view = 'result';
  const s = current.summary;
  const html = { university: renderUniversity, work: renderWork, prep: renderPrep }[current.category](s);
  const others = Object.keys(CATEGORIES).filter(k => k !== current.category && !isHidden(k))
    .map(k => `<a class="btn btn-ghost" href="/test?cat=${k}">${tx(CATEGORIES[k].title)} →</a>`).join('');
  const date = (current.created_at ? new Date(current.created_at.replace(' ', 'T') + 'Z') : new Date())
    .toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  app.innerHTML = `<div class="print-head"><b>Noventis<span>.</span></b><span>${t('report_for')} ${escapeHtml(ME ? ME.name : '')} · ${t('report_date')}: ${date}</span></div>`
    + html + `<div class="result-actions">
      <button class="btn btn-gold" id="pdf">${t('pdf_btn')}</button>
      <button class="btn btn-ghost" id="share">${t('share_btn')} ↗</button>
      ${current.category === 'prep' && current.id && !isHidden('plan') ?`<a class="btn btn-ghost" href="/plan?result=${current.id}">${t('pl_open')} →</a>` : ''}
      <a class="btn btn-ghost" href="/test?cat=${current.category}">${t('retake')}</a>
      <a class="btn btn-ghost" href="/profile">${t('to_profile')}</a>${others}</div>`;
  document.getElementById('pdf').onclick = () => { toast(t('pdf_hint')); setTimeout(() => print(), 600); };
  document.getElementById('share').onclick = shareCard;
  gsap.from('.result-head > *, .alert, .card', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out' });
  requestAnimationFrame(() => setTimeout(() => app.querySelectorAll('.meter .bar span').forEach(b => b.style.width = b.dataset.w + '%'), 200));
}

// ---------- карточка «Поделиться» (1080×1350 — формат поста Instagram) ----------
const loadImg = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });

// перенос строки по ширине; возвращает массив строк
function wrapText(g, text, maxW) {
  const lines = []; let line = '';
  for (const word of text.split(' ')) {
    const test = line ? line + ' ' + word : word;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

async function shareCard() {
  const btn = document.getElementById('share');
  btn.disabled = true;
  try {
    await document.fonts.ready;
    const W = 1080, H = 1350, P = 90;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    // фон: фото трека, затемнённое
    const img = await loadImg(CATEGORIES[current.category].img);
    const k = Math.max(W / img.width, H / img.height);
    g.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(6,7,11,.55)'); grad.addColorStop(.45, 'rgba(6,7,11,.82)'); grad.addColorStop(1, 'rgba(6,7,11,.97)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);

    g.fillStyle = '#f4f1ea'; g.font = '700 46px Unbounded';
    g.fillText('Noventis', P, P + 40);
    g.fillStyle = '#e2bd7f'; g.fillText('.', P + g.measureText('Noventis').width, P + 40);

    const s = current.summary;
    const list = s.fields ? s.fields.slice(0, 3) : [{ id: s.field, pct: null }];
    let y = 420;
    g.fillStyle = '#e2bd7f'; g.font = '700 30px Manrope';
    g.fillText(t('share_title').toUpperCase(), P, y);
    y += 40;
    list.forEach((f, i) => {
      const name = tx(FIELDS[f.id].name);
      g.font = `${i === 0 ? 600 : 500} ${i === 0 ? 70 : 46}px Unbounded`;
      g.fillStyle = i === 0 ? '#f4f1ea' : 'rgba(244,241,234,.78)';
      const lines = wrapText(g, name, W - P * 2 - (f.pct != null ? 150 : 0));
      lines.forEach(l => { y += i === 0 ? 86 : 60; g.fillText(l, P, y); });
      if (f.pct != null) {
        g.font = '600 40px Unbounded'; g.fillStyle = '#e2bd7f';
        const pct = f.pct + '%';
        g.fillText(pct, W - P - g.measureText(pct).width, y);
        // полоска совпадения
        y += 28;
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(P, y, W - P * 2, 8);
        g.fillStyle = '#e2bd7f'; g.fillRect(P, y, (W - P * 2) * f.pct / 100, 8);
      }
      y += 34;
    });

    g.font = '500 34px Manrope'; g.fillStyle = 'rgba(244,241,234,.75)';
    g.fillText(t('share_cta'), P, H - P - 56);
    g.font = '700 38px Manrope'; g.fillStyle = '#e2bd7f';
    g.fillText(location.host, P, H - P);

    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const file = new File([blob], 'noventis.png', { type: 'image/png' });
    const text = `${t('share_title')}: ${list.map(f => tx(FIELDS[f.id].name)).join(', ')} — ${location.origin}`;
    // на телефоне — системное меню «Поделиться» (Telegram, Instagram), на компьютере — просто скачать
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text }).catch(() => {});
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'noventis.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast(t('share_saved'));
    }
  } finally { btn.disabled = false; }
}

// ---------- адаптивный тест: следующий вопрос зависит от ответов (ADAPTIVE из adaptive-tree.js) ----------
// Старые фиксированные тесты выше остаются в коде (скрытые категории), но на экран не выводятся.
const AD_BASE = 14;           // обычная длина пути; верхняя граница — ADAPTIVE.MAX_LEN (18)
let ad = [];                  // ответы по порядку: [{ id, v }], у multi-вопросов (интересы, q_lang) v — массив
let adNode = null;            // текущий вопрос
let adSel;                    // выбор на текущем вопросе (строка / массив)
let adTimer = null;

const isAdResult = c => !!(c && c.summary && Array.isArray(c.summary.top) && c.summary.path);
const adAnswered = () => adNode && (adNode.type === 'multi' ? Array.isArray(adSel) && adSel.length > 0 : adSel !== undefined && adSel !== null);

function adIntro() {
  view = 'quiz';
  adNode = null;
  app.innerHTML = `
    <div class="intro">
      <span class="kicker">${T3('Подбор направления', 'Find your field', 'Yoʻnalishni tanlash')} · ${t('minutes')}</span>
      <h1>${T3('Найди своё направление', 'Find your field', 'Oʻz yoʻnalishingizni toping')}</h1>
      <p>${T3('Короткие вопросы — каждый следующий зависит от твоего ответа. В конце — направление, которое тебе подходит, и подбор вузов.', 'Short questions — each next one depends on your answer. At the end: the field that fits you and a list of universities.', 'Qisqa savollar — har bir keyingisi javobingizga bogʻliq. Oxirida sizga mos yoʻnalish va oliygohlar tanlovi.')}</p>
      <button class="btn btn-gold btn-lg" id="go">${t('start')} <span class="arrow">→</span></button>
    </div>`;
  document.getElementById('go').onclick = () => { ad = []; adShow(ADAPTIVE.nextQuestion(ad), undefined, 1); };
  gsap.from('.intro > *', { y: 40, opacity: 0, stagger: .1, duration: 1.1, ease: 'expo.out' });
}

// показать вопрос с плавным переходом (dir: 1 вперёд, -1 назад, 0 без анимации)
function adShow(node, sel, dir) {
  const draw = () => { adNode = node; adSel = sel; adRender(); scrollTo(0, 0); };
  if (!dir || !app.children.length) return draw();
  gsap.to(app.children, { opacity: 0, y: dir > 0 ? -20 : 20, duration: .25, ease: 'power2.in', onComplete: draw });
}

function adRender() {
  const q = adNode, multi = q.type === 'multi';
  const n = ad.filter(a => a.v !== AD_SKIP).length + 1;   // пропущенные не считаем
  const total = n <= AD_BASE ? AD_BASE : Math.max(ADAPTIVE.MAX_LEN, n);
  const sel = multi ? (adSel || []) : [adSel];
  const opts = q.options.concat(q.extra ? [q.extra] : []);
  app.innerHTML = `
    <div class="progress-row"><span class="sect">${T3('Подбор направления', 'Find your field', 'Yoʻnalishni tanlash')}</span><span>${t('q_of')} ${n} / ${total}</span></div>
    <div class="progress"><span style="width:${Math.min(100, ((n - 1) / total) * 100)}%"></span></div>
    <div class="q-card">
      <h2>${tx(q.q)}</h2>
      <p class="hint">${[q.hint ? tx(q.hint) : '', q.max && q.id !== 'start' ? T3(`Можно выбрать до ${q.max}`, `You can pick up to ${q.max}`, `${q.max} tagacha tanlash mumkin`) : ''].filter(Boolean).join(' · ')}</p>
      <div class="options">${opts.map(o => `<button class="opt ${multi ? 'multi' : ''} ${sel.includes(o.v) ? 'on' : ''}" data-v="${escapeHtml(o.v)}">${tx(o.t)}${q.max ? '<span class="opt-n"></span>' : ''}</button>`).join('')}</div>
      ${q.skippable === true ? `<button type="button" class="chip-btn skip-link" id="skip">${T3('Не знаю, пропустить', 'I don’t know, skip', 'Bilmayman, oʻtkazib yuborish')}</button>` : ''}
    </div>
    <div class="q-nav">
      <button class="btn btn-ghost" id="back">← ${t('back')}</button>
      <button class="btn btn-gold" id="next" ${adAnswered() ? '' : 'disabled'}>${q.next === '@end' ? t('finish') : t('next')} <span class="arrow">→</span></button>
    </div>`;
  adMarks();
  requestAnimationFrame(() => { const bar = app.querySelector('.progress span'); if (bar) bar.style.width = `${Math.min(100, (n / total) * 100)}%`; });
  const skipBtn = document.getElementById('skip');
  if (skipBtn) skipBtn.onclick = adSkip;
  app.querySelectorAll('.opt').forEach(b => b.onclick = () => adPick(b.dataset.v));
  document.getElementById('back').onclick = adBack;
  document.getElementById('next').onclick = adNext;
  gsap.fromTo('.q-card h2, .q-card .hint', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .06, ease: 'expo.out' });
  gsap.fromTo('.opt', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .7, stagger: .025, ease: 'expo.out', delay: .1 });
}

function adPick(v) {
  const node = adNode;
  if (node.type === 'multi') {
    const arr = [...(adSel || [])];
    const i = arr.indexOf(v);
    if (i < 0 && node.max && arr.length >= node.max) {
      return toast(T3(`Можно выбрать не больше ${node.max}. Сними один из выбранных`, `You can pick up to ${node.max}. Unselect one first`, `${node.max} tadan koʻp tanlab boʻlmaydi. Avval bittasini olib tashlang`));
    }
    i >= 0 ? arr.splice(i, 1) : arr.push(v);
    adSel = arr;
  } else {
    adSel = v;
    clearTimeout(adTimer);
    adTimer = setTimeout(() => { if (adNode === node) adNext(); }, 320);
  }
  const sel = node.type === 'multi' ? adSel : [adSel];
  app.querySelectorAll('.opt').forEach(b => b.classList.toggle('on', sel.includes(b.dataset.v)));
  adMarks();
  document.getElementById('next').disabled = !adAnswered();
}

// номер порядка выбора (1, 2, 3) на выбранных вариантах — первый выбранный определяет ветку
function adMarks() {
  if (!adNode || !adNode.max) return;
  const sel = adSel || [];
  app.querySelectorAll('.opt').forEach(b => {
    const n = b.querySelector('.opt-n'), i = sel.indexOf(b.dataset.v);
    if (n) n.textContent = i >= 0 && sel.length > 1 ? String(i + 1) : '';
  });
}

function adNext() {
  clearTimeout(adTimer);
  if (view !== 'quiz' || !adNode || !adAnswered()) return;
  ad.push({ id: adNode.id, v: adSel });
  const next = ADAPTIVE.nextQuestion(ad);
  if (!next) return adFinish();
  adShow(next, undefined, 1);
}

const AD_SKIP = (typeof ADAPTIVE !== 'undefined' && ADAPTIVE.SKIP) || '@skip';

function adSkip() {
  clearTimeout(adTimer);
  if (view !== 'quiz' || !adNode || adNode.skippable !== true) return;
  ad.push({ id: adNode.id, v: AD_SKIP });
  const next = ADAPTIVE.nextQuestion(ad);
  if (!next) return adFinish();
  adShow(next, undefined, 1);
}

function adBack() {
  clearTimeout(adTimer);
  if (!ad.length) return adIntro();
  const last = ad.pop();
  adShow(ADAPTIVE.nextQuestion(ad), last.v === AD_SKIP ? undefined : last.v, -1);
}

document.addEventListener('keydown', e => {
  if (view !== 'quiz') return;
  if (e.key === 'Enter' && adNode) adNext();
  if (e.key === 'ArrowLeft' && adNode) adBack();
});

async function adFinish() {
  view = 'result';
  adNode = null;
  app.innerHTML = `<div class="loader"><div class="orbit"></div><p>${t('analyzing')}</p></div>`;
  const summary = ADAPTIVE.result(ad);
  current = { category: 'university', answers: summary.answers, summary, adaptive: true };
  const saving = saveResult(current);
  await new Promise(r => setTimeout(r, 1600));
  renderAdaptiveResult();
  saving.then(afterSave);
}

// ссылка «К вузам» — та же, что на экране результата и в кабинете
const startHref = s => `/start?field=${s.top[0].id}${s.top.length > 1 ? '&alt=' + s.top.slice(1).map(f => f.id).join(',') : ''}`;

function renderAdaptiveResult() {
  view = 'result';
  const s = current.summary;
  const answersArr = s.path.map(id => ({ id, v: (current.answers || s.answers || {})[id] }));
  const [main, ...alts] = s.top.filter(f => FIELDS[f.id]);
  const F = FIELDS[main.id];
  const why = ADAPTIVE.why(main.id, answersArr);
  const date = (current.created_at ? new Date(current.created_at.replace(' ', 'T') + 'Z') : new Date())
    .toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  const altCards = alts.map((f, i) => {
    const G = FIELDS[f.id];
    return `<article class="card field-card">
      <div class="top"><div class="glyph">${escapeHtml(G.glyph)}</div><div><div class="rank">${T3('Запасное', 'Backup', 'Zaxira')} #${i + 2}</div><h3>${tx(G.name)}</h3></div></div>
      <div class="meter"><div class="bar"><span data-w="${f.pct}"></span></div><b>${f.pct}%</b></div>
      <p class="desc">${tx(G.desc)}</p>
    </article>`;
  }).join('');
  app.innerHTML = `<div class="print-head"><b>Noventis<span>.</span></b><span>${t('report_for')} ${escapeHtml(ME ? ME.name : '')} · ${t('report_date')}: ${date}</span></div>
    <div class="result-head">
      <span class="kicker">${t('res_kicker')}</span>
      <h1>${T3('Твоё направление', 'Your field', 'Sizning yoʻnalishingiz')}</h1>
    </div>
    <article class="card field-card">
      <div class="top"><div class="glyph">${escapeHtml(F.glyph)}</div><div><div class="rank">#1</div><h3>${tx(F.name)}</h3></div></div>
      <div class="meter"><div class="bar"><span data-w="${main.pct}"></span></div><b>${main.pct}%</b></div>
      <p class="desc">${tx(F.desc)}</p>
      ${why.length ? `<div class="why"><h4>${t('why_title')}</h4><div class="profile-chips">${why.map(x => `<span class="chip gold">${escapeHtml(tx(x.t))} <b>+${x.w.toLocaleString(locale())}</b></span>`).join('')}</div></div>` : ''}
    </article>
    ${altCards ? `<h4 class="rank" style="margin:26px 0 14px">${T3('Запасные направления', 'Backup fields', 'Zaxira yoʻnalishlar')}</h4>${altCards}` : ''}
    <div id="pair-box" class="pair-box"></div>
    <div class="result-actions">
      <a class="btn btn-gold btn-lg" id="to-start" href="${startHref(s)}">${T3('Выбрать страны и вузы', 'Choose countries and universities', 'Davlat va oliygohlarni tanlash')} <span class="arrow">→</span></a>
    </div>
    <div class="result-actions" style="margin-top:14px">
      <button class="btn btn-ghost" id="pdf">${t('pdf_btn')}</button>
      <button class="btn btn-ghost" id="share">${t('share_btn')} ↗</button>
      <a class="btn btn-ghost" href="/test">${t('retake')}</a>
      <a class="btn btn-ghost" href="/profile">${t('to_profile')}</a>
    </div>`;
  document.getElementById('pdf').onclick = () => { toast(t('pdf_hint')); setTimeout(() => print(), 600); };
  document.getElementById('share').onclick = shareCard;
  gsap.from('.result-head > *, .card', { y: 40, opacity: 0, stagger: .08, duration: 1, ease: 'expo.out' });
  requestAnimationFrame(() => setTimeout(() => app.querySelectorAll('.meter .bar span').forEach(b => b.style.width = b.dataset.w + '%'), 200));
  initPairBox();
}

// ---------- пара «ребёнок ↔ родитель» на результате теста ----------
// Токен пары лежит в localStorage ('kj_pair'); привязан к этому результату по подписи (новый тест — новая пара).
async function initPairBox() {
  try { await PairKit.ensure(); } catch { return; }   // родительские тексты не загрузились — блока просто нет
  const box = document.getElementById('pair-box');
  if (!box || view !== 'result' || !isAdResult(current)) return;
  const U = k => tx(ADAPTIVE.PARENT.UI[k]);
  const mine = PairKit.load();
  const here = mine && mine.sig === PairKit.sig(current.summary) ? mine : null;

  const invite = () => {
    box.innerHTML = `<article class="card pc-invite"><h4 class="rank" style="margin:0 0 10px">${U('pairInviteTitle')}</h4><p>${U('pairInviteText')}</p>
      <button type="button" class="btn btn-gold" id="pair-go">${T3('Позвать родителя', 'Invite a parent', 'Ota-onamni chaqirish')}</button></article>`;
    document.getElementById('pair-go').onclick = async e => {
      const b = e.currentTarget;
      if (b.disabled) return;
      b.disabled = true;
      const r = await PairKit.create(current.summary).catch(() => ({ error: 'server' }));
      b.disabled = false;
      if (r.error) return toast(t(r.error === 'too_many' ? 'err_too_many' : 'err_server'));
      waiting(r.token, null);
    };
  };
  const waiting = (token, note) => {
    box.innerHTML = `<article class="card pc-invite"><h4 class="rank" style="margin:0 0 10px">${U('pairInviteTitle')}</h4>
      <p>${note || U('pairWaiting')}</p>${PairKit.linkBoxHtml(token)}
      <div class="more-row" style="justify-content:flex-start;margin-top:14px"><button type="button" class="btn btn-ghost" id="pair-refresh">${T3('Проверить ответ', 'Check for an answer', 'Javobni tekshirish')}</button></div></article>`;
    PairKit.wire(box, token);
    document.getElementById('pair-refresh').onclick = () => check(token, true);
  };
  const check = async (token, manual) => {
    const r = await PairKit.fetchPair(token);
    if (r.error === 'not_found') { PairKit.clear(); return invite(); }
    if (r.error) { if (manual) toast(t(r.error === 'too_many' ? 'err_too_many' : 'err_server')); return manual ? null : waiting(token, null); }
    if (!r.data.parent) { if (manual) toast(U('pairWaiting')); return waiting(token, null); }
    box.innerHTML = PairKit.compareHtml(r.data);
    gsap.from('#pair-box .card', { y: 30, opacity: 0, stagger: .06, duration: .9, ease: 'expo.out' });
    PairKit.animate(box);
  };
  if (here) check(here.token, false); else invite();
}

// ---------- старт ----------
document.addEventListener('langchange', () => {
  if (view === 'result') return isAdResult(current) ? renderAdaptiveResult() : renderResult();
  adNode ? adRender() : adIntro();
});

document.addEventListener('DOMContentLoaded', async () => {
  const rid = params.get('result');
  const started = () => !!adNode || ad.length > 0 || view === 'result';
  const goAuth = () => { location.href = '/auth?next=' + encodeURIComponent(location.pathname + location.search); };
  if (!rid) {
    // тест рисуется сразу; вход проверяем в фоне
    document.getElementById('bg').src = cat.bg || cat.img;
    adIntro();
    loadAuthBg(async me => {
      if (!me) { if (ME_OK && !started()) goAuth(); return; }
      if (started()) return;
      // тест уже проходили — спрашиваем, точно ли пройти ещё раз
      const prev = ((await api('/api/results')).data.results || []).filter(x => x.category === 'university');
      if (!prev.length || started()) return;
      const v = await ask(t('rt_title'), `${t('rt_text')}<br><br><b>${t('rt_count')}: ${prev.length}</b>`, [
        { v: 'yes', label: t('rt_yes'), gold: true }, { v: 'last', label: t('rt_last') }, { v: null, label: t('cancel') }]);
      if (v === 'last') { location.href = '/test?result=' + prev[0].id; return; }
      if (v !== 'yes') location.href = document.referrer.startsWith(location.origin) ? document.referrer : '/';
    });
    return;
  }
  app.innerHTML = `<div class="loader"><div class="orbit"></div><p>${t('analyzing')}</p></div>`;
  const me = await loadMe().catch(() => null);
  if (!me) { goAuth(); return; }
  await loadFavs();
  if (rid) {
    const r = await api('/api/results/' + encodeURIComponent(rid));
    if (r.ok && CATEGORIES[r.data.category] && !isHidden(r.data.category)) {
      current = r.data;
      document.getElementById('bg').src = CATEGORIES[current.category].bg || CATEGORIES[current.category].img;
      return isAdResult(current) ? renderAdaptiveResult() : renderResult();
    }
    // результат старого скрытого теста («Работа» / «Подготовка») — объясняем и ведём к новому тесту
    if (r.ok && CATEGORIES[r.data.category] && isHidden(r.data.category)) {
      document.getElementById('bg').src = cat.bg || cat.img;
      await ask(tx({ ru: 'Этот тест больше не используется', en: 'This test is no longer used', uz: 'Bu test endi ishlatilmaydi' }),
        tx({ ru: 'Этот тест больше не используется — пройдите новый тест.', en: 'This test is no longer used — take the new test.', uz: 'Bu test endi ishlatilmaydi — yangi testni topshiring.' }),
        [{ v: 'yes', label: tx({ ru: 'Пройти новый тест', en: 'Take the new test', uz: 'Yangi testni topshirish' }), gold: true }]);
      location.href = '/test';
      return;
    }
  }
  document.getElementById('bg').src = cat.bg || cat.img;
  adIntro();
});
