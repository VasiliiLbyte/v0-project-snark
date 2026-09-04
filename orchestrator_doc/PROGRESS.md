# SNARK — Прогресс (hot state)

Горячий слой: ≤150 строк. Обновляется каждую сессию. Коммитится в `main` после сессии.
Лог сессий → [`LOG.md`](LOG.md). Детальная карта → [`archive/STATE-2026-07.md`](archive/STATE-2026-07.md).

Последнее обновление: 2026-08-27 [надзорный] (живой QA TASKS-REWRITE `feature/tasks-rewrite`: dnd-kit drag+persist, слайд-овер, 3 вида, хоткеи, labels/bulk API — **всё работает, критбагов нет**; миграции 0021/0022 применены на dev. Verify: tsc 0 · vitest 56/56 · lint 0 · build OK. Гейты A/B/C заверены. Коммит по «go»)

## Архитектура

Монорепо `VasiliiLbyte/v0-project-snark` (`main`): **snark-portal** (Next.js :3000) + **snark-protocols** (FastAPI :8000), PostgreSQL / MinIO / Redis.
Prod portal: NSSM `snark-portal` на `192.168.1.236`. Оркестрация: `orchestrator_doc/`.
CI: корневой [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (portal + **e2e Playwright** + protocols, paths-filter).
Порядок зависимостей: protocols API → portal UI/proxy → prod deploy.

## Текущая фаза

**TASKS-REWRITE** (серия [2026-08-27-15..]): Фазы A–C на `feature/tasks-rewrite`, **гейты A/B/C заверены надзорным живым QA** (2026-08-27): dnd-kit drag+persist, слайд-овер, 3 вида, хоткеи, API OK; критбагов нет; миграции 0021/0022 применены на dev. Коммит по «go». CHAT-REWRITE уже в `main` (`3182444`).

## Сделано (итог)

MVP портала live: auth, 33 страницы, 74+ API routes, tasks/chat/protocols, 22 миграции.
- **CHAT-REWRITE A–C** — в `main` (`3182444`).
- **TASKS-REWRITE A–C** (рабочая ветка): `boardOrder`+aggregates+reorder; dnd-kit kanban; Sheet-деталь; list/calendar; hotkeys; bulk; labels schema+API; checklist `sortOrder`. tsc/vitest/lint OK.
- **Гейт Ф2 Playwright** заверен надзорным (2026-08-27).
Детали → [`archive/STATE-2026-07.md`](archive/STATE-2026-07.md) + LOG.

## Следующее

1. **«go» на коммит** TASKS-REWRITE (`feature/tasks-rewrite`); **push НЕ делать**.
2. **Заверение надзорным** гейтов Задачи A/B/C (смоук 3 роли: drag/reorder, слайд-овер, list/calendar, bulk, labels).
3. Локально: `pnpm db:migrate` (0021 board_order, 0022 labels).
4. **D-2** отложен. Беклог: A-3, A-6, R-5, P-4/P-5/P-6, прод-миграция 0020–0022.

## Блокеры

| Блокер | Основание |
|--------|-----------|
| **SYNC-SERVER отложен** (2026-08-25) | Оператор не работает с сервером; DEP-* заморожены |
| Python protocols — внешние зависимости | ffmpeg, HF_TOKEN, STT/LLM ключи |

## Ожидает деплоя (Pending deploy)

**Правило:** никаких DEP до завершения SYNC-SERVER. Детали — [`DEPLOY.md`](DEPLOY.md).

| ID | Описание | Target | Статус | Дата |
|----|----------|--------|--------|------|
| — | Нет открытых DEP | — | — | — |
