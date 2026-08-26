# BUGS.md — Находки аудита (Фаза 1)

Источник: ТЗ «Встреча 15.07.26 Портал ПКФ Снарк», Фаза 1 «Безопасность и честный аудит».
Дата аудита: 2026-08-25. Метод: agent cluster (4 аудитора + независимый ревьюер), проверка по коду
и командам (tsc/eslint/vitest 53/53, drizzle-kit в изолированной копии). Гибридный слой и прочее —
сверено с `orchestrator_doc/PROGRESS.md`.
Severity: **critical** / **high** / **medium** / **low** / info. Триаж P0/P1/P2 — финально за оператором.

---

## 1. Критерии приёмки Фазы 1 (security-итерация ТЗ v3)

| # | Критерий ТЗ | Вердикт | Доказательство |
|---|-------------|---------|----------------|
| 1 | dev-учётки → 401 при `NODE_ENV=production` | ✅ PASS | mock-auth-ветка недостижима в проде: `lib/config/mode.ts:23-27` (FATAL), `app/api/auth/login/route.ts:38`; хардкод-паролей в рантайме нет |
| 2 | mock: явный opt-in + роняет прод при форсировании | ✅ PASS | единая точка `lib/config/mode.ts` (прямых чтений `USE_MOCK_DB` вне него — 0); opt-in только `=== "true"`; `instrumentation.ts` → `assertSafeRuntimeMode()` throw |
| 3 | `drizzle-kit generate` даёт пустую миграцию (нет дрейфа) | ❌ **FAIL** | снапшоты meta только 0000–0010 при 20 записях `_journal.json`; 0011–0019 рукописные. Эмпирически: generate в копии создал `0020_audit_conflict_probe.sql` (пересоздание tasks/chat/notifications/…) — конфликт, а не пусто. Рецепт — M-1 |
| 4 | `pnpm build && pnpm test` зелёные без `ignoreBuildErrors` | ✅ PASS | `next.config.mjs` чист; `tsc --noEmit` exit 0; `eslint .` exit 0; vitest 53/53 (12 файлов) |
| 5 | куки: `COOKIE_SECURE !== "false"` | ✅ PASS | `lib/auth/tokens.ts:32-39`: "true"→secure, "false"→нет, unset→NODE_ENV; юнит-тесты всех 3 семантик |
| 6 | хардкод-креды удалены из истории | ✅ PASS | скан всех коммитов + 2 stash: секретов 0 (только плейсхолдеры `***`); трекаются только `*.env.example` |

Доп. требования Фазы 1: сверка чекбоксов `TZ_TASKS_CHAT_V2.md` — **сделана, ТЗ устарел** (см. T-1);
`launch-report.md` — **деприцирован** (см. фиксы); гибридный слой — **частично устранён** (см. H-1).

---

## 2. Находки

