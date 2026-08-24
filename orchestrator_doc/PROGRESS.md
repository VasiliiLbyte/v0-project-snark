# SNARK — Прогресс (hot state)

Горячий слой: ≤150 строк. Обновляется каждую сессию. Коммитится в `main` после сессии.
Лог сессий → [`LOG.md`](LOG.md). Детальная карта → [`archive/STATE-2026-07.md`](archive/STATE-2026-07.md).

Последнее обновление: 2026-08-25 (Фаза 1 закрыта, сессия [2026-08-25-02])

## Архитектура

Монорепо `VasiliiLbyte/v0-project-snark` (`main`): **snark-portal** (Next.js :3000) + **snark-protocols** (FastAPI :8000), PostgreSQL / MinIO / Redis.
Prod portal: NSSM `snark-portal` на `192.168.1.236`. Оркестрация: `orchestrator_doc/`.
CI: корневой [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (portal + protocols, paths-filter).
Порядок зависимостей: protocols API → portal UI/proxy → prod deploy.

## Текущая фаза

**Фаза 1 — ЗАКРЫТА** (2026-08-25, [2026-08-25-02]): все 6 security-критериев подтверждены (в т.ч. db:generate → «No schema changes»); BUGS.md: M-1/H-1/T-1/F-4 → исправлено, F-1..F-3 — ранее; mock полностью убран из drizzle. **Дальше по ТЗ «Встреча 15.07.26»: Фаза 2 — Тестовая сетка**

## Сделано (итог)

MVP портала live: auth, 33 страницы, 74 API routes, tasks/chat/protocols, 20 миграций.
Оркестратор: хаб + hot PROGRESS/LOG/archive (2026-07-15).
- **PHASE1-AUDIT** (2026-08-25): 6 criteria проверены командами (dev-учётки 401, mock opt-in+FATAL, COOKIE_SECURE, build/test — PASS; drizzle generate — FAIL: снапшоты 0011–0019 отсутствуют); BUGS.md; фиксы: .gitignore (.env), seed-demo (DEMO_PASSWORD+prod-guard), launch-report DEPRECATED, сайдбар → lib/navigation; vitest 53/53. Commit [2026-08-25-01]
- **PHASE1-FIXES** (2026-08-25): M-1 снапшот 0019_snapshot.json (prevId=0010) → generate «No schema changes» в репо; H-1 mock удалён из drizzle.ts (нейтральные значения + warn, grep=0); T-1 чекбоксы ТЗ пересняты (9 → [x], 4 «частично»); F-4 package-lock.json удалён, packageManager=pnpm.15.4 (CI pnpm 9); ревью 4/4. Commit [2026-08-25-02]
- **MURU-PRACTICES** (2026-08-24): аудит хаба + ТЗ; root AGENTS.md, DECISIONS.md; SYNC-SERVER подготовлен к оператору
**CI-ROOT** `dce5861`: корневой workflow, мёртвый nested CI удалён; GitHub run [#29410282859](https://github.com/VasiliiLbyte/v0-project-snark/actions/runs/29410282859) — portal + protocols OK.
Детали → [`archive/STATE-2026-07.md`](archive/STATE-2026-07.md).

## Следующее

1. **Фаза 2 — Тестовая сетка** (следующая по ТЗ): ACL-матрица API (employee/hr/admin × tasks/chat/admin/vacations/tickets), Playwright E2E на живом Postgres, pytest protocols (убрать костыль `|| test $? -eq 5`), ручной прогон 33 страниц → BUGS.md
2. **SYNC-SERVER** (оператор): закоммитить/запушить серверные правки (README + NSSM/.bat) с `192.168.1.236` → `git pull` локально. **До этого — никаких DEP.**
3. `/booking` — реализация (сейчас заглушка)
4. Service Desk v2: комментарии и вложения заявок
5. `GET /api/dashboard` + настраиваемые виджеты
6. Ответить на вопросы оператору в `DEPLOY.md` §7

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
