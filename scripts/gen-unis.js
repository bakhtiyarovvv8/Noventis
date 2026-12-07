// Генератор страниц вузов: public/u/<slug>.html (по одной на вуз из UNIS), public/sitemap.xml, public/robots.txt.
// Запуск: node scripts/gen-unis.js (после правки unis-data.js / start-data.js / uni-page.js). Текст страниц — на русском (для поисковиков);
// в браузере uni-page.js перерисовывает его на выбранном языке. Старые файлы в public/u/ удаляются и создаются заново.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SITE = 'https://noventis.pages.dev';
const PUB = path.join(__dirname, '..', 'public');
const JS = path.join(PUB, 'js');
const ctx = { console, Intl };
vm.createContext(ctx);
const run = f => vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });
vm.runInContext("var LANG = 'ru'; var window = this; var tx = v => (!v || typeof v !== 'object') ? (v ?? '') : (v.ru ?? '');", ctx);
['data.js', 'abroad.js', 'unis-data.js', 'start-data.js'].forEach(run);
vm.runInContext(';this.UNIS = UNIS; this.START = window.START; this.AREAS = AREAS; this.findUni = findUni; this.uniFeeOnly = uniFeeOnly;', ctx);
run('uni-page.js');

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tplNav = fs.readFileSync(path.join(PUB, 'centers.html'), 'utf8');
const nav = tplNav.slice(tplNav.indexOf('<header'), tplNav.indexOf('</header>') + 9);

const out = path.join(PUB, 'u');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const seen = new Set();
const urls = [];
for (const u of ctx.UNIS) {
  const slug = ctx.uniSlug(u);
  if (seen.has(slug)) throw new Error('повтор адреса: ' + slug);
  seen.add(slug);
  const country = ctx.tx(ctx.START.NAMES[u[1]]) || u[1];
  const title = u[1] === 'UZ' ? `Как поступить в ${u[0]} — Noventis` : `Как поступить в ${u[0]} из Узбекистана — Noventis`;
  const desc = `${u[0]} (${country}): требования для абитуриентов из Узбекистана — IELTS, SAT, средний балл, документы, сроки и стоимость обучения. Ориентир 2026.`;
  const url = `${SITE}/u/${slug}`;
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, url, about: { '@type': 'CollegeOrUniversity', name: u[0], address: { '@type': 'PostalAddress', addressCountry: u[1] } } };
  const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${url}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Noventis">
  <meta property="og:image" content="${SITE}/img/og.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Unbounded:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/style.css">
  <script src="/js/nv.js"></script>
</head>
<body class="test-page">
  <div class="test-bg"><img src="/img/bg/campus.jpg" alt=""></div>
  ${nav}

  <main class="page-wrap" id="uni-app" data-name="${esc(u[0])}" data-cc="${u[1]}">
${ctx.uniPageHtml(u)}
  </main>

  <script src="/js/data.js"></script>
  <script src="/js/uz.js"></script>
  <script src="/js/common.js"></script>
  <script src="/js/abroad.js"></script>
  <script src="/js/unis-data.js"></script>
  <script src="/js/start-data.js"></script>
  <script src="/js/uni-page.js"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(out, slug + '.html'), html);
  urls.push(url);
}
// карта сайта: основные страницы + страницы вузов
const pages = ['', 'test', 'tools', 'catalog', 'start', 'parent', 'centers', 'path', 'compare', 'grades', 'chances', 'cost', 'privacy', 'terms', 'delete-data'].map(p => `${SITE}/${p}`);
fs.writeFileSync(path.join(PUB, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...pages, ...urls].map(u => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`);
fs.writeFileSync(path.join(PUB, 'robots.txt'), `User-agent: *
Disallow: /admin$
Disallow: /admin.html
Disallow: /center$
Disallow: /center.html
Disallow: /center?
Disallow: /profile
Disallow: /roadmap
Disallow: /api/
Sitemap: ${SITE}/sitemap.xml
`);
console.log(`Страниц вузов: ${urls.length}; sitemap.xml: ${pages.length + urls.length} адресов; robots.txt обновлён`);
