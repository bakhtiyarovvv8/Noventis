// SEO и видимость для ИИ-ассистентов: node scripts/seo.js (после правки текстов UI в common.js или HTML страниц).
// Для каждой публичной страницы:
//  1) вписывает русский текст в пустые элементы с data-i18n — роботы без JavaScript (ChatGPT, Perplexity и др.) видят содержимое;
//     в браузере common.js всё равно перерисовывает текст на выбранном языке;
//  2) ставит <title>, description, canonical, Open Graph / Twitter (превью ссылок в Telegram, Instagram) и JSON-LD
//     между метками <!-- seo:start --> и <!-- seo:end --> (повторный запуск заменяет блок, а не дублирует).
// Страницы вузов /u/ делает scripts/gen-unis.js, llms.txt лежит в public/ и правится руками.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = 'https://noventis.pages.dev';
const PUB = path.join(__dirname, '..', 'public');
const OG_IMG = SITE + '/img/og.jpg';

// Словарь UI из common.js (с заглушками браузера)
const noop = () => {};
const stub = { createElement: () => ({}), head: { appendChild: noop }, addEventListener: noop, querySelectorAll: () => [], documentElement: {} };
const ctx = { console, document: stub, localStorage: { getItem: () => null, setItem: noop }, location: { pathname: '/', replace: noop, search: '' },
  window: {}, navigator: {}, addEventListener: noop, setTimeout };
vm.createContext(ctx);
for (const f of ['data.js', 'common.js']) vm.runInContext(fs.readFileSync(path.join(PUB, 'js', f), 'utf8'), ctx, { filename: f });
vm.runInContext('this.__UI = UI', ctx);
const UI = ctx.__UI;
const ru = k => (UI[k] && UI[k].ru) || '';
const strip = s => s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const ORG = {
  '@type': 'Organization', '@id': SITE + '/#org', name: 'Noventis', alternateName: ['Новентис', 'Noventis Uzbekistan', 'Noventis профориентация'],
  url: SITE + '/', logo: SITE + '/icon-512.png', image: OG_IMG,
  // sameAs — ссылки на соцсети Noventis (Instagram, Telegram), когда будут: добавить сюда
  sameAs: [],
  description: 'Бесплатная профориентация для школьников и выпускников Узбекистана: адаптивный тест направления, подбор вузов в 30+ странах, требования к поступлению и курсы учебных центров Ташкента.',
  areaServed: { '@type': 'Country', name: 'Uzbekistan' }, knowsLanguage: ['ru', 'uz', 'en'],
};

// Публичные страницы: title — что ищут люди; desc — 140–160 символов
const PAGES = {
  'index.html': { url: '/', title: 'Noventis (Новентис) — тест профориентации и подбор вузов для школьников Узбекистана',
    desc: 'Бесплатный тест профориентации: 73 направления, 340+ вузов в 30+ странах, требования к поступлению, шансы и курсы IELTS и SAT в Ташкенте. RU / UZ / EN.' },
  'test.html': { url: '/test', title: 'Тест профориентации онлайн бесплатно — Noventis',
    desc: 'Адаптивный тест на 5 минут: 13–15 вопросов о ситуациях, интересах и ценностях. Подберёт направление учёбы из 73 и вузы под него. На русском, узбекском и английском.' },
  'parent.html': { url: '/parent', title: 'Тест для родителей: какую профессию выбрать ребёнку — Noventis',
    desc: 'Тест для родителей «Что вы видите в ребёнке»: интересы, готовность учиться вдали от дома, страны и вузы по бюджету семьи, гранты для бакалавриата.' },
  'start.html': { url: '/start', title: 'С чего начать поступление в зарубежный вуз из Узбекистана — Noventis',
    desc: 'Топ-3 вуза в каждой выбранной стране по направлению из теста, общий список требований (IELTS, SAT, документы, сроки) и курсы для подготовки.' },
  'centers.html': { url: '/centers', title: 'Учебные центры Ташкента: курсы IELTS, SAT, языков, Foundation — Noventis',
    desc: 'Учебные центры Ташкента с курсами IELTS, SAT, английского, немецкого, корейского, китайского и Foundation: контакты, цены (где центр их публикует), фильтр по типу.' },
  'catalog.html': { url: '/catalog', title: 'Вузы мира для абитуриентов из Узбекистана — каталог Noventis',
    desc: 'Сверху — 340+ топ-вузов в 30+ странах с требованиями IELTS и SAT и ценой обучения, ниже — 10 000+ вузов мира. Фильтр по стране, бюджету и направлению.' },
  'chances.html': { url: '/chances', title: 'Калькулятор шансов поступления в вуз — Noventis',
    desc: 'Оцените шансы поступить в выбранный вуз по IELTS, SAT и среднему баллу и узнайте, каких баллов не хватает до ориентиров вуза.' },
  'cost.html': { url: '/cost', title: 'Калькулятор стоимости учёбы за границей — Noventis',
    desc: 'Сколько стоит учёба и жизнь за границей: обучение, проживание и разовые расходы по странам, в долларах и сумах, и какие гранты это покроют.' },
  'compare.html': { url: '/compare', title: 'Сравнение вузов: требования, стоимость, гранты, шансы — Noventis',
    desc: 'Сравните до 3 вузов бок о бок: требования IELTS и SAT, стоимость обучения и жизни, гранты страны и ваши шансы поступить.' },
  'grades.html': { url: '/grades', title: 'Конвертер оценок: перевод школьного балла в GPA — Noventis',
    desc: 'Переведите школьные оценки Узбекистана в GPA и другие системы оценивания для поступления в зарубежные вузы.' },
  'path.html': { url: '/path', title: 'Конвейер поступления: план подготовки по шагам — Noventis',
    desc: 'План поступления в вуз в виде доски задач: экзамены, эссе, документы, подача. Баллы за каждый шаг и полоса до максимального шанса.' },
  'tools.html': { url: '/tools', title: 'Инструменты для поступления в вуз — Noventis',
    desc: 'Все инструменты Noventis: тест профориентации, калькуляторы шансов и стоимости, сравнение вузов, конвертер оценок, конвейер поступления.' },
  'favorites.html': { url: '/favorites', title: 'Избранные вузы — Noventis', desc: 'Сохранённые вузы: требования, стоимость и сроки в одном списке.' },
  'auth.html': { url: '/auth', title: 'Вход и регистрация — Noventis', desc: 'Войдите в Noventis, чтобы сохранять результаты теста, избранные вузы и план поступления.' },
};

