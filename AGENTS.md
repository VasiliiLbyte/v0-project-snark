<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# SNARK — корпоративный портал: правила для агентов

Единый вход для любой агентной среды. Codex читает этот файл сам, Claude Code — через `CLAUDE.md`,
Cursor — напрямую. Подробности живут в хабе [`orchestrator_doc/`](orchestrator_doc/README.md)
(Control Hub Kit 2.2.0), здесь — порядок работы и ссылки.

## Проект

- Внутренний портал ПКФ «Снарк»: справочник, оргструктура, новости, документы, база знаний, ЦРП
  («Замечания цеха», «Задачи конструкторам»), задачи, чат, протоколы совещаний, админ-панель.
- Монорепо `VasiliiLbyte/v0-project-snark`. Рабочая ветка — `feature/tasks-rewrite`; дефолтная `main`
  на GitHub отстаёт. Ветки и окружения — [`orchestrator_doc/PROJECT.md`](orchestrator_doc/PROJECT.md).
- Стек: Next.js 16 (App Router) · TypeScript · Tailwind + shadcn/ui · PostgreSQL (Drizzle) · S3
  (MinIO / RustFS) · JWT · Python FastAPI + Celery (`services/protocols`).
- Пилот: `https://portal.snark.ru` (Ubuntu, Docker Compose), выпуск через шлюз `deploy/ubuntu/access/`.

## Роль

Одна роль — **ведущий агент** (решение SNARK-008): разведка, план, код, самопроверка, журнал
и выпуск после «go» оператора Василия. Среда по умолчанию — **Codex** в корне этого репозитория.
Документ роли — [`orchestrator_doc/roles/ORCHESTRATOR.md`](orchestrator_doc/roles/ORCHESTRATOR.md).
Другая среда (Claude Code, Cursor) получает роль только по прямому указанию оператора.

## Начало сессии

1. Прочитай [`orchestrator_doc/PROGRESS.md`](orchestrator_doc/PROGRESS.md) и 1–3 верхние записи
   [`orchestrator_doc/LOG.md`](orchestrator_doc/LOG.md). Весь журнал не грузи.
2. Прочитай [`orchestrator_doc/PROJECT.md`](orchestrator_doc/PROJECT.md) и цикл задачи
   [`orchestrator_doc/playbook/PIPELINE.md`](orchestrator_doc/playbook/PIPELINE.md).
3. По теме задачи: [`DECISIONS.md`](orchestrator_doc/DECISIONS.md), [`SPEC.md`](orchestrator_doc/SPEC.md),
   [`API_CONTRACT.md`](orchestrator_doc/API_CONTRACT.md), [`DEPLOY.md`](orchestrator_doc/DEPLOY.md),
   [`roles/DEPLOY_OPS.md`](orchestrator_doc/roles/DEPLOY_OPS.md).
4. Перед кодом — нужные стандарты из `.cursor/rules/`: `core-guardrails.mdc`, `architecture-and-routes.mdc`,
   `data-and-security.mdc`, `development-workflow.mdc`, `ui-ux-and-corporate-standards.mdc`, `project-context.mdc`.

## Навыки

Лежат в [`.agents/skills/`](.agents/skills/). В Codex: `/skills` — список, `$<имя>` — вызов.
Запускаются только по прямой команде оператора (`allow_implicit_invocation: false`). Если среда
навыки не поддерживает, прочитай `SKILL.md` и выполни по шагам.

| Навык | Что делает |
|---|---|
| `session-start` | сводка состояния одним экраном, ничего не меняет |
| `task-start` | ID задачи, разведка, план; рискованная задача — стоп до APPROVE |
| `verify` | самопроверка по пяти слоям с выводом команд |
| `release` | выпуск на пилот через шлюз после «go», evidence в журнал |
| `session-end` | PROGRESS, LOG, DECISIONS, адаптеры, `hub-lint.sh`, коммит по просьбе |

## Правила силы

1. **Одна задача — одна цель — один target** (`snark-portal` | `snark-protocols`). При изменении API
   сначала `snark-protocols` и `orchestrator_doc/API_CONTRACT.md`, затем portal; при расхождении код = источник истины.
2. **План до кода.** Рискованные задачи (миграции, права, персональные данные, S3, deploy и CI,
   рефактор 5+ файлов, слияние веток — список в `PIPELINE.md` §3) ждут APPROVE оператора.
