# SNARK — Лог сессий

Append-only. **Новые записи — строго сверху.** Детальная инвентаризация — [`archive/`](archive/).
Горячее состояние — [`PROGRESS.md`](PROGRESS.md).

Формат: дата, ID промптов, verified (SHA/вывод), инциденты и откат, следующий шаг.

---

## 2026-08-26 — сессия 12 — Финальный отчёт для надзорного оркестратора
Промпты: [2026-08-26-08] (6 писателей по главам + сводчик-ревьюер). Коммитов нет.
Verified:
- Сверка с ТЗ «Встреча 15.07.26 Портал ПКФ Снарк» (docx-вложение): матрица 29 критериев (Ф1: 9, Ф2: 7, Ф3: 3, Ф4: 10) — Ф1 и Ф3 закрыты полностью, Ф4 закрыта по согласованному ранжиру, Ф2 гейт НЕ пройден (Playwright E2E не прогнан);
- Сводчик-ревьюер сверил все цифры глав с первоисточниками (бандлы 419→266.8/305→260.7 KB gz, vitest 53→56, pytest 83/83, 21 индекс+pg_trgm, p95 ≤ 10/≤ 12 мс, коммиты bf26864/7728024/3241bcd, 44 файла +765/−1187) — расхождений нет; внесены 8 точечных правок (686836a на remote snark; 2842/650 строк; 0.65 с; сноски sha/4-5-OK);
- Доставка: otchet-final-snark.html + .md (113K символов, 6 глав) в .cluster/snark-final-report-20260826/DELIVERY/;
- Остатки зафиксированы (13 позиций): Playwright, A-3 PII, A-6 defense-in-depth, R-5, P-4/P-5/P-6, прод-миграция 0020, push-стратегия, SYNC-SERVER/DEP заморожены.
Следующее: решения оператора (push, Playwright, A-3) → закрытие остатков → прод-миграция 0020.
---

## 2026-08-26 — сессия 11 — Фаза 4: оптимизация (P-1/P-2/P-3, A-5..A-8)
Промпты: [2026-08-26-07] (4 субагента: bundle-fix P-1, db-indexes P-2, auth-ux A-5..A-8, code-risk; +2 ревьюера: review-code, review-verify). Коммиты НЕ делались (распоряжение оператора).
Verified:
- P-1 бандлы: xlsx → next/dynamic({ssr:false}) (admin/employees **419 → 266.8 KB gz**, чанк по клику), react-markdown → lazy в editor-формах (**305 → 260.7 KB gz**); RSC-страницы просмотра не тронуты (манифесты `{}` — корректно); удалены recharts/react-day-picker/sonner/vaul + ui/chart|calendar|sonner|drawer (0 импортёров); core-js — источника нет, пункт снят; pnpm-lock.yaml синхронизирован (npx pnpm@9.15.4 install --lockfile-only; блокер CI снят);
- P-2 индексы: 21 индекс в schema.ts == 21 CREATE INDEX в 0020_married_kree.sql (0 ALTER/DROP), CREATE EXTENSION pg_trgm первой строкой (замечание риск-аналитика учтено), применена на dev :5434 (pg_indexes/extension подтверждены ревью-верификатором), журнал/снапшот-цепочка целы после 3 перегенераций;
- A-5 (БЕЗОПАСНОСТЬ): IDOR x-user-department закрыт — middleware удаляет входящий заголовок (спуфинг невозможен), отдел из БД (getServerDepartmentId, React.cache, mock-guard), grep: читателей клиентского заголовка не осталось (риск-аналитик R-1 → закрыт);
- A-6: страница /forbidden с rewrite status 403 (не JSON), в PUBLIC_PATHS; живая проверка: employee→/admin=403, /forbidden=200, admin=200;
- A-7: мёртвая ветка /api/auth/ удалена (была недостижима), app/error.tsx + global-error.tsx добавлены;
- A-8: UI загрузки на /documents (admin/hr): Dialog+форма → POST /api/documents/metadata → presigned PUT MinIO → refresh; mock-режим учтён; 3 новых теста (видимость по ролям); vitest 56 passed (было 53);
- P-3: lib/db/client.ts — pg.Pool уже есть, пул подтверждён;
- Повторный замер (prod :3001, N=7): API p95 ≤ 12 мс (цель < 500), страницы ≤ 20 мс — стабильно vs baseline; результаты → .cluster/snark-phase4-opt-20260826/perf-results-after.md;
- Верификация: tsc 0, eslint 0 errors (2 warnings — Фаза 3, чужие), vitest 56, build OK (ревью-верификатор + субагенты);
- Инциденты: pnpm не установлен в системе — lockfile обновлён через npx pnpm@9.15.4; scratch-файлы P-2 убраны из корня репо; perf-results.md Фазы 3 случайно перезаписан повторным прогоном — baseline восстановлен из subagent_03.md.
Следующее: push-стратегия (3+ коммитов Фаз 2-4), A-6 defense-in-depth по 8 страницам, A-3 (PII), R-5 orphan-cleanup, P-4 (Homebrew PG/мусор-контейнеры), P-5 (/api/events), P-6 (SSE), Playwright E2E (по решению оператора), прод-миграция 0020.
---

