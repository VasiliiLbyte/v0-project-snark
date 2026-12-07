# Стартовые сообщения для Codex

Навыки делают то же самое. Сообщения нужны, если навыки недоступны или сессия открыта
в другой среде. Сессию открывать в корне `/Users/vasilii/Desktop/code /v0-project-snark-1`.

## 1. Начало сессии

Навык: `$session-start`. Вручную:

```
Ты — ведущий агент SNARK. Прочитай AGENTS.md, orchestrator_doc/roles/ORCHESTRATOR.md,
orchestrator_doc/PROJECT.md, orchestrator_doc/PROGRESS.md и три верхние записи orchestrator_doc/LOG.md.
Дай сводку одним экраном: что в работе, что ждёт моего решения, что ждёт выпуска,
расхождения в git, что предлагаешь следующим. Ничего не меняй.
```

## 2. Новая задача

Навык: `$task-start <что нужно>`. Вручную:

```
Новая задача SNARK: <что нужно и зачем>. Выдай ID через orchestrator_doc/scripts/next-id.sh TASK,
сделай разведку и план. Если задача из списка APPROVE (orchestrator_doc/playbook/PIPELINE.md §3),
заведи карточку и остановись до моего APPROVE. Иначе продолжай.
```

Ответ на план одним словом:

```
APPROVE
```

## 3. Проверка

Навык: `$verify <ID>`. Вручную:

```
Проверь задачу <ID> по orchestrator_doc/playbook/SUPERVISOR.md: diff, проверки из PROJECT.md §5,
API, экраны на 1920×1080 и 375px. Отчёт — с выводом команд и списком непроверенного.
```

## 4. Выпуск на пилот

Навык: `$release <ID> <каталог копии>`. Сообщение с «go»:

```
go на выпуск <ID> на Ubuntu-пилот. Каталог копии: <путь>.
```

## 5. Конец сессии

Навык: `$session-end`. Вручную:

```
Закрой сессию: PROGRESS.md, запись в начале LOG.md, решения в DECISIONS.md, hub-lint.sh.
Покажи git status и предложи коммит только своих файлов. Push не делай.
```
