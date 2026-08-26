# SNARK — Прогресс (hot state)

Горячий слой: ≤150 строк. Обновляется каждую сессию. Коммитится в `main` после сессии.
Лог сессий → [`LOG.md`](LOG.md). Детальная карта → [`archive/STATE-2026-07.md`](archive/STATE-2026-07.md).

Последнее обновление: 2026-08-26 (Финальный отчёт для надзорного оркестратора сдан: 6 глав, матрица ТЗ 29 критериев; Ф1/Ф3 закрыты, Ф4 закрыта по ранжиру, Ф2 гейт не пройден — Playwright)

## Архитектура

Монорепо `VasiliiLbyte/v0-project-snark` (`main`): **snark-portal** (Next.js :3000) + **snark-protocols** (FastAPI :8000), PostgreSQL / MinIO / Redis.
Prod portal: NSSM `snark-portal` на `192.168.1.236`. Оркестрация: `orchestrator_doc/`.
CI: корневой [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (portal + protocols, paths-filter).
Порядок зависимостей: protocols API → portal UI/proxy → prod deploy.

## Текущая фаза

## Текущая фаза

**Фаза 4 — Оптимизация: закрыта** (2026-08-26): P-1 бандлы (admin/employees 419→266.8 KB gz, редакторы 305→260.7 KB gz, мёртвые зависимости удалены, lock синхронизирован), P-2 индексы (21 CREATE INDEX + pg_trgm, миграция 0020, dev применена), P-3 (пул pg.Pool подтверждён), A-5 (IDOR x-user-department закрыт — удаление заголовка + резолв отдела из БД), A-6 (страница /forbidden, 403), A-7 (мёртвый код + error.tsx), A-8 (UI загрузки документов). Ревью 2×OK. Повторный замер: API p95 ≤ 12 мс, страницы ≤ 20 мс. Осталось: push-стратегия, A-3 (PII), A-6 defense-in-depth, R-5, P-4/P-5/P-6, Playwright по решению оператора, прод-миграция 0020.
## Сделано (итог)

MVP портала live: auth, 33 страницы, 74 API routes, tasks/chat/protocols, 20 миграций.
Оркестратор: хаб + hot PROGRESS/LOG/archive (2026-07-15).
- **PHASE1-AUDIT** (2026-08-25): 6 criteria проверены командами (dev-учётки 401, mock opt-in+FATAL, COOKIE_SECURE, build/test — PASS; drizzle generate — FAIL: снапшоты 0011–0019 отсутствуют); BUGS.md; фиксы: .gitignore (.env), seed-demo (DEMO_PASSWORD+prod-guard), launch-report DEPRECATED, сайдбар → lib/navigation; vitest 53/53. Commit [2026-08-25-01]
- **PHASE1-FIXES** (2026-08-25): M-1 снапшот 0019_snapshot.json (prevId=0010) → generate «No schema changes» в репо; H-1 mock удалён из drizzle.ts (нейтральные значения + warn, grep=0); T-1 чекбоксы ТЗ пересняты (9 → [x], 4 «частично»); F-4 package-lock.json удалён, packageManager=pnpm.15.4 (CI pnpm 9); ревью 4/4. Commit [2026-08-25-02]
- **PHASE2-TESTGRID** (2026-08-25): ACL-матрица backend (74 route.ts, 105 обработчиков — 7 public/58 auth/30 hr+/9 admin/1 internal) + frontend (35 страниц); находки A-1..A-7 (IDOR documents/preview High, knowledge/news без auth, PII employees, UX-дыры); pytest protocols 83 теста (rc=0, ruff clean), костыль `|| test $? -eq 5` снят; E2E-каркас tests/e2e/ (7 .ts + README, node --check PASS); ревью 4/4. Правки в рабочем дереве, коммит [2026-08-25-03] НЕ создан (распоряжение оператора)
- **MURU-PRACTICES** (2026-08-24): аудит хаба + ТЗ; root AGENTS.md, DECISIONS.md; SYNC-SERVER подготовлен к оператору
**CI-ROOT** `dce5861`: корневой workflow, мёртвый nested CI удалён; GitHub run [#29410282859](https://github.com/VasiliiLbyte/v0-project-snark/actions/runs/29410282859) — portal + protocols OK.
Детали → [`archive/STATE-2026-07.md`](archive/STATE-2026-07.md).

## Следующее

1. **Фаза 2 — фиксы ACL** (A-3..A-7, BUGS.md): ~~A-1 IDOR (исправлен [2026-08-25-04])~~, ~~A-2 requireAuth (исправлен [2026-08-25-04])~~, остались: A-3 политика employees (решение архитектора), A-4 server-gate /admin/users, A-5 инжект x-user-department, A-6 гейт в layout, A-7 чистка middleware
2. **Фаза 2 — повторный ручной прогон** (Cursor, данные посеяны seed:content): A-1-регресс (P0-3: employee → restricted preview → 404), P0-2 (public preview открывается), P2-6 (согласование отпуска), P2-7 (документы), P2-9 (карточки news/knowledge); затем E2E Playwright: `pnpm add -D @playwright/test && npx playwright install chromium` → `npx playwright test`
3. **SYNC-SERVER** (оператор): закоммитить/запушить серверные правки (README + NSSM/.bat) с `192.168.1.236` → `git pull` локально. **До этого — никаких DEP.**
4. `/booking` — реализация (сейчас заглушка)
5. Service Desk v2: комментарии и вложения заявок
6. `GET /api/dashboard` + настраиваемые виджеты
7. Ответить на вопросы оператору в `DEPLOY.md` §7

## Блокеры

| Блокер | Основание |
|--------|-----------|
| **SYNC-SERVER отложен** (2026-08-25) | Оператор не работает с сервером; DEP-* заморожены до возобновления |
| ~~Миграции Drizzle (M-1, HIGH)~~ | ✅ закрыт 08-25: снапшот 0019 восстановлен, generate → «No schema changes» |
| ~~Гибридный data-слой (H-1)~~ | ✅ закрыт 08-25: mock полностью убран из drizzle.ts (grep=0) |
| Python protocols — внешние зависимости | ffmpeg, HF_TOKEN, STT/LLM ключи |
| Нет Python тестов | `def test_*` в protocols отсутствуют (CI pytest exit 5 — OK) |

## Ожидает деплоя (Pending deploy)

**Правило:** никаких DEP до завершения SYNC-SERVER. Детали — [`DEPLOY.md`](DEPLOY.md).

| ID | Описание | Target | Статус | Дата |
|----|----------|--------|--------|------|
| — | Нет открытых DEP | — | — | — |