## 2026-08-26 — сессия 10 — Фаза 3: PERF-BASELINE (замеры «до»)
Промпты: [2026-08-26-06] (4 субагента: Docker, бандлы, API, БД; api-perf упал — замеры выполнены mainline; ревью 5/6 пунктов OK).
Verified:
- API: prod-сборка next start :3001, pnpm perf:bench (scripts/perf-bench.ts, N=7): все API p95 ≤ 10 мс (цель < 500), страницы ≤ 20 мс (< 300); /api/events → 400 без query (P-5); «холодные» 4–100 мс; перезамер ревьюером воспроизвёл цифры;
- Docker: лимитов нет, 4 контейнера, named volumes (bind нет), NAT 0.24 мс, volume 516–800 МБ/с vs хост 1392 МБ/с, PG дефолт (128MB/4GB) — вердикт «практически не тормозит» (P-7); реальные факторы: хост-конкуренция (load ~5/12, AutoClaw 60%), бандлы, индексы;
- Бандлы (prod Turbopack, 50 JS+2 CSS = 2.0 MB raw): admin/employees 419 KB gz (xlsx static), редакторы 305 KB gz (react-markdown), большинство 240–283 KB gz, главная 199; next/dynamic = 0; мёртвые recharts/date-picker/sonner/vaul (P-1);
- БД: EXPLAIN ANALYZE Q1–Q12 (0.008–0.029 мс на малых данных): существующие индексы (tasks/chat_messages/notifications) используются; 12 CREATE INDEX + pg_trgm рекомендованы (P-2);
- BUGS.md: F-9 закрыт, добавлены P-1..P-7; PERF-BASELINE.md создан;
- Инциденты: api-perf-субагент упал (402, рантайм) — задача перевыполнена mainline; портал :3001 поднимался для замеров и остановлен; tmp-логи удалены.
Следующий шаг: Фаза 4 — оптимизация по ранжиру P-1 (бандлы) → P-2 (индексы) → P-3 (пул) и повторный замер.
---

## 2026-08-26 — сессия 9 — повторный ручной прогон (rerun): A-1/A-2/A-4 подтверждены живьём
Промпт: [2026-08-26-05]. Выполнял Cursor (Safari TP), оператор управлял.
Verified (отчёт .cluster/snark-phase2-testgrid-20260825/cursor-test-run.md):
- Итог rerun: PASS 62 / FAIL 1 / BLOCKED 1 (HEAD 3241bcd, порт 3001, БД portal-postgres-dev:5434);
- A-1 подтверждён: public preview → 307 MinIO; restricted → 404 DOCUMENT_NOT_FOUND для employee (admin → 307) — IDOR закрыт;
- A-2 (401 news/knowledge) и A-4 (hr_manager /admin/users → 307 /admin) подтверждены повторно;
- P2: задачи+чек-лист, чат+edit<15м, заявки (2), отпуск подача (баланс 24/28)+согласование/отклонение, карточки news/knowledge (views 3→7) — PASS;
- FAIL /employees → ложная тревога чек-листа (справочник = /contacts);
- BLOCKED /documents upload → новая находка A-8 (нет UI загрузки документов, только API metadata);
- Инцидент: фоновый ACL-батч Cursor упал exit 127 (сбой PATH на tail/head в конце) — на отчёт не влияет.
Следующий шаг: A-3 (решение архитектора), A-5 (инжект x-user-department), A-6 (UX 403), A-7 (чистка middleware), A-8 (UI загрузки документов); затем E2E Playwright.
---

