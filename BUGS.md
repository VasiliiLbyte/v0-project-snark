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
| **M-1** | **high** | Drizzle: снапшоты 0011–0019 отсутствуют в `lib/db/migrations/meta/` (11 из 20); `db:generate` даст конфликтную миграцию (дубликаты type/table), CI-drift-чек невозможен, на БД с применёнными 0011–0019 migrate упадёт | **открыт** — тикет |
| **H-1** | **medium** | Гибридный слой `portal-repository.drizzle.ts`: `getSidebarItems` был 100% из mock (565), `getDashboardData` — `{...fallback}` из mock (:531-549), `getProfileData` — mock при `!userId`/пустоте (:960-962, :1074-1100). Симптомы: фейковый профиль возможен, сбои маскируются | **частично** — сайдбар исправлен (фиксы), dashboard/profile — тикет |
| **T-1** | **medium** | Документация: чекбоксы `TZ_TASKS_CHAT_V2.md` устарели — реализованы: SSE real-time, вложения MinIO (0015), notifications+bell (0017), @mention, sync action-items→tasks, reminders worker, канбан, edit/delete сообщений, каналы отделов (0019); строка «Выполнено на 03.07.2026 (без SSE…)» неактуальна | **открыт** — переснять чекбоксы |
| **F-1** | **low** | `scripts/seed-demo.ts:9` — захардкоженный дефолтный пароль в git (известный кред в истории) | ✅ **исправлено** (08-25): `DEMO_PASSWORD` из env + guard `NODE_ENV=production` |
| **F-2** | **low** | `.gitignore` не покрывал голый `.env` (латентный футган `cp .env.local .env`) | ✅ **исправлено** (08-25): `.env` + `.env.*` с whitelist `*.example` |
| **F-3** | **low** | `docs/launch-report.md` — эпоха state-routing («no backend/API/auth»), вводит в заблуждение | ✅ **исправлено** (08-25): баннер DEPRECATED, канон → `orchestrator_doc/` |
| **F-4** | **low** | Двойные lockfile'ы: `package-lock.json` (545 КБ) + `pnpm-lock.yaml`, нет `packageManager` в package.json | **открыт** — выбрать pnpm, удалить npm-lock, добавить `packageManager` |
| **F-5** | **low** | `co_assignee` есть в backend/API (`lib/validators/portal.ts:974,1030`, participants API), нет в UI (только наблюдатели) | **открыт** — UI-тикет |
| **F-6** | **low** | `lib/protocols/match-assignee.ts` — только точное совпадение ФИО; метрика ТЗ «match ≥ 90%» не достигается | **открыт** — fuzzy (Levenshtein/нормализация) |
| **F-7** | info | `lib/db/client.ts:8-11` требует `DATABASE_URL` даже в mock; `ssl.rejectUnauthorized:false` при DATABASE_SSL | **открыт** — пересмотреть (env-управляемый TLS) |
| **F-8** | info | Rate limit чата in-memory (`lib/realtime/rate-limit.ts`, 60/мин) — не общий при мультиинстансе | **открыт** — при масштабировании Redis |
| **F-9** | info | Метрики перфа (SSE<2с, списки<500/300мс) ничем не подкреплены; `db:migrate` на prod не проверялся (сервер вне фокуса) | **открыт** — Фаза 3 (PERF-BASELINE) |
| **F-10** | info | Очистка cookie в logout/refresh без secure-флага (симметрия с установкой) | **открыт** — мелочь |
| **F-11** | info | gitleaks/trufflehog по remote-репо как страховка (следов не найдено) | **открыт** — разовый прогон |

---

## 3. Исправлено в этой сессии (2026-08-25, commit в `main` [2026-08-25-01])

1. **F-1** `scripts/seed-demo.ts` — хардкод-пароль → `DEMO_PASSWORD` из env + запрет при `NODE_ENV=production`; плейсхолдер добавлен в `.env.example`.
2. **F-2** `.gitignore` — `.env` / `.env.*` игнорируются, `*.example` остаются в git (проверено `git check-ignore`).
3. **F-3** `docs/launch-report.md` — баннер DEPRECATED (канон — `orchestrator_doc/`).
4. **H-1 (часть)** навигация выведена из mock: `lib/navigation/sidebar-items.ts` — единый источник конфига; и mock, и drizzle репозиторий используют его (`getSidebarItems: resolveSidebarItems`). Проверено: `tsc --noEmit`, `eslint`, vitest 53/53.

---

## 4. Открытые тикеты (следующие шаги)

| Приоритет | Тикет | Суть |
|-----------|-------|------|
| **P0** | **MIG-SNAPSHOTS** (M-1) | Восстановить снапшоты Drizzle 0011–0019 (рецепт: прогнать `db:generate` с текущей схемой в изолированной копии, выровнять `_journal.json`/tags, убедиться, что повторный generate — пустой). Требует применения к БД с осторожностью |
| **P0** | **HYBRID-DASH** (H-1) | Убрать mock-fallback'и в `getDashboardData`/`getProfileData`: fallback только на явную ошибку + warn-лог; отсутствующий профиль → null/404, а не mock-профиль |
| **P1** | **TZ-RESYNC** (T-1) | Переснять чекбоксы `TZ_TASKS_CHAT_V2.md` по факту кода (отчёт субагента-сверки готов) |
| **P1** | **ТЕСТОВАЯ СЕТКА** (Фаза 2) | ACL-матрица API (employee/hr/admin × tasks/chat/admin/vacations/tickets), Playwright E2E на живом Postgres, pytest protocols (убрать костыль `\|\| test $? -eq 5`) |
| **P2** | F-4…F-11 | lockfile'ы, co_assignee UI, fuzzy match-assignee, db/client env, rate-limit Redis, перф-метрики, cookie-clear, gitleaks |

---

## 5. Что НЕ вошло (по результатам проверки)

- Секретов в git-истории/трекаемых файлах не найдено (скан всех ref'ов + stash, паттерны ghp_/AKIA/приватные ключи/sk-/пароли БД) — только плейсхолдеры.
- `74 API-роута` и `33 страницы` — подтверждены командами (find/wc), не «около».
- «Пустая миграция из-за пустой schema.ts» — ложная версия: схема 25 таблиц/4 enum'а, конфиг корректен; проблема только в цепочке снапшотов.
- Ложное срабатывание «.env не игнорируется» (отчёт 03) — закрыто фиксом F-2 до ревью; ревьюер подтвердил текущее состояние.

---

*Канон: `orchestrator_doc/PROGRESS.md` (hot), `LOG.md` (журнал). Первичный триаж P0/P1/P2 — предложение агента; финальный — за оператором.*
