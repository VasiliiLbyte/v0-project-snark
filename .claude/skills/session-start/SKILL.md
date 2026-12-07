---
name: session-start
description: Старт сессии ведущего агента SNARK — сводка состояния проекта одним экраном без изменений в файлах. Запускать только по прямой команде оператора.
---
<!-- generated-by: sync-adapters · источник: .agents/skills/session-start/SKILL.md · не править руками, после правки источника: bash orchestrator_doc/scripts/sync-adapters.sh -->

# session-start: старт сессии

Роль: **ведущий агент SNARK** (`orchestrator_doc/roles/ORCHESTRATOR.md`). Пути — от корня репозитория
`/Users/vasilii/Desktop/code /v0-project-snark-1` (в shell — в кавычках). Ничего не меняй.

Аргументы (необязательно): текст после имени навыка — на чём сфокусироваться.

1. Прочитай `orchestrator_doc/roles/ORCHESTRATOR.md` и `orchestrator_doc/PROJECT.md`.
2. Прочитай `orchestrator_doc/PROGRESS.md` целиком и только 3 верхние записи `orchestrator_doc/LOG.md`
   (до третьего разделителя `---` после заголовка). Весь журнал не грузи.
3. Посмотри открытые карточки: `ls -t orchestrator_doc/.tasks | head -10`. Прочитай те, где статус
   не `выложено` и есть раздел APPROVE без ответа или итог проверки без коммита.
4. Git только чтением: `git status -sb`, `git log --oneline -5`, `git rev-list --left-right --count origin/feature/tasks-rewrite...HEAD`.
   Чужие незакоммиченные правки назови, но не трогай.
5. Выполни `bash orchestrator_doc/scripts/hub-lint.sh`. Каждый WARN — в «Расхождения».
6. Если оператор попросил сверить пилот и среда разрешает сеть, `python3 deploy/ubuntu/access/client.py status`.
   Иначе бери версию на пилоте из `PROGRESS.md` с пометкой источника.

Сводка одним экраном:
- **В работе:** задачи и карточки, кто держит мяч
- **Ждёт решения оператора:** APPROVE, «go» на push или выпуск, вопросы, HOLD
- **Ждёт выпуска:** ID, коммит, миграции
- **Расхождения:** грязная рабочая копия, ветка впереди или позади origin, замечания hub-lint
- **Предлагаю следующим:** 1–3 пункта из «Следующее» с обоснованием
