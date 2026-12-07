---
name: session-end
description: Закрыть сессию ведущего агента SNARK — журнал, решения, адаптеры, проверка хаба и коммит своих файлов по просьбе оператора. Запускать только по прямой команде оператора.
---
<!-- generated-by: sync-adapters · источник: .agents/skills/session-end/SKILL.md · не править руками, после правки источника: bash orchestrator_doc/scripts/sync-adapters.sh -->

# session-end: закрытие сессии

Роль: **ведущий агент SNARK**. Пути — от корня репозитория. Чеклист — `orchestrator_doc/playbook/PIPELINE.md` §7.

Аргументы (необязательно): текст после имени навыка — что ещё учесть в итоге.

1. `orchestrator_doc/PROGRESS.md`: «Последнее обновление» (дата, ID, версия на пилоте), «Текущая фаза»,
   «Сделано», «Следующее», «Блокеры», «Ожидает выпуска» — по факту и только проверенное.
   Файл в пределах 150 строк.
2. `orchestrator_doc/LOG.md`: запись **в начало**, после шапки — дата, target, суть, ID, проверки
   с цифрами, что не проверено, следующий шаг.
3. Решения оператора за сессию — в `orchestrator_doc/DECISIONS.md` (`bash orchestrator_doc/scripts/next-id.sh SNARK`),
   изменения API — в `API_CONTRACT.md`, бизнес-логики — в `SPEC.md`, стенда — в `DEPLOY.md`,
   новые уроки — в `playbook/LESSONS.md`.
4. Если меняли `AGENTS.md`, `orchestrator_doc/AGENTS.md`, `orchestrator_doc/roles/` или `.agents/skills/`:
   `bash orchestrator_doc/scripts/sync-adapters.sh`; после правки `roles/EXECUTOR.md` ещё
   `bash orchestrator_doc/scripts/install-executor-rules.sh . --force`.
5. `bash orchestrator_doc/scripts/hub-lint.sh`. Замечания этой сессии исправь, остальные назови оператору.
   Компрессию `LOG.md` и ротацию только предложи.
6. `git status`. Коммит — если оператор попросил: только файлы этой сессии, по путям, сообщение
   через HEREDOC `docs: … [ID]`. Чужие правки перечисли и не трогай. Push — только после «go».

Итог оператору в 3–5 строк: что закрыто, что ждёт выпуска, что следующее, что осталось незакоммиченным.