3. **Проверка перед коммитом:** `pnpm typecheck && pnpm test && pnpm lint`, для protocols —
   `ruff check src/` и `pytest -q`. Сборка без `ignoreBuildErrors`. Готово — только с выводом команд.
4. **Проверка вёрстки.** После каждого изменения интерфейса открой изменённые экраны и формы в браузере
   на `1920×1080` и на ширине `375px`: выравнивание, переполнение, прокрутка, доступность основных кнопок.
   При исправлении регрессии проверь указанные пользователем размер окна и браузер и добавь сценарий
   Playwright. После выпуска повтори проверку затронутых экранов на пилоте.
5. **Миграции Drizzle** — только через `pnpm db:generate`; ручной SQL для индексов запрещён.
6. **Mock-режим** — только единая точка `lib/config/mode.ts`; прямые чтения `process.env.USE_MOCK_DB`
   запрещены. `NODE_ENV=production` + `USE_MOCK_DB=true` = FATAL.
7. **Секреты** — только в `.env.local` (в git не попадают). Значения секретов не выводить в чат и отчёты.
8. **Git:** коммит `type: описание [YYYY-MM-DD-NN]` (ID — `bash orchestrator_doc/scripts/next-id.sh TASK`),
   `git add` по путям, чужие правки не трогать. **Push, слияние веток, выпуск и SSH — только после «go»**.
   Нельзя `push --force`, `reset --hard`, `clean -fd`. Remote `snark` — только чтение.
9. **Память проекта:** `PROGRESS.md` и `LOG.md` обновляются только **после** проверки; `LOG.md` и
   `DECISIONS.md` — только дописывать, новые записи сверху. Воспоминания среды журнал не заменяют.
10. **Сквозные стандарты:** даты в UI `ДД.ММ.ГГГГ` (хранение ISO 8601), время по Москве, телефоны
    `+7 (XXX) XXX-XX-XX`, email `@snark.ru`; 152-ФЗ: персданные только авторизованным + audit log.
11. **Файлы:** presigned S3, лимиты 50 МБ (10 МБ аватар), права проверяются на сервере.

## Codex

- Рабочая папка — корень репо; хаб внутри, поэтому дополнительных каталогов на запись не нужно.
  Подробно — [`orchestrator_doc/playbook/ENVIRONMENTS.md`](orchestrator_doc/playbook/ENVIRONMENTS.md).
- Сеть, Docker, `pnpm install`, браузеры Playwright, `git fetch/push` и шлюз выпуска требуют выхода
  из песочницы: запрашивай одну конкретную команду. При отказе не обходи его, а назови непроверенное.
- Запреты команд продублированы в [`.codex/rules/snark.rules`](.codex/rules/snark.rules).
- Для рискованных задач — сильнейшая модель, reasoning `high`, второй взгляд `$review-agent` перед отчётом.
- Этот файл и `orchestrator_doc/AGENTS.md` вместе должны укладываться в 32 КиБ (`project_doc_max_bytes`).

## Источники правил и адаптеры

- **Источники** (правятся руками): этот `AGENTS.md`, `orchestrator_doc/AGENTS.md`, `orchestrator_doc/roles/`,
  `orchestrator_doc/playbook/`, `.agents/skills/`, `.codex/rules/`, стандарты `.cursor/rules/*.mdc`.
- **Адаптеры** (генерируются, руками не правятся): `CLAUDE.md`, `orchestrator_doc/CLAUDE.md`,
  `.claude/skills/`, `orchestrator_doc/.cursor/rules/00-hub.mdc`, `.cursor/rules/55-executor.mdc`
  и блок `control-hub-executor` ниже. После правки источника: `bash orchestrator_doc/scripts/sync-adapters.sh`,
  после правки `orchestrator_doc/roles/EXECUTOR.md`: `bash orchestrator_doc/scripts/install-executor-rules.sh . --force`.
- Гигиена: `bash orchestrator_doc/scripts/hub-lint.sh` в начале и в конце сессии.

<!-- BEGIN:control-hub-executor -->
<!-- Сгенерировано из хаба (roles/EXECUTOR.md, kit 2.2.0). Обновить из корня репо: bash orchestrator_doc/scripts/install-executor-rules.sh . --force -->

## SNARK: правила работы с кодом