## 2026-08-26 — сессия 8 — ручной E2E-прогон (Cursor + Safari TP) — результат
Промпт: [2026-08-25-04 + CURSOR-PROMPT]. Выполнял Cursor (агент с MCP user-safari-mcp-stp), оператор управлял.
Verified:
- Итог: PASS 48 / FAIL 1 / BLOCKED 10 / SKIP 1 (отчёт .cluster/snark-phase2-testgrid-20260825/cursor-test-run.md);
- A-2 подтверждён живьём: /api/news*, /api/knowledge* без сессии → 401 UNAUTHORIZED;
- FAIL /employees → ложная тревога чек-листа (справочник = /contacts, маршрута /employees нет);
- A-1: BLOCKED — документов в БД 0 (тестовые данные отсутствуют);
- A-4: фактически закрыт — admin/users/layout.tsx редиректит hr_manager → /admin (307);
- ACL-каркас подтверждён: 403/редиректы по ролям employee/hr/admin на всех /admin/*, /tasks, /chat, /support;
- Environment: портал на :3001 (3000 занят MURU), dev-БД port 5434, USE_MOCK_DB=false;
- Дополнение (11:35): создан `scripts/seed-content.ts` (`pnpm seed:content`) — посеяны новости +2, статьи +2, документы +2 (public + restricted для отдела «Дирекция по строительству», файлы в MinIO bucket `snark-portal`), заявка на отпуск +1 (pending). A-1-регресс и P0-2/P2-* теперь прогоняемы. Нюанс: S3-креды в `.env.local` НЕ подходят к локальному MinIO (SignatureMismatch) — запуск seed с override `S3_ACCESS_KEY_ID=minioadmin S3_SECRET_ACCESS_KEY=minioadmin`; стоит обновить `.env.local` или задокументировать креды dev-MinIO.
- Новые наблюдения: UI загрузки документов не найден; контента в dev-БД нет (documents/news/knowledge/vacations = 0) — нужен seed тестовых данных для P0-2/P0-3/P2-*.
Следующий шаг: seed тестовых данных (документы restricted+department, новости, статьи, отпуск) → A-1-регресс; фиксы A-3/A-5/A-6/A-7; E2E Playwright (по установке).
---

## 2026-08-25 — сессия 7 — [2026-08-25-04] Фаза 2: фиксы ACL A-1/A-2 (рабочее дерево, БЕЗ коммита)
Промпты: [2026-08-25-04].
Verified:
- A-1 IDOR documents/preview: portal-repository.types.ts — getDocumentById(id, requester?) → обязательный requester; drizzle + mock — ACL (admin/hr — любой, иначе public или свой департамент из БД); preview-route передаёт requireAuth → {role,userId}; несанкционированный документ → 404 (не раскрываем существование);
- A-2: requireAuth добавлен на /api/knowledge, /api/knowledge/[id], /api/news, /api/news/[id] + обработка AuthError (401) в catch (ранее catch маскировал всё в 500);
- Инфраструктура: tsconfig.json exclude tests/e2e (пакет @playwright/test не установлен — tsc падал TS2307); vitest.config.ts exclude tests/e2e (4 FAIL «нет тестов»);
- Проверки: `tsc --noEmit` → 0; `eslint` (затронутые файлы) → 0; `vitest run` → 12 файлов / 53 passed, 0 failed.
Инциденты: tsconfig.json перезаписан python в LF (был CRLF) — восстановлен из HEAD с CRLF-патчем, diff = 1 строка.
Следующий шаг: A-3..A-7 (по решению оператора), затем прогон E2E и ручной чек-лист 33 страниц.
---

## 2026-08-25 — сессия 6 — [2026-08-25-03] Фаза 2: тестовая сетка (инвентаризация) — правки в рабочем дереве, БЕЗ коммита (распоряжение оператора)
Промпты: [2026-08-25-03] (agent cluster: 4 субагента инвентаризации + adversarial review).
Verified:
- ACL backend: 74 route.ts / 105 обработчиков: 7 public (4 подозрительных: knowledge/news GET без requireAuth), 58 auth, 30 hr+, 9 admin, 1 internal; middleware не защищает API (pass-through для /api/*), защита — точечная requireAuth/requireRole в route.ts (lib/auth/request-auth.ts);
- ACL frontend: 35 page.tsx, 3 уровня (edge-middleware + getServerSession + client); IDOR documents/preview/[id] (getDocumentById без requester, drizzle:912) — High; hr_manager UI /admin/users без данных; x-user-department не инжектится;
- pytest protocols: 83 passed (0.65s, rc=0), ruff All checks passed; ci.yml: костыль `|| test $? -eq 5` снят, install дополнен лёгким набором (без torch/whisper); .venv создан (git-ignored);
- E2E: tests/e2e/ — playwright.config, global-setup (login 3 ролей через /api/auth/login), helpers, 4 spec (admin/modules/vacations-tickets/auth), README; node --check PASS; установка и прогон — оператор (pnpm add -D @playwright/test && npx playwright install chromium); .auth/ добавлен в .gitignore;
- Ревью: OK с замечаниями — все находки подтверждены кодом, 74 route.ts совпали, цифры pytest точны; косметика: заголовки секций отчёта 01 (14→13, 3→4, 9→8 — таблицы точны);
- BUGS.md: добавлен раздел 2а с тикетами A-1..A-7 (A-1 IDOR High, A-2 knowledge/news Medium/High, A-3 PII employees, A-4 UX /admin/users, A-5 недо-доступ x-user-department, A-6 defense-in-depth, A-7 мёртвый код middleware/error.tsx);
Инциденты: нет откатов; perl-замены заменены на python (интерполяция @/$?).
Следующий шаг: фиксы A-1..A-7 и/или прогон E2E + ручной прогон 33 страниц.
---

## 2026-08-25 — сессия 5 — [2026-08-25-02] Фаза 1: фиксы, гейт закрыт
Промпты: [2026-08-25-02] (agent cluster: fixer TZ-RESYNC, fixer HYBRID-DASH, reviewer).
Verified:
- M-1: `0019_snapshot.json` (prevId = id из 0010, UUID-цепочка) → `drizzle-kit generate` в репо — «No schema changes, nothing to migrate»; `_journal.json` — 20 записей, теги 1:1 с SQL;
- H-1: `grep mockPortalRepository` по `portal-repository.drizzle.ts` = 0; нейтральные дашборд/профиль + warn; типы соблюдены; tsc --noEmit 0, eslint 0, vitest 53/53;
- T-1: чекбоксы `TZ_TASKS_CHAT_V2.md` пересняты (9 → [x], 4 «частично» с пометками), строка «03.07.2026» актуализирована на 25.08.2026; матрица Приложения А (@упоминания → ✓);
- F-4: `package-lock.json` удалён (git+диск), `packageManager: pnpm@9.15.4` (CI pnpm 9);
- Ревью: 4/4 OK (отчёт .cluster/snark-phase1-fixes-20260825/review.md);
Инциденты: артефакты generate в scratch (вне репо) — удалены при чистке; перловые замены с @/$? — дважды переделывались, ок.
Следующий шаг: Фаза 2 — Тестовая сетка (ACL-матрица, E2E, pytest protocols).

## 2026-08-25 — сессия 4 [2026-08-25-01] Фаза 1 — Безопасность и честный аудит

**Промпты:** `2026-08-25-01` (agent cluster: 4 аудитора + ревьюер)

**Verified (команды):**
- Критерии security: dev-учётки prod-401 PASS; mock opt-in+FATAL PASS; COOKIE_SECURE PASS; build/test без ignoreBuildErrors PASS (tsc exit 0, eslint exit 0, vitest 53/53); секреты в git PASS (0 находок, все refs + 2 stash); **drizzle generate FAIL** — снапшоты 0011–0019 отсутствуют, generate в изолированной копии дал 0020_audit_conflict_probe.sql (конфликт, не пусто)
- BUGS.md заведён (M-1 high; H-1 medium; T-1 medium; F-1..F-11)
- Фиксы: F-1 seed-demo (DEMO_PASSWORD env + prod-guard), F-2 .gitignore (.env), F-3 launch-report DEPRECATED, H-1 сайдбар → lib/navigation (mock и drizzle используют resolveSidebarItems)
- Сверка ТЗ: 74 route.ts, 33 page.tsx, 20 миграций подтверждены; SSE/вложения/notifications/канбан — реализованы (ТЗ устарел, см. T-1)
- ТЗ-документ: «Встреча 15.07.26 Портал ПКФ Снарк» (4 фазы) — канон

**Инциденты / откат:**
- Артефакт-миграция 0020, созданная эмпирическим прогоном generate в репо — откачена (git checkout + rm), миграции не тронуты
- Секреты в отчёты не выводились (маскировка)

**Следующий шаг:** MIG-SNAPSHOTS (P0), HYBRID-DASH (P0), TZ-RESYNC (P1), Фаза 2 — Тестовая сетка

---

## 2026-08-24 — сессия 3 [2026-08-24-01] Аудит хаба + практики muru

**Промпты:** `2026-08-24-01` (агент AutoClaw, без executor-Cursor)

**Verified:**
- Прочитаны целиком: ORCHESTRATOR, PROGRESS, LOG, SPEC, VALIDATION, API_CONTRACT, DEPLOY, archive/STATE-2026-07.md, README хаба; docs/TZ_MODULES_SNARK.md, TZ_TASKS_CHAT_V2.md (структура + ключевые секции), day1/day2/launch-report, phase2-app-router-dod.md
- Создан root AGENTS.md (правила для всех агентов, гард Next.js 16, «Правила силы»)
- Создан orchestrator_doc/DECISIONS.md (SNARK-001…003, append-only)
- Hub README/PROGRESS обновлены; расхождений код ↔ документация на read-only аудите не выявлено
- SYNC-SERVER: 192.168.1.236 на ping не ответил (Windows ICMP), команды оператору подготовлены (DEPLOY.md §7)
- Код приложения не менялся

**Инциденты / откат:** нет

**Следующий шаг:** ТЗ первой большой задачи от оператора → agent cluster; ответы на DEPLOY.md §7

---

## 2026-07-15 — сессия 2 [2026-07-15-02] CI-ROOT

**Промпты:** `2026-07-15-02`

**Verified:**
- Commit `dce5861`: `.github/workflows/ci.yml` (jobs changes/portal/protocols, dorny/paths-filter@v3)
- Удалён `services/protocols/.github/workflows/ci.yml`
- Lint fix: `hooks/use-realtime-events.ts`; ruff import sort + pyproject ignores
- GitHub Actions run [29410282859](https://github.com/VasiliiLbyte/v0-project-snark/actions/runs/29410282859): **changes ✓ portal ✓ protocols ✓** (push `main`)
- Локально (исполнитель): typecheck/test 52/52/lint OK; ruff OK; pytest 0 collected (exit 5)

**Инциденты / откат:**
- Annotations: Node.js 20 deprecation warnings на actions (не блокер)
- Откат: `git revert dce5861` + push

**Следующий шаг:** SYNC-SERVER (оператор); DEPLOY §7 ответы

---

## 2026-07-15 — сессия CORR [2026-07-15-CORR]

**Промпты:** мета-сессия (без executor)

**Verified:**
- Аудит F1–F4 принят: незакоммиченный хаб, PM2 в docs vs NSSM на prod, мёртвый CI в `services/protocols/.github/`
- PROGRESS разбит на hot/archive/LOG; DEPLOY переписан под NSSM
- ORCHESTRATOR + mdc обновлены; относительные пути
- Commits `3cb3bbf` + `c3f71d5` pushed на `origin/main` (оператор)

**Инциденты / откат:**
- Нет runtime-инцидентов (только документация)
- Откат коммита: `git revert <sha>` или `git reset` до push

**Следующий шаг:**
1. Оператор: `git push` после «go»
2. Оператор: SYNC-SERVER (NSSM-скрипты с `192.168.1.236`)
3. Executor: `2026-07-15-02` CI-ROOT

---

## 2026-07-15 — сессия 1 [2026-07-15-01]

**Промпты:** `2026-07-15-01`

**Verified:**
- `docs/phase2-app-router-dod.md` — 16/18 пунктов закрыты (read: `app/page.tsx`, `middleware.ts`, `sidebar.tsx`, repositories, tests)
- Workflow валидирован → [`VALIDATION.md`](VALIDATION.md)

**Инциденты / откат:** нет

**Следующий шаг:** инициализация оркестратора (сессия 0) + CORR

---

## 2026-07-15 — сессия 0 (инициализация)

**Промпты:** —

**Verified:**
- Создан хаб `orchestrator_doc/`: ORCHESTRATOR, PROGRESS, SPEC, API_CONTRACT, DEPLOY, `60-orchestrator.mdc`
- Executor rules: `55-executor-portal.mdc`, `55-executor-protocols.mdc`
- Обновлены `development-workflow.mdc`, `architecture-and-routes.mdc`, root README

**Инциденты / откат:** хаб не был закоммичен до CORR (F1 аудита)

**Следующий шаг:** `2026-07-15-01` phase2 DoD sync
