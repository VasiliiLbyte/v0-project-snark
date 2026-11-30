<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# SNARK — Корпоративный портал: правила для агентов

Единые правила для **любого агента**, работающего с этим репозиторием (Cursor, AutoClaw, субагенты,
agent cluster). Паттерн перенесён из muru-storefront/AGENTS.md + собственная «Правила силы» проекта.
Детальные Cursor-rules: `.cursor/rules/` (обязательны к прочтению перед кодом).

## Проект

- Внутренний портал компании: справочник сотрудников, оргструктура, новости, документы, база знаний,
  Service Desk, HR/отпуска, задачи, чат, протоколы совещаний (AI), админ-панель.
- Репозиторий: `VasiliiLbyte/v0-project-snark`, ветка `main`.
- Стек: Next.js 16 (App Router) · TypeScript · Tailwind + shadcn/ui · PostgreSQL (Drizzle ORM) ·
  MinIO (S3) · JWT · Python FastAPI + Celery (`services/protocols`).
- Память и playbook проекта — в `orchestrator_doc/` (см. `ORCHESTRATOR.md`, `PROGRESS.md`).

## Структура

| Путь | Назначение |
|------|-----------|
| `app/` | snark-portal (Next.js, :3000) |
| `services/protocols/` | snark-protocols (FastAPI + Celery, :8000) |
| `orchestrator_doc/` | Хаб оркестратора: PROGRESS (hot), LOG, SPEC, DECISIONS, API_CONTRACT, DEPLOY |
| `docs/` | Детальные ТЗ: `TZ_MODULES_SNARK.md`, `TZ_TASKS_CHAT_V2.md` |
| `.cursor/rules/` | Правила для Cursor и агентов (7 файлов) |

## Правила силы

1. **Typecheck перед коммитом:** `pnpm typecheck` обязателен; сборка без `ignoreBuildErrors`.
2. **Миграции Drizzle** — только через `pnpm db:generate`; ручной SQL для индексов запрещён.
3. **Mock-режим** — только единая точка `lib/config/mode.ts`; прямые чтения `process.env.USE_MOCK_DB`
   в коде запрещены. `NODE_ENV=production` + `USE_MOCK_DB=true` = FATAL.
4. **Секреты** — только в `.env.local` (в git не попадают). Значения секретов не выводить в чат/отчёты.
5. **Порядок при зависимостях:** `snark-protocols` (API) → `snark-portal` (proxy/UI) → prod deploy.
6. **Контракт Portal ↔ Protocols** — `orchestrator_doc/API_CONTRACT.md`; при изменении API сначала Python,
   затем portal; при расхождении код = источник истины.
7. **Один промпт = одна цель = один target** (`snark-portal` | `snark-protocols`).
8. **Git:** коммиты с ID промпта `type: описание [YYYY-MM-DD-NN]`; **push — только после явного «go» оператора**.
9. **Память проекта:** PROGRESS/LOG обновляются только **после** verify; LOG — append-only, новые сверху.
10. **Сквозные стандарты:** даты в UI `ДД.ММ.ГГГГ` (хранение ISO 8601), телефоны `+7 (XXX) XXX-XX-XX`,
    email `@snark.ru`; 152-ФЗ: персданные только авторизованным + audit log.
11. **Файлы:** presigned S3, лимиты 50 МБ (10 МБ аватар).
12. **Проверка вёрстки.** После каждого изменения, затрагивающего интерфейс, открой изменённые экраны и формы
    в браузере на `1920×1080` и на ширине `375px`. Проверь выравнивание, переполнение, прокрутку и доступность
    основных кнопок. При исправлении регрессии проверь указанные пользователем размер окна и браузер и добавь
    сценарий Playwright. После выкладки повтори проверку затронутых экранов на пилоте.

## Verify перед завершением задачи

```bash
# portal
pnpm typecheck && pnpm test && pnpm lint
# protocols
cd services/protocols && ruff check src/   # pytest — когда появятся тесты
```

## Старт работы

1. Прочитай `orchestrator_doc/PROGRESS.md` → «Следующее» (и LOG.md — последняя запись).
2. Прочитай релевантные `.cursor/rules/*.mdc` (особенно `55-executor-portal.mdc`, `architecture-and-routes.mdc`,
   `core-guardrails.mdc`, `data-and-security.mdc`, `development-workflow.mdc`).
3. Один шаг за раз; после verify — отчёт (что сделано, вывод проверок, риски, нужен ли DEP).
