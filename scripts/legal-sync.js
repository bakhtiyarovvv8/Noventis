// База законов для ИИ-юриста (noventis-lawyer): скачивает акты с lex.uz (RU и UZ),
// сохраняет текст в docs/legal/laws/<id>.<lang>.md и следит за новыми редакциями.
// Запуск: node scripts/legal-sync.js            — обновить всё, что изменилось
//         node scripts/legal-sync.js --check    — только проверить, ничего не записывать
//         node scripts/legal-sync.js zru-547    — только эти акты
// Код выхода: 0 — без изменений, 10 — есть изменения (для ежедневной проверки), 1 — ошибка.
// Список актов — docs/legal/sources.json; состояние (редакции, хэши) — docs/legal/state.json.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..', 'docs', 'legal');
const LAWS = path.join(ROOT, 'laws');
const SOURCES = path.join(ROOT, 'sources.json');
const STATE = path.join(ROOT, 'state.json');
// узбекский оригинал на lex.uz — отдельный документ (кириллица); его ID берём из sources.json (lexUz) или из ссылки «на узбекском» на русской странице
const URL = { ru: id => `https://lex.uz/ru/docs/${id}`, uz: id => `https://lex.uz/docs/${id}` };

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const only = args.filter(a => !a.startsWith('--'));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const decode = s => s
  .replace(/&nbsp;/g, ' ').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&quot;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const clean = h => decode(h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();

// Текст акта: элементы вида <div class="ACT_TEXT lx_elem" ...> … <div name="N" id="N">текст</div>
function parse(html) {
  const out = [];
  const re = /class="([A-Z_]+) lx_elem"[\s\S]*?<div name="(\d+)" id="\2">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(html))) {
    const kind = m[1], text = clean(m[3]);
    if (!text) continue;
    if (/^(CLAUSE|CHAPTER|SECTION|PART|TITLE|ARTICLE)/.test(kind) || /^(Статья|Глава|Раздел|Часть|\d+(\u00b9|\u00b2)?-(модда|боб|бўлим|қисм|modda|bob))/i.test(text)) out.push('\n## ' + text);
    else out.push(text);
  }
  // пометки об изменениях («В редакции Закона …») — полезны юристу, лежат в COMMENT
  const editions = [...html.matchAll(/class="dropdown-menu__item lx_date_(?:selected|link)[^"]*"[^>]*>\s*([0-9.]{10})/g)].map(x => x[1]);
  const title = clean((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
  const uzId = (html.match(/href="\/ru\/docs\/(\d+)[^"]*">[^<]*узбекском/) || [])[1] || null;
  return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').trim(), editions, title, uzId };
}

async function fetchAct(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Noventis legal-sync)' } });
      if (r.ok) return await r.text();
      if (r.status === 404) throw new Error('404');
    } catch (e) { if (String(e.message) === '404' || i === 2) throw e; }
    await sleep(3000 * (i + 1));
  }
  throw new Error('не скачалось');
}

(async () => {
  if (!fs.existsSync(SOURCES)) { console.log('нет', SOURCES); process.exit(1); }
  const sources = JSON.parse(fs.readFileSync(SOURCES, 'utf8')).filter(s => !only.length || only.includes(s.id));
  const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
  fs.mkdirSync(LAWS, { recursive: true });
  const changed = [], failed = [];

  for (const s of sources) {
    let uzId = s.lexUz || null;
    for (const lang of s.only ? [s.only] : ['ru', 'uz']) { // only: 'ru' — узбекского оригинала на lex.uz нет; 'uz' — нет русского перевода
      const key = `${s.id}.${lang}`;
      const docId = lang === 'ru' || s.only === 'uz' ? s.lex : (uzId || s.lex); // нет ссылки «на узбекском» — сам документ, скорее всего, на узбекском (поправки, постановления)
      const url = () => URL[lang](docId);
      try {
        if (!docId) throw new Error('нет ID узбекского оригинала (добавь lexUz в sources.json)');
        const { text, editions, title, uzId: found } = parse(await fetchAct(url()));
        if (lang === 'ru' && !uzId) uzId = found;
        if (lang === 'uz' && !/[ўқғҳЎҚҒҲ]|\bmodda\b|o‘|oʻ/.test(text)) throw new Error('узбекский текст не найден (на lex.uz, похоже, только русский перевод)');
        if (text.length < 200) throw new Error(`слишком короткий текст (${text.length})`);
        const hash = crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
        const prev = state[key];
        const latest = editions[0] || null;
        if (!prev || prev.hash !== hash) {
          changed.push({ key, title: s.title, was: prev && prev.edition, now: latest, isNew: !prev });
          if (!checkOnly) {
            const head = `---\nid: ${s.id}\nтитул: ${s.title}\nномер: ${s.number || ''}\nязык: ${lang}\nисточник: ${url()}\nредакция: ${latest || 'не указана'}\nскачано: ${new Date().toISOString().slice(0, 10)}\n---\n# ${title || s.title}\n\n`;
            fs.writeFileSync(path.join(LAWS, `${key}.md`), head + text + '\n');
            state[key] = { hash, edition: latest, chars: text.length, synced: new Date().toISOString() };
          }
        }
        console.log(`${prev && prev.hash === hash ? '  ' : '✱ '}${key}  редакция ${latest || '?'}  ${text.length} зн.`);
      } catch (e) {
        failed.push(`${key}: ${e.message}`);
        console.log(`✗ ${key}: ${e.message}`);
      }
      await sleep(1500); // бережно к lex.uz
    }
  }

  if (!checkOnly) fs.writeFileSync(STATE, JSON.stringify(state, null, 2) + '\n');
  const real = changed.filter(c => !c.isNew);
  console.log(`\nАктов: ${sources.length}. Новых в базе: ${changed.length - real.length}. Изменилось: ${real.length}. Ошибок: ${failed.length}.`);
  real.forEach(c => console.log(`ИЗМЕНЕНИЕ: ${c.title} (${c.key}): редакция ${c.was || '?'} → ${c.now || '?'}`));
  if (failed.length) process.exitCode = 1;
  if (real.length) process.exitCode = 10;
})();
