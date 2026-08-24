# SNARK — Лог сессий

Append-only. **Новые записи — строго сверху.** Детальная инвентаризация — [`archive/`](archive/).
Горячее состояние — [`PROGRESS.md`](PROGRESS.md).

Формат: дата, ID промптов, verified (SHA/вывод), инциденты и откат, следующий шаг.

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
