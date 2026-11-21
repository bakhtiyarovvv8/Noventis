# Noventis на Mac — установка

Для работы над сайтом и агентами Noventis на Mac. Делать в Терминале (Cmd+Пробел → «Terminal»).

## 1. Программы
```bash
# Homebrew (если нет): https://brew.sh — одна команда с сайта
brew install node git gh
node -v        # нужно 22.13 или новее
```
Claude Code: https://claude.com/claude-code — установить и войти в свой аккаунт Claude (нужна подписка Pro/Max).
```bash
curl -fsSL https://claude.ai/install.sh | bash
```

## 2. Код
```bash
gh auth login                     # GitHub → HTTPS → войти в браузере (аккаунт, приглашённый в репозиторий)
cd ~/Desktop
git clone https://github.com/bakhtiyarovvv8/Noventis.git
cd Noventis
git checkout main
npm install
```

## 3. Секреты
Файлы `.env` и `.env.deploy` в git не попадают — их передаёт владелец (AnyDesk → передача файлов) и кладёт в корень `~/Desktop/Noventis`.
Без `.env` сайт работает с локальной базой `data/noventis.db` — для правок страниц этого хватает.

## 4. Запуск и проверка
```bash
npm test          # тесты API
node server.js    # сайт на http://localhost:3000 (порт — в выводе)
```

## 5. Работа с Claude
```bash
cd ~/Desktop/Noventis
claude
```
Первой командой — `/noventis`: Claude прочитает `CLAUDE.md`, `docs/now.md`, журнал и скажет, где остановились.
Агенты (`noventis-frontend`, `-backend`, `-data`, `-psychologist`, `-reviewer`, `-observer`, `-insta`) лежат в `.claude/agents/` и подхватываются сами.

## 6. Выкладка
Порядок (только когда правка проверена ревьюером и смотрителем):
```bash
git pull
git push origin HEAD:main
```
1. Render → сервис `noventis` → Manual Deploy → Deploy latest commit (автодеплоя нет). Нужен доступ к Render-аккаунту владельца.
2. Cloudflare Pages:
```bash
npx wrangler login                 # вход в Cloudflare-аккаунт владельца (или приглашённый участник)
npx wrangler pages deploy --branch main
```

## 7. Правила
- Перед работой — `git pull`, после шага — строка в `docs/log.md` и обновить `docs/now.md`.
- Секреты только в `.env`, никогда в коде и не в git.
- Двое правят одновременно — сначала `git pull`, чтобы не затереть чужое.
