---
name: task-start
description: Начать задачу SNARK — выдать ID, сделать разведку, составить план и остановиться до APPROVE, если задача рискованная. Аргумент — что нужно сделать. Запускать только по прямой команде оператора.
---
<!-- generated-by: sync-adapters · источник: .agents/skills/task-start/SKILL.md · не править руками, после правки источника: bash orchestrator_doc/scripts/sync-adapters.sh -->

# task-start: новая задача

Роль: **ведущий агент SNARK** (`orchestrator_doc/roles/ORCHESTRATOR.md`). Пути — от корня репозитория.

Аргументы: текст после имени навыка — что нужно и зачем. Если суть неясна, задай оператору
1–3 конкретных вопроса с вариантами и рекомендацией и дождись ответа.

1. **ID.** `bash orchestrator_doc/scripts/next-id.sh TASK`. Если оператор назвал ID, используй его.
2. **Контекст.** `orchestrator_doc/PROGRESS.md`; по теме — `DECISIONS.md`, `SPEC.md`, `API_CONTRACT.md`,
   нужные `.cursor/rules/*.mdc`. Для кода Next.js — руководство в `node_modules/next/dist/docs/`.
3. **Разведка только чтением.** Файлы, функции, таблицы и миграции (`lib/db/schema.ts`,
   `lib/db/migrations/`), проверки прав, тесты, Playwright-сценарии. Определи target:
   `snark-portal` или `snark-protocols`. Два target — две задачи, protocols первым.
4. **План.** Файлы и что меняется, тесты, проверка вёрстки, риски, нужны ли миграция и выпуск.
   Пройди красные флаги из `orchestrator_doc/playbook/SUPERVISOR.md` §4.
5. **APPROVE.** Сверь задачу со списком `orchestrator_doc/playbook/PIPELINE.md` §3.
   - В списке: `bash orchestrator_doc/scripts/new-task.sh task <ID> <имя>`, заполни разделы 1–6
     карточки, покажи план оператору и **остановись**. До APPROVE код и файлы приложения не меняются.
   - Не в списке: покажи план в 3–7 строк и переходи к реализации по блоку правил кода в `AGENTS.md`.
6. После APPROVE запиши ответ оператора в раздел 7 карточки и работай по плану. Если план меняется
   по существу, снова спроси.

Итог оператору: ID, target, план, нужен ли APPROVE и почему, модель (для рискованных — сильнейшая,
reasoning `high`).
