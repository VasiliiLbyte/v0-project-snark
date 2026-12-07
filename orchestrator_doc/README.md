# SNARK — хаб разработки

Память проекта, правила агентов и раннбуки. Код приложения здесь не пишется. Хаб собран по
Control Hub Kit (версия — [`KIT_VERSION`](KIT_VERSION)) и адаптирован под монорепозиторий и Codex.

## Как работать

Одна агентная роль — **ведущий агент в Codex** (решение [SNARK-008](DECISIONS.md)): разведка,
план, код, самопроверка, журнал и выпуск на пилот после «go» оператора. Отдельного надзора нет,
его заменяют протокол [`playbook/SUPERVISOR.md`](playbook/SUPERVISOR.md), APPROVE оператора для
рискованных задач и второй взгляд `$review-agent`.

1. Откройте Codex в корне `/Users/vasilii/Desktop/code /v0-project-snark-1`.
2. `$session-start` — сводка состояния.
3. `$task-start <что нужно>` — ID, разведка, план. Рискованная задача остановится до `APPROVE`.
4. `$verify <ID>` — самопроверка с выводом команд.
5. `go на выпуск <ID>` → `$release <ID> <каталог копии>` — выпуск на `portal.snark.ru` через шлюз.
6. `$session-end` — журнал, решения, проверка хаба, коммит по вашей просьбе.

Без навыков — стартовые сообщения из [`templates/SESSION_PROMPTS.md`](templates/SESSION_PROMPTS.md).

## Документы

| Файл | Назначение |
|---|---|
| [`../AGENTS.md`](../AGENTS.md) | Вход для любого агента: правила проекта, роль, навыки, правила кода |
| [`AGENTS.md`](AGENTS.md) | Правила папки хаба и скрипты |
| [`PROJECT.md`](PROJECT.md) | Рамка: target, ветки, окружения, команды проверки, роли |
| [`PROGRESS.md`](PROGRESS.md) | Горячее состояние: фаза, следующее, блокеры, ожидает выпуска |
| [`LOG.md`](LOG.md) | Журнал сессий, новые сверху |
| [`DECISIONS.md`](DECISIONS.md) | Решения `SNARK-NNN`, только дописывать |
| [`SPEC.md`](SPEC.md) | Живое ТЗ и роли |
| [`API_CONTRACT.md`](API_CONTRACT.md) | Контракт portal ↔ protocols |
| [`DEPLOY.md`](DEPLOY.md) | Ubuntu-стенд, HTTPS, копии, шлюз выпуска |
| [`roles/ORCHESTRATOR.md`](roles/ORCHESTRATOR.md) | Роль ведущего агента |
| [`roles/EXECUTOR.md`](roles/EXECUTOR.md) | Правила кода (блок в `../AGENTS.md`) |
| [`roles/DEPLOY_OPS.md`](roles/DEPLOY_OPS.md) | Git, команды для оператора, выпуск |
| [`playbook/PIPELINE.md`](playbook/PIPELINE.md) | Цикл задачи, APPROVE, ID, статусы, сессии |
| [`playbook/SUPERVISOR.md`](playbook/SUPERVISOR.md) | Протокол самопроверки |
| [`playbook/ENVIRONMENTS.md`](playbook/ENVIRONMENTS.md) | Codex и другие среды, адаптеры, обновление из кита |
| [`playbook/LESSONS.md`](playbook/LESSONS.md) | Уроки из инцидентов |
| [`PERF-BASELINE.md`](PERF-BASELINE.md), [`VALIDATION.md`](VALIDATION.md) | Замеры производительности, первая валидация процесса |
| [`archive/`](archive/) | Сжатые фазы и старые записи журнала |

Детальные ТЗ лежат в репозитории: [`../docs/TZ_MODULES_SNARK.md`](../docs/TZ_MODULES_SNARK.md),
[`../docs/TZ_TASKS_CHAT_V2.md`](../docs/TZ_TASKS_CHAT_V2.md), [`../docs/22_10_2026_TASK_MERGE_UNIFIED.md`](../docs/22_10_2026_TASK_MERGE_UNIFIED.md).

## Карта репозитория

```
/Users/vasilii/Desktop/code /v0-project-snark-1/
├── AGENTS.md             ← вход для агентов (Codex читает сам)
├── .agents/skills/       ← навыки: session-start, task-start, verify, release, session-end
├── .codex/rules/         ← запреты команд для Codex
├── orchestrator_doc/     ← вы здесь (хаб)
├── app/ components/ lib/ ← snark-portal (Next.js)
├── services/protocols/   ← snark-protocols (Python)
├── deploy/ubuntu/        ← Compose-стенд и шлюз выпуска
└── docs/                 ← детальные ТЗ
```