| ID | Severity | Находка | Статус |
|----|----------|---------|--------|
| **M-1** | **high** | Drizzle: снапшоты 0011–0019 отсутствуют в `lib/db/migrations/meta/` (11 из 20); `db:generate` даст конфликтную миграцию (дубликаты type/table), CI-drift-чек невозможен, на БД с применёнными 0011–0019 migrate упадёт| ✅ **исправлено** (2026-08-25, [2026-08-25-02]): снапшот 0019_snapshot.json восстановлен, generate → «No schema changes» |
| **H-1** | **medium** | Гибридный слой `portal-repository.drizzle.ts`: `getSidebarItems` был 100% из mock (565), `getDashboardData` — `{...fallback}` из mock (:531-549), `getProfileData` — mock при `!userId`/пустоте (:960-962, :1074-1100). Симптомы: фейковый профиль возможен, сбои маскируются| ✅ **исправлено** (2026-08-25): mock полностью удалён из drizzle.ts (grep=0); нейтральные значения + warn |
| **T-1** | **medium** | Документация: чекбоксы `TZ_TASKS_CHAT_V2.md` устарели — реализованы: SSE real-time, вложения MinIO (0015), notifications+bell (0017), @mention, sync action-items→tasks, reminders worker, канбан, edit/delete сообщений, каналы отделов (0019); строка «Выполнено на 03.07.2026 (без SSE…)» неактуальна| ✅ **исправлено** (2026-08-25): чекбоксы пересняты по коду |
| **F-1** | **low** | `scripts/seed-demo.ts:9` — захардкоженный дефолтный пароль в git (известный кред в истории) | ✅ **исправлено** (08-25): `DEMO_PASSWORD` из env + guard `NODE_ENV=production` |
| **F-2** | **low** | `.gitignore` не покрывал голый `.env` (латентный футган `cp .env.local .env`) | ✅ **исправлено** (08-25): `.env` + `.env.*` с whitelist `*.example` |
| **F-3** | **low** | `docs/launch-report.md` — эпоха state-routing («no backend/API/auth»), вводит в заблуждение | ✅ **исправлено** (08-25): баннер DEPRECATED, канон → `orchestrator_doc/` |
| **F-4** | **low** | Двойные lockfile'ы: `package-lock.json` (545 КБ) + `pnpm-lock.yaml`, нет `packageManager` в package.json | ✅ **исправлено** (2026-08-25): npm-lock удалён, packageManager=pnpm@9.15.4 (CI pnpm 9) |
| **F-5** | **low** | `co_assignee` есть в backend/API (`lib/validators/portal.ts:974,1030`, participants API), нет в UI (только наблюдатели) | **открыт** — UI-тикет |
| **F-6** | **low** | `lib/protocols/match-assignee.ts` — только точное совпадение ФИО; метрика ТЗ «match ≥ 90%» не достигается | **открыт** — fuzzy (Levenshtein/нормализация) |
| **F-7** | info | `lib/db/client.ts:8-11` требует `DATABASE_URL` даже в mock; `ssl.rejectUnauthorized:false` при DATABASE_SSL | **открыт** — пересмотреть (env-управляемый TLS) |
| **F-8** | info | Rate limit чата in-memory (`lib/realtime/rate-limit.ts`, 60/мин) — не общий при мультиинстансе | **открыт** — при масштабировании Redis |
| **F-9** | info | Метрики перфа (SSE<2с, списки<500/300мс) ничем не подкреплены; `db:migrate` на prod не проверялся (сервер вне фокуса) | ✅ **закрыт** (2026-08-26): PERF-BASELINE.md + замеры (API p95 ≤ 10 мс, страницы ≤ 20 мс; SSE — отдельный замер P-6) |
| **F-10** | info | Очистка cookie в logout/refresh без secure-флага (симметрия с установкой) | **открыт** — мелочь |
| **F-11** | info | gitleaks/trufflehog по remote-репо как страховка (следов не найдено) | **открыт** — разовый прогон |


## 2а. Фаза 2 (тестовая сетка, 2026-08-25): находки ACL — правки в рабочем дереве, коммит [2026-08-25-03] планируется (НЕ сделан по распоряжению оператора)

