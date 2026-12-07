# SNARK — playbook (перенесён)

С 07.12.2026 playbook разделён по структуре Control Hub Kit 2.2.0 (решение [SNARK-008](DECISIONS.md)).
Файл оставлен, потому что на его разделы ссылаются старые записи `LOG.md` и `DECISIONS.md`.

| Было | Стало |
|---|---|
| §1 Роли (двухуровневая модель, SNARK-006/007) | [`roles/ORCHESTRATOR.md`](roles/ORCHESTRATOR.md), [`playbook/PIPELINE.md`](playbook/PIPELINE.md) §1 |
| §2 Карта репозитория | [`PROJECT.md`](PROJECT.md) §2 |
| §3 Алгоритм итерации, правила силы, verify | [`playbook/PIPELINE.md`](playbook/PIPELINE.md) §2–§4, [`playbook/SUPERVISOR.md`](playbook/SUPERVISOR.md) |
| §4 Шаблон промпта исполнителю | [`templates/TASK.md`](templates/TASK.md), правила кода — [`roles/EXECUTOR.md`](roles/EXECUTOR.md) |
| §5 Старт, конец сессии, компрессия | навыки `session-start`, `session-end`; [`playbook/PIPELINE.md`](playbook/PIPELINE.md) §7 |
| §6 Naming conventions | [`playbook/PIPELINE.md`](playbook/PIPELINE.md) §5 |
| §7 Plan mode + Auto | [`playbook/PIPELINE.md`](playbook/PIPELINE.md) §3 и §8 |
| §8 Типичные ошибки | [`playbook/PIPELINE.md`](playbook/PIPELINE.md) §9 |
| §9 Текущий фокус | [`PROGRESS.md`](PROGRESS.md) → «Следующее» |

Прежний текст — в истории git: `git show 0ab7133:orchestrator_doc/ORCHESTRATOR.md`.