Блок действует для любого агента, который меняет код в этом репозитории. В SNARK код пишет
ведущий агент (Codex) сам, без отдельного исполнителя (`orchestrator_doc/roles/ORCHESTRATOR.md`).
Память проекта лежит в хабе `orchestrator_doc/`. Путь к репозиторию содержит пробел: в shell
бери пути в двойные кавычки (`cat "/Users/vasilii/Desktop/code /v0-project-snark-1/AGENTS.md"`).

### Цели (target)

| Target | Каталог | Не трогать в этой задаче |
|---|---|---|
| `snark-portal` | корень: `app/`, `components/`, `lib/`, `hooks/`, `types/`, `tests/`, `middleware.ts`, конфиги | `services/protocols/` |
| `snark-protocols` | `services/protocols/` | `app/`, `components/`, `lib/`, `middleware.ts` |

Одна задача — одна цель — один target. Если меняется API protocols, сначала `snark-protocols`
и `orchestrator_doc/API_CONTRACT.md`, затем `snark-portal`. Перед правкой `app/api/protocols/*`,
`lib/protocols/*` или эндпоинтов protocols прочитай `orchestrator_doc/API_CONTRACT.md`
и обнови его в том же коммите.

### Порядок работы: план → реализация → проверка → отчёт

1. **План.** Прочитай задачу, `orchestrator_doc/PROGRESS.md` и якоря в коде. Найди существующие
   паттерны, прежде чем вводить новые абстракции. Составь план: файлы, что меняется, тесты, риски.
   Для задач из списка APPROVE (`orchestrator_doc/playbook/PIPELINE.md` §3) **остановись и жди
   APPROVE оператора**: до него код и файлы не меняются. Остальные задачи начинай с короткого
   плана в первом сообщении и продолжай.
2. **Реализация** строго в скоупе. Изменения маленькие и ревьюабельные. Если без выхода
   за скоуп задачу не решить, остановись и спроси оператора.
3. **Проверка** по навыку `verify`: команды из `orchestrator_doc/PROJECT.md` §5, ручной сценарий,
   вёрстка на `1920×1080` и `375px` для любых изменений интерфейса.
4. **Отчёт** оператору: файлы, SHA, **вывод** проверок (не пересказ), что не проверено и почему,
   риски, нужна ли миграция и выпуск.

### Тесты и качество

- Для фич и багфиксов пиши или обновляй тесты до финализации. Регрессия интерфейса — сценарий Playwright.
- В первую очередь покрывай права доступа, персональные данные, создание сущностей, вложения.
- Работа с известными красными проверками в затронутой области не считается готовой.
  «Было красным и до нас» доказывается прогоном на базовом коммите.
- Ошибки не глотай молча: обработай, пробрось с контекстом или верни типизированный отказ.
- Логика не дублируется, если подходящая утилита уже есть. Компонент больше 300 строк — декомпозиция.
- Краевые случаи явно: пустые данные, невалидные ID, таймауты и ошибки сети.
- Нет захардкоженных URL, секретов и магических чисел без имени. Нет `console.log` и `debugger`.

### Нельзя

- Выходить за скоуп: «заодно отрефакторил», «обновил зависимости», «переименовал для красоты»
- Трогать `.env*`, секреты, `deploy/`, `compose*.yml`, `Dockerfile`, CI без явного пункта в задаче
- Править сгенерированные файлы руками: миграции Drizzle только через `pnpm db:generate`
- Отключать, удалять или ослаблять тесты, чтобы стало зелёным
- Выкладывать на пилот, ходить на сервер по SSH, менять данные пилота без «go» оператора
- Делать `git push`, сливать ветки и переписывать историю без «go» оператора
- Выдумывать API, поля и пути, которых нет в коде или в контракте. Если чего-то не хватает — спроси

### Если задача рискованная

Миграции, права и роли, персональные данные, вложения и S3, внешние API (STT/LLM), рефактор
на 5+ файлов: план с APPROVE, самая сильная модель и высокий уровень рассуждений, перед отчётом —
второй взгляд на diff (`$review-agent` в Codex, `playbook/SUPERVISOR.md` §2).

### Definition of Done

- Задача реализована целиком, от начала до конца.
- Проверки запущены, их вывод приложен. Непроверенное названо явно.
- Нет конфликтов с правилами `.cursor/rules/*.mdc` и продуктовыми стандартами проекта.
- `orchestrator_doc/PROGRESS.md` и `LOG.md` обновлены после проверки.
<!-- END:control-hub-executor -->
