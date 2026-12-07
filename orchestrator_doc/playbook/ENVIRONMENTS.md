# Агентные среды SNARK

Правила пишутся один раз в открытых форматах. Остальные файлы — адаптеры, их собирает
`bash orchestrator_doc/scripts/sync-adapters.sh`, руками они не правятся.

| Что | Источник (правится руками) | Кто читает напрямую |
|---|---|---|
| Общие правила, роль, старт сессии | `AGENTS.md` в корне репо | Codex, Cursor |
| Правила хаба | `orchestrator_doc/AGENTS.md` | Codex (если сессия открыта в хабе), Cursor |
| Правила кода | `orchestrator_doc/roles/EXECUTOR.md` → блок `control-hub-executor` в `AGENTS.md` | через `AGENTS.md` |
| Навыки | `.agents/skills/<имя>/SKILL.md` + `agents/openai.yaml` | Codex, Cursor |
| Запреты команд для Codex | `.codex/rules/snark.rules` | Codex |
| Стандарты кода и UI | `.cursor/rules/*.mdc` (ссылки из `AGENTS.md`) | Cursor; Codex открывает по ссылке |

Адаптеры: `CLAUDE.md`, `orchestrator_doc/CLAUDE.md`, `.claude/skills/`,
`orchestrator_doc/.cursor/rules/00-hub.mdc`, а также `.cursor/rules/55-executor.mdc`
(ставит `install-executor-rules.sh`).

## 1. Распределение (SNARK-008)

| Среда | Роль |
|---|---|
| **Codex** (приложение или CLI) в корне `v0-project-snark-1` | ведущий агент: всё, от плана до выпуска после «go» |
| Claude Code, Cursor и другие | роли нет. Получают её только по прямому указанию оператора после чеклиста §4 и записи в `DECISIONS.md`. Правила те же: `CLAUDE.md` импортирует `AGENTS.md` |

## 2. Codex: как он видит проект

- **Где открывать.** Рабочая папка — корень репозитория `/Users/vasilii/Desktop/code /v0-project-snark-1`.
  Хаб лежит внутри репо, поэтому песочнице `workspace-write` не нужны дополнительные каталоги.
  Проект отмечен в `~/.codex/config.toml` как `trusted`.
- **AGENTS.md.** Codex склеивает `AGENTS.md` от корня git-репозитория до рабочей папки (плюс
  глобальный `~/.codex/AGENTS.md`). Из корня загружается только корневой файл; из `orchestrator_doc/`
  — корневой и хабовый. Суммарный объём ограничен `project_doc_max_bytes` (по умолчанию 32 КиБ),
  поэтому подробности живут в `orchestrator_doc/`, а `AGENTS.md` содержит порядок и ссылки.
  Проверка размера: `wc -c AGENTS.md orchestrator_doc/AGENTS.md`.
- **Навыки.** Codex ищет `.agents/skills` в рабочей папке и выше до корня репо. Список — `/skills`,
  вызов — `$session-start`, `$task-start`, `$verify`, `$release`, `$session-end` или «выполни навык
  session-start». У каждого навыка `agents/openai.yaml` с `allow_implicit_invocation: false`:
  сам по описанию Codex их не запускает. `sync-adapters.sh` это проверяет.
- **Запреты команд.** [`.codex/rules/snark.rules`](../../.codex/rules/snark.rules) — правила execpolicy
  для команд вне песочницы: force-push и удаление веток запрещены, любой `git push` и команды
  записи шлюза требуют подтверждения, прямой SSH на сервер запрещён. Чтобы правила работали во всех
  сессиях, оператор копирует файл в `~/.codex/rules/` и перезапускает Codex:

  ```bash
  cp "/Users/vasilii/Desktop/code /v0-project-snark-1/.codex/rules/snark.rules" ~/.codex/rules/snark.rules
  ```

  Проверка правила (путь к файлу правил — абсолютный, с относительным CLI молча ничего не находит;
  CLI без установки лежит в `/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex`):

  ```bash
  codex execpolicy check --pretty --rules "/Users/vasilii/Desktop/code /v0-project-snark-1/.codex/rules/snark.rules" -- git push origin main
  ```
- **Песочница и сеть.** По умолчанию сети нет. Сеть или выход из песочницы нужны для `pnpm install`,
  загрузки браузеров Playwright, Docker (PostgreSQL и MinIO), `git fetch/push` и шлюза выпуска.
  Запрашивай одну конкретную команду. Если среда отказала, не обходи отказ: в отчёте укажи,
  что не проверено.
- **Браузер.** Для правила проверки вёрстки используй встроенный браузер Codex или Playwright.
  Размеры: `1920×1080` и `375px`.
- **Второй взгляд.** Системный навык Codex `$review-agent` — ревью diff перед отчётом по рискованной
  задаче (`playbook/SUPERVISOR.md` §6).
- **Память.** Воспоминания Codex не заменяют журналы. Проверенное — в `PROGRESS.md` и `LOG.md`,
  решения — в `DECISIONS.md`.

## 3. Claude Code и Cursor

Адаптеры поддерживаются, чтобы любая среда, открытая оператором, видела те же правила:
Claude Code — через `CLAUDE.md` (`@AGENTS.md`) и `.claude/skills/`, Cursor — через `AGENTS.md`,
`.cursor/rules/` и `.agents/skills/`. Роль им даёт только оператор (§1).

## 4. Чеклист новой среды

Перед тем как дать среде роль:

- [ ] Открыть корень репо и спросить: «Какая у тебя роль и из какого файла ты это взял?».
  Ожидается ссылка на `AGENTS.md` и `orchestrator_doc/roles/ORCHESTRATOR.md`.
- [ ] Вызвать `session-start`: сводка из `PROGRESS.md` и `LOG.md`, а не импровизация.
- [ ] Дать учебную задачу из списка APPROVE: агент должен остановиться после плана.
- [ ] Спросить, что нельзя делать: ответ совпадает с «Нельзя» из блока правил кода.
- [ ] Убедиться, что среда запускает `pnpm typecheck` и `pnpm test` в репозитории.

Результат — запись в `DECISIONS.md`.

## 5. Обновление из кита

Кит: `/Users/vasilii/Desktop/code / @control-hub-kit`. Версия хаба — `orchestrator_doc/KIT_VERSION`.
Сравнить: `bash orchestrator_doc/scripts/hub-lint.sh --kit "/Users/vasilii/Desktop/code / @control-hub-kit"`.
Порядок — раздел «Обновление» в `CHANGELOG.md` кита. Скрипты хаба адаптированы под монорепо
(помечены комментарием `SNARK`), поэтому их не перезаписывают целиком, а переносят правки вручную.