| ID | Severity | Находка | Место | Доказательство / статус |
|----|----------|---------|-------|--------------------------|
| **A-1** | **High** | **IDOR: `/api/documents/preview/[id]`** — любой аутентифицированный получает файл документа по UUID без проверки прав (список скрывает department-документы от employee, preview отдаёт) | `app/api/documents/preview/[id]/route.ts`, `portal-repository.drizzle.ts:912` (getDocumentById без requester) | ✅ **исправлено** (рабочее дерево [2026-08-25-04]): `getDocumentById(id, requester)` + ACL в drizzle/mock, preview-route передаёт auth; tsc 0 / eslint 0 / vitest 53 (12 файлов); **подтверждено живым прогоном** (2026-08-26 rerun, P0-3): employee restricted → 404 DOCUMENT_NOT_FOUND, admin → 307 |
| **A-2** | **Medium/High** | **knowledge/news GET без `requireAuth`** (4 роута: `/api/knowledge`, `/api/knowledge/[id]`, `/api/news`, `/api/news/[id]`); `knowledge/[id]` анонимно накручивает views | `app/api/knowledge*/route.ts`, `app/api/news*/route.ts` | ✅ **исправлено** (рабочее дерево [2026-08-25-04]) и **подтверждено живым прогоном** (Cursor, 2026-08-26: `/api/news*`, `/api/knowledge*` без сессии → 401 UNAUTHORIZED) |
| **A-3** | **Low/Medium** | **PII-поверхность `/api/employees`, `/api/employees/[id]`** — карточка любого сотрудника (телефон/email) без проверки «свои»/роль-гейта | `app/api/employees/[id]/route.ts:18` | «by design? — решение архитектора»; снизить риск: фильтр по отделу/роли |
| **A-4** | **Low/UX** | **hr_manager видит UI `/admin/users` без данных** — страница без server-гейта, API только admin → все fetch 403 | `app/(main)/admin/users/page.tsx` + `app/api/admin/users/route.ts` | ✅ **фактически закрыт** (прогон 2026-08-26): `admin/users/layout.tsx` редиректит hr_manager на `/admin` (307) — UI-гейт уже есть; обновить описание тикета |
| **A-5** | **Low** | **Недо-доступ: `x-user-department` не инжектится middleware** → employee в списке документов видит только public (department-документы своего отдела не видны, хотя preview их отдаёт) | `middleware.ts` + `app/(main)/documents/page.tsx:24` | ✅ **закрыт** (2026-08-26, Фаза 4): опасный инжект заменён на БЕЗОПАСНУЮ схему — middleware удаляет входящий `x-user-department` (спуфинг невозможен), отдел резолвится из БД (`getServerDepartmentId`, React.cache) для employee; admin/hr видят всё; grep: читателей клиентского заголовка не осталось (ревью R-1 закрыт) |
| **A-6** | **Low** | **Нет defense-in-depth на страницах**: 8 страниц полагаются только на middleware | страницы без `getServerSession` | ⏳ **частично** (Фаза 4): UX-часть закрыта — сырой JSON 403 заменён страницей `/forbidden` (rewrite со status 403, в PUBLIC_PATHS); defense-in-depth по всем 8 страницам — отдельный тикет (см. ниже «Следующее») |
| **A-7** | info | Мёртвый код `startsWith("/api/auth/")` в middleware (недостижим); нет `error.tsx` | `middleware.ts` | ✅ **закрыт** (Фаза 4): мёртвая ветка удалена (поведение `/api/*` не изменилось); добавлены `app/error.tsx` + `app/global-error.tsx` |
| **A-8** | **Low/Feature** | Нет UI загрузки документов | `app/(main)/documents/` | ✅ **закрыт** (Фаза 4): кнопка «Загрузить документ» + форма (название/категория/отдел/файл) на `/documents` для admin/hr_manager; флоу: POST /api/documents/metadata → presigned PUT (MinIO) → refresh; mock-режим учтён; 3 новых теста (видимость по ролям). Follow-up: orphan-cleanup при неудачном PUT (R-5), требовать departmentId при restricted |

**Закрыто в рамках Фазы 2 (в рабочем дереве, без коммита):**
- ✅ pytest protocols: **83 теста** в `services/protocols/src/tests/` (schemas 36, upload-media 24, helpers 23), запуск `.venv/bin/python -m pytest -q` → **83 passed (0.65s), rc=0**; `ruff check src/` → All checks passed.
- ✅ Костыль CI снят: `.github/workflows/ci.yml:103` было `pytest || test $? -eq 5` → стало `pytest`; install дополнен лёгким набором под импорт-граф тестов (без torch/whisper).
- ✅ **A-1 (IDOR documents/preview) и A-2 (knowledge/news без auth) исправлены** в рабочем дереве [2026-08-25-04]; tsconfig.json / vitest.config.ts: `tests/e2e` исключены из сборки до установки `@playwright/test` (иначе tsc/vitest падали на несуществующем модуле)
- ✅ E2E-каркас Playwright: `tests/e2e/` — конфиг, global-setup (login 3 ролей), helpers, 4 spec-файла (admin/modules/vacations-tickets/auth), README-e2e.md; `node --check` PASS; установка пакета/браузеров и прогон — шаг оператора (~300 МБ).