function faqLd() {
  const items = [];
  for (let i = 1; ru('faq_q' + i); i++) items.push({ '@type': 'Question', name: strip(ru('faq_q' + i)), acceptedAnswer: { '@type': 'Answer', text: strip(ru('faq_a' + i)) } });
  return items.length ? { '@type': 'FAQPage', mainEntity: items } : null;
}

let changed = 0;
for (const [file, p] of Object.entries(PAGES)) {
  const fp = path.join(PUB, file);
  let html = fs.readFileSync(fp, 'utf8');
  const before = html;

  // 1) русский текст в пустые data-i18n
  // (и обновляет уже вписанный при прошлом запуске текст: содержимое без вложенного тега того же имени)
  html = html.replace(/<([a-z0-9]+)(\s[^>]*?\bdata-i18n="([a-z0-9_]+)"[^>]*)>((?:(?!<\1[\s>])[\s\S])*?)<\/\1>/gi,
    (m, tag, attrs, key, inner) => ru(key) && !/<(?!br|em|\/em|b>|\/b>|strong|\/strong)/i.test(inner) ? `<${tag}${attrs}>${ru(key)}</${tag}>` : m);

  // 2) title
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`);
  // старое описание убираем — новое стоит в блоке seo
  html = html.replace(/\n?\s*<meta name="description"[^>]*>/, '');

  const url = SITE + p.url;
  const graph = [ORG, { '@type': 'WebSite', '@id': SITE + '/#site', name: 'Noventis', url: SITE + '/', inLanguage: ['ru', 'uz', 'en'], publisher: { '@id': SITE + '/#org' } }];
  if (file === 'index.html') { const f = faqLd(); if (f) graph.push(f); }
  else graph.push({ '@type': 'WebPage', name: p.title, url, description: p.desc, isPartOf: { '@id': SITE + '/#site' } });
  const block = [
    '<!-- seo:start (scripts/seo.js) -->',
    `<meta name="description" content="${esc(p.desc)}">`,
    `<link rel="canonical" href="${url}">`,
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`,
    `<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
    `<meta name="theme-color" content="#0b0b0d">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Noventis">`,
    `<meta property="og:title" content="${esc(p.title)}">`,
    `<meta property="og:description" content="${esc(p.desc)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${OG_IMG}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:locale" content="ru_RU">`,
    `<meta property="og:locale:alternate" content="uz_UZ">`,
    `<meta property="og:locale:alternate" content="en_US">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`,
    '<!-- seo:end -->',
  ].map(l => '  ' + l).join('\n');
  if (html.includes('<!-- seo:start')) html = html.replace(/  <!-- seo:start[\s\S]*?<!-- seo:end -->/, block);
  else html = html.replace(/(<title>[^<]*<\/title>)/, `$1\n${block}`);

  if (html !== before) { fs.writeFileSync(fp, html); changed++; }
}
console.log(`SEO: страниц обновлено ${changed} из ${Object.keys(PAGES).length}`);
