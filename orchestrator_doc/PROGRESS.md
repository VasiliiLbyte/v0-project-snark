# SNARK — Прогресс (hot state)

Горячий слой: ≤150 строк. Обновляется каждую сессию. Коммитится в `main` после сессии.
Лог сессий → [`LOG.md`](LOG.md). Детальная карта → [`archive/STATE-2026-07.md`](archive/STATE-2026-07.md).

Последнее обновление: 2026-08-27 [надзорный] (живой QA чата v2: работает — аватары/бабблы/presence/реакции/send. **Найден+исправлен критич. layout-баг** (композер уходил за экран → `chat-shell` h-full+grid-rows) + чистка мёртвых deps (`@shadcn/react`, `radix-ui` umbrella → `@radix-ui/react-slot`). Verify: tsc 0 · vitest 56/56 · lint 0 · build OK. Коммит по «go»)

## Архитектура

Монорепо `VasiliiLbyte/v0-project-snark` (`main`): **snark-portal** (Next.js :3000) + **snark-protocols** (FastAPI :8000), PostgreSQL / MinIO / Redis.
Prod portal: NSSM `snark-portal` на `192.168.1.236`. Оркестрация: `orchestrator_doc/`.
CI: корневой [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (portal + **e2e Playwright** + protocols, paths-filter).
Порядок зависимостей: protocols API → portal UI/proxy → prod deploy.

## Текущая фаза

**Чат v2 (переработка):** код фаз A–C в рабочем дереве (серия 06–13). **Гейт Ф2** заверен по коду надзорным. Живой смоук чата + Playwright typing/edit — перед заверением гейтов Чат A/B/C.

## Сделано (итог)

MVP портала live: auth, 33 страницы, 74 API routes, tasks/chat/protocols, 20 миграций.
- **CHAT-REWRITE A–C** (2026-08-27, рабочее дерево): монолит → `components/chat/*` ≤300 + `hooks/use-chat-page.ts`; shadcn Message/Bubble/Marker/Attachment/MessageScroller; SSE typing/presence/read/reaction; реакции/pin в metadata; presign вложений; поиск; `cleanup:chat-test`; E2E typing+edit. tsc/vitest/lint OK. Коммит ждёт «go».
- **Гейт Ф2 Playwright** заверен надзорным (2026-08-27, условия DEMO_PASSWORD + CI после push).
Детали → [`archive/STATE-2026-07.md`](archive/STATE-2026-07.md) + LOG.

## Следующее

1. **«go» на коммит** серии чата [06–13] (+ опц. Playwright 01–04); **push НЕ делать** (SYNC-SERVER).
2. **Заверение надзорным** гейтов Чат A/B/C (смоук 3 роли + Playwright с DEMO_PASSWORD).
3. Чистка демо-каналов: `pnpm cleanup:chat-test` → `--apply`.
4. **D-2** отложен. Беклог: A-3, A-6 defense-in-depth, R-5, P-4/P-5/P-6, прод-миграция 0020.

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