**Ручной E2E-прогон (Cursor + Safari TP, 2026-08-26, HEAD `3241bcd`):**
- **PASS 48 / FAIL 1 / BLOCKED 10 / SKIP 1** → полный отчёт: `.cluster/snark-phase2-testgrid-20260825/cursor-test-run.md`
- FAIL `/employees` → **ложная тревога чек-листа**: маршрута нет, справочник = `/contacts` (чей URL в ACL-отчёте был указан неверно) — не баг портала
- A-2 подтверждён живьём (401); A-1 — **BLOCKED: в dev-БД 0 документов** (нужны тестовые данные для IDOR-регресса)
- BLOCKED-группы: нет контента (documents=0, news=0, knowledge_articles=0, vacations=0) → P0-2/P0-3/P2-6/P2-7/P2-9; обрывы Safari-MCP → P2-2/P2-3/P2-5; SKIP: protocols (по указанию оператора)
- Среда: портал поднят на `:3001` (3000 занят MURU); dev-БД порт 5434; admin-logout выполнен, секреты в отчёт не выводились
- **Повторный ручной прогон (rerun, 2026-08-26 11:40–12:05, HEAD `3241bcd`, :3001):**
- **PASS 62 / FAIL 1 / BLOCKED 1** → полный отчёт: `.cluster/snark-phase2-testgrid-20260825/cursor-test-run.md`
- ✅ **A-1 подтверждён живьём**: public preview → 307 (файл из MinIO); restricted → **404** DOCUMENT_NOT_FOUND для employee, 307 для admin
- ✅ A-2 подтверждён (401 на news/knowledge без сессии); ✅ A-4 (hr_manager `/admin/users` → 307 `/admin`)
- ✅ P2 закрыты: задачи+чек-лист, чат+edit, заявки, отпуск (подача 24/28 + согласование/отклонение), карточки news/knowledge (views 3→7)
- FAIL `/employees` → 404: **ложная тревога чек-листа** (справочник = `/contacts`), не баг портала
- BLOCKED `/documents` upload → подтверждена находка A-8 (нет UI загрузки)
- Примечание: фоновый ACL-батч Cursor завершился exit 127 (сбой PATH в конце скрипта) — на итоговый отчёт не влияет (проверки продублированы в основном прогоне)

**Данные посеяны** (2026-08-26, `scripts/seed-content.ts` → `pnpm seed:content`): news +2, knowledge +2, documents +2 (public + restricted, файлы в MinIO bucket `snark-portal`), vacations +1 (pending). Повторный прогон P0-2/P0-3/P2-6/P2-7/P2-9 и A-1-регресс — возможны; запуск seed требует кредов dev-MinIO (`S3_ACCESS_KEY_ID/SECRET` из .env.local не подходят к локальному MinIO — SignatureMismatch, работает override `minioadmin/minioadmin`)
- Новые наблюдения: UI загрузки документов не найден (кнопки нет — вероятно, upload только через API/metadata); 0 контента в dev-БД — нужен seed тестовых данных


## 2б. Фаза 3 (перф, 2026-08-26): находки — коммит [2026-08-26-06] планируется (НЕ сделан)

| ID | Severity | Находка | Доказательство / фикс |
|----|----------|---------|------------------------|
| **P-1** | **High** | Бандлы: admin/employees **419 KB gz** (xlsx 440 KB статически), редакторы news/knowledge 305 KB gz, core-js 112 KB; next/dynamic = 0 | ✅ **закрыт** (Фаза 4): xlsx → `next/dynamic(ssr:false)` (admin/employees **419 → 266.8 KB gz**), react-markdown → lazy в editor-формах (редакторы **305 → 260.7 KB gz**), RSC-страницы просмотра не тронуты (корректно), удалены мёртвые recharts/react-day-picker/sonner/vaul + ui/chart|calendar|sonner|drawer (0 импортёров), pnpm-lock.yaml синхронизирован. core-js: источника нет (не в зависимостях) — пункт снят |
| **P-2** | **High** | БД: Seq Scan+Sort на vacations/tickets/chat_channel_members/news/documents/knowledge/task_comments/tasks(creator) | ✅ **закрыт** (Фаза 4): **21 индекс** в schema.ts + миграция `0020_married_kree.sql` (CREATE EXTENSION pg_trgm первой строкой + 21 CREATE INDEX, 0 ALTER/DROP); применена на dev :5434; журнал/снапшот-цепочка целы (ревью). Прод-применение — отдельный шаг оператора |
| **P-3** | Medium | Проверить пул соединений приложения — единственный измеренный «Docker-налог» 0.24 мс/коннект через NAT | ✅ **закрыт** (Фаза 4): `lib/db/client.ts:12` — `new Pool` (node-postgres pg.Pool), пул соединений есть; NAT-налог обнулён |
| **P-4** | Low | Homebrew postgres на :5432 конфликтует с портом compose (5432:5432); 24 exited-контейнера-мусора | docker ps; фикс: остановить Homebrew PG или сменить compose-порт; docker container prune |
| **P-5** | Low | `/api/events` → 400 без query-параметра (проверить валидацию/документацию) | perf:bench; фикс: дефолт или понятная ошибка |
| **P-6** | Low | SSE (< 2 с из ТЗ) не замерен — нужен SSE-клиент/инструмент | PERF-BASELINE §1; отдельный замер |
| **P-7** | Info | Docker практически не влияет на перф (лимитов нет, 0.24 мс NAT, volume 0.6× хоста по fsync); реальные факторы — хост-конкуренция + бандлы + индексы | измерено (subagent_01 + ревью): «тормозит ли Docker? — практически НЕТ» |


