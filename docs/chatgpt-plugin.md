# Плагин Noventis для ChatGPT

Бриф: `Brain/System/briefs/2026-12-07_noventis-chatgpt-plugin.md`. Первая версия только читает базу вузов: без входа, без личных данных, без оплаты.

## Как устроено
- `functions/mcp.js` — адрес `https://noventis.pages.dev/mcp` (Cloudflare, без Render и Turso). Логика — `lib/mcp.mjs`.
- `lib/mcp-data.mjs` — данные, собирает `npm run gen:mcp` (и `npm run gen:unis`). После правки вузов запустить, иначе `npm test` упадёт.
- `functions/.well-known/openai-apps-challenge.js` — подтверждение домена, строка в переменной Cloudflare `OPENAI_APPS_CHALLENGE`.
- `chatgpt-plugin/` — пакет для подачи: описание, 5 + 3 тест-кейса, иконка.
- Инструменты: `search_universities`, `get_university`, `list_fields`. Ссылки с меткой `?from=chatgpt`, в админке это источник `chatgpt.com`.

## Что помнить
- Лимит Cloudflare — 100 000 запросов функций в сутки, он общий для `/mcp` и `/api/*`. Если плагин станет популярным, следить за счётчиком: при превышении до полуночи UTC не работают вход и заявки.
- Объединённые и закрытые вузы помечены только для плагина (`CLOSED`, `STATUS` в `scripts/build-mcp.js`). В базе сайта их ещё нужно исправить: Akfa → Central Asian University, три мединститута → Tashkent State Medical University, Adelaide → Adelaide University. На слияния остальные вузы не проверены.

## Порядок запуска
1. Выложить сайт (после «да» Имрона): `/mcp`, `/terms`, `/privacy`.
2. Проверка личности в OpenAI — Мумтоза, `docs/seo-registrations.md`.
3. Проверить плагин в самом ChatGPT и записать видео с тест-кейсами. Ссылку на видео вписать в кабинете.
4. Упаковать содержимое `chatgpt-plugin/` в ZIP (`plugin.json` в корне) и загрузить на https://platform.openai.com/plugins
5. Строку подтверждения домена из кабинета вписать в Cloudflare, выложить сайт ещё раз и нажать проверку.
6. Отправить на проверку OpenAI. Адрес `/mcp` после публикации не менять.
