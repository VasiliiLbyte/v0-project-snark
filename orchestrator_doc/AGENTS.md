# Хаб SNARK: правила папки `orchestrator_doc/`

Общие правила, роль и порядок старта — в [`../AGENTS.md`](../AGENTS.md); Codex загружает его
раньше этого файла. Здесь — только то, что относится к хабу.

Хаб хранит память проекта и оркестрацию. **Код приложения здесь не пишется.** Сессию Codex
лучше открывать в корне репозитория: оттуда видны навыки и правила кода.

## Что где

| Файл | Назначение | Кто правит |
|---|---|---|
| [`PROJECT.md`](PROJECT.md) | Рамка: target, ветки, окружения, команды проверки, роли | при смене архитектуры, ролей, окружений |
| [`PROGRESS.md`](PROGRESS.md) | Горячее состояние, до 150 строк | после проверки, каждую сессию |
| [`LOG.md`](LOG.md) | Журнал сессий, новые записи строго сверху | после проверки, каждую сессию |
| [`DECISIONS.md`](DECISIONS.md) | Решения оператора `SNARK-NNN`, только дописывать | по решению оператора |
| [`SPEC.md`](SPEC.md) | Живое ТЗ, роли и модули | при смене бизнес-логики |
| [`API_CONTRACT.md`](API_CONTRACT.md) | Контракт portal ↔ protocols | вместе с изменением API |
| [`DEPLOY.md`](DEPLOY.md) | Раннбук Ubuntu-стенда и шлюза выпуска | при изменении стенда |
| [`roles/`](roles/) | Роль ведущего агента, правила кода, git и выпуск | источник правил |
| [`playbook/`](playbook/) | Цикл задачи, самопроверка, среды, уроки | источник правил |
| [`templates/`](templates/) | Карточка задачи, выпуск, инцидент, стартовые сообщения | — |
| [`.tasks/`](.tasks/) | Карточки задач с APPROVE и инциденты | агент |
| [`scripts/`](scripts/) | Скрипты хаба (не путать с `../scripts/` приложения) | — |

## Правила хаба

- `LOG.md` и `DECISIONS.md` — только дописывать сверху. Старое решение помечается `Superseded by SNARK-NNN`.
- Запись в `PROGRESS.md` и `LOG.md` — только после проверки. Подпись записи — target или `[хаб]`.
- `PROGRESS.md` держится в пределах 150 строк, закрытые фазы сжимаются, полный текст — в `archive/`.
- Не делать `git reset --hard`, `git clean`, force-push. Коммитить только свои файлы, по путям.
- После правки `../AGENTS.md`, `roles/` или `../.agents/skills/`: `bash orchestrator_doc/scripts/sync-adapters.sh`
  (из корня репо). После правки `roles/EXECUTOR.md` ещё: `bash orchestrator_doc/scripts/install-executor-rules.sh . --force`.
- `CLAUDE.md`, `../CLAUDE.md`, `../.claude/skills/`, `.cursor/rules/00-hub.mdc`, `../.cursor/rules/55-executor.mdc` —
  адаптеры, руками не правятся.

## Скрипты (запуск из корня репо)

| Команда | Что делает |
|---|---|
| `bash orchestrator_doc/scripts/hub-lint.sh` | гигиена хаба: размер журналов, файлы вне git, адаптеры, версия кита, блок правил кода |
| `bash orchestrator_doc/scripts/next-id.sh TASK` | следующий ID задачи на сегодня (`SNARK`, `DEP`, `INC` — другие счётчики) |
| `bash orchestrator_doc/scripts/new-task.sh task <ID> <имя>` | карточка задачи из шаблона |
| `bash orchestrator_doc/scripts/sync-adapters.sh [--check]` | собрать или сверить адаптеры |
| `bash orchestrator_doc/scripts/install-executor-rules.sh . --check` | сверить блок правил кода в `../AGENTS.md` |