---

## 2б. Demo-polish смоук (2026-08-26, [2026-08-26-09])

Живой прогон :3001 (prod `next start`) + Safari TP; досев `seed:activity`. Отчёт: `.cluster/snark-demo-smoke-20260826/`.

| ID | Severity | Находка | Место | Статус |
|----|----------|---------|-------|--------|
| **D-1** | **Medium** | **⌘K command palette не фильтрует пункты по роли** — `employee` видит «Админ-панель» в палитре (переход на `/admin` возможен из UI палитры). Сайдбар фильтрует корректно (`Sidebar`: `item.roles`), палитра получает сырой `items` без фильтра. | `components/command-palette.tsx`, `app/(main)/layout.tsx` (`<CommandPalette items={items} />`), фильтр-эталон: `components/sidebar.tsx:67` | ✅ **исправлен** (2026-08-26, надзорный): `CommandPalette` принимает `role` и фильтрует `!item.roles \|\| item.roles.includes(role)` (как сайдбар); layout передаёт `role`. tsc 0 / vitest 56 / lint 0 |
| **D-2** | Low/Info | Access JWT ~15м: длинный смоук → `/api/users/me` 401 при живой UI-сессии; destructive-тост «Ошибка загрузки / Требуется авторизация» на upload документов. После re-login upload OK. | auth cookies + `components/pages/documents.tsx` | **открыт** — UX: silent refresh / toast «сессия истекла» + redirect login |

**Подтверждено PASS в этом прогоне:** KPI+графики дашборда (5 статусов после досева), тосты create/complete/support/vacation/document, `/booking`→`/dashboard` (auth 307), skeletons flash на `/news`, login logo + `name@snark.ru`, AutoAnimate hooks (kanban/chat).

---

## 3. Исправлено в этой сессии (2026-08-25, коммиты [2026-08-25-01] и [2026-08-25-02])

1. **F-1** `scripts/seed-demo.ts` — хардкод-пароль → `DEMO_PASSWORD` из env + запрет при `NODE_ENV=production`; плейсхолдер добавлен в `.env.example`.
2. **F-2** `.gitignore` — `.env` / `.env.*` игнорируются, `*.example` остаются в git (проверено `git check-ignore`).
3. **F-3** `docs/launch-report.md` — баннер DEPRECATED (канон — `orchestrator_doc/`).
4. **H-1 (часть)** навигация выведена из mock: `lib/navigation/sidebar-items.ts` — единый источник конфига; и mock, и drizzle репозиторий используют его (`getSidebarItems: resolveSidebarItems`). Проверено: `tsc --noEmit`, `eslint`, vitest 53/53.

---

## 4. Открытые тикеты (следующие шаги)

| Приоритет | Тикет | Суть |
|-----------|-------|------|
| ✅ | **MIG-SNAPSHOTS / HYBRID-DASH / TZ-RESYNC** | закрыты 2026-08-25: generate → «No changes», grep mock=0, чекбоксы пересняты; ревью 4/4 |
| **P1** | **ТЕСТОВАЯ СЕТКА** (Фаза 2) | ACL-матрица API (employee/hr/admin × tasks/chat/admin/vacations/tickets), Playwright E2E на живом Postgres, pytest protocols (убрать костыль `\|\| test $? -eq 5`) |
| **P2** | F-5…F-11 | co_assignee UI, fuzzy match-assignee, db/client env, rate-limit Redis, перф-метрики, cookie-clear, gitleaks |

---

## 5. Что НЕ вошло (по результатам проверки)

- Секретов в git-истории/трекаемых файлах не найдено (скан всех ref'ов + stash, паттерны ghp_/AKIA/приватные ключи/sk-/пароли БД) — только плейсхолдеры.
- `74 API-роута` и `33 страницы` — подтверждены командами (find/wc), не «около».
- «Пустая миграция из-за пустой schema.ts» — ложная версия: схема 25 таблиц/4 enum'а, конфиг корректен; проблема только в цепочке снапшотов.
- Ложное срабатывание «.env не игнорируется» (отчёт 03) — закрыто фиксом F-2 до ревью; ревьюер подтвердил текущее состояние.

---

*Канон: `orchestrator_doc/PROGRESS.md` (hot), `LOG.md` (журнал). Первичный триаж P0/P1/P2 — предложение агента; финальный — за оператором.*
