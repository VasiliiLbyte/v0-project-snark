# .tasks/

Карточки задач, которым нужен APPROVE плана (`playbook/PIPELINE.md` §3) или несколько сессий,
и разборы инцидентов. Мелкие задачи живут только в `LOG.md` и сообщениях коммитов.

| Файл | Шаблон | Создание |
|---|---|---|
| `YYYY-MM-DD-NN-<имя>.task.md` | `templates/TASK.md` | `bash orchestrator_doc/scripts/new-task.sh task <ID> <имя>` |
| `YYYY-MM-DD-INC-<СУТЬ>.incident.md` | `templates/INCIDENT.md` | `bash orchestrator_doc/scripts/new-task.sh incident INC-<СУТЬ>` |

Файлы задач не удаляются и не переписываются задним числом. Если план изменился, дописывается
раздел с датой. Карточки коммитятся вместе с журналом.
