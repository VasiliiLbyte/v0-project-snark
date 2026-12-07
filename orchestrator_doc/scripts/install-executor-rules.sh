#!/usr/bin/env bash
# Install executor rules into a code repository so its agent knows the pipeline and the hub.
# The rules come from roles/EXECUTOR.md and go into the repo's AGENTS.md as a managed block.
# Codex, Antigravity, DeepSeek Harness, Qwen Code and Cursor read AGENTS.md natively;
# the other tools get thin adapters that point to it.
# Usage:
#   bash scripts/install-executor-rules.sh /path/to/repo [--tools agents,claude,cursor,qwen] [--force]
#     --tools  adapters to install (default: agents,claude,cursor); agents is always installed
#              agents  managed block in AGENTS.md
#              claude  CLAUDE.md with @AGENTS.md (Claude Code)
#              cursor  .cursor/rules/55-executor.mdc pointing to AGENTS.md
#              qwen    .qwen/settings.json with context.fileName = AGENTS.md (Qwen Code)
#     --force  update the managed block in AGENTS.md and overwrite adapter files from the kit
#     --check  write nothing; exit 1 if the block is missing or differs from roles/EXECUTOR.md
set -eo pipefail

HUB="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$HUB/roles/EXECUTOR.md"
BEGIN='<!-- BEGIN:control-hub-executor -->'
END='<!-- END:control-hub-executor -->'

usage() {
  sed -n '6,14p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' >&2
  exit 1
}

TARGET=""
TOOLS="agents,claude,cursor"
FORCE=""
CHECK=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tools) [ $# -ge 2 ] || usage; TOOLS="$2"; shift 2 ;;
    --tools=*) TOOLS="${1#--tools=}"; shift ;;
    --force) FORCE=1; shift ;;
    --check) CHECK=1; shift ;;
    -h|--help) usage ;;
    -*) echo "Неизвестный флаг: $1" >&2; usage ;;
    *) [ -z "$TARGET" ] || usage; TARGET="$1"; shift ;;
  esac
done

[ -n "$TARGET" ] || usage
TOOLS="agents,$TOOLS"
for t in $(printf '%s' "$TOOLS" | tr ',' ' '); do
  case "$t" in
    agents|claude|cursor|qwen) ;;
    *) echo "Неизвестная среда в --tools: $t (доступно: agents, claude, cursor, qwen)" >&2; exit 1 ;;
  esac
done
has_tool() { case ",$TOOLS," in *",$1,"*) return 0 ;; *) return 1 ;; esac; }

[ -d "$TARGET" ] || { echo "Нет каталога: $TARGET" >&2; exit 1; }
TARGET="$(cd "$TARGET" && pwd)"
[ "$TARGET" != "$HUB" ] || { echo "Это сам хаб. Правила исполнителя ставятся в кодовые репо." >&2; exit 1; }
[ -f "$SRC" ] || { echo "Нет $SRC" >&2; exit 1; }
if grep -qF '{{HUB_PATH}}' "$SRC"; then
  echo "Сначала запустите: bash scripts/init.sh" >&2
  exit 1
fi
KITV="$(head -n 1 "$HUB/KIT_VERSION" 2>/dev/null | tr -d '[:space:]')"
KITV="${KITV:-unknown}"

TMPB="$(mktemp)"
TMPO="$(mktemp)"
trap 'rm -f "$TMPB" "$TMPO"' EXIT
# SNARK: хаб лежит внутри монорепо — в блоке и подсказках пишем путь от корня репо, а не абсолютный
case "$HUB" in
  "$TARGET"/*) FIX="bash ${HUB#"$TARGET"/}/scripts/install-executor-rules.sh . --force" ;;
  *) FIX="bash \"$HUB/scripts/install-executor-rules.sh\" \"$TARGET\" --force" ;;
esac
{
  echo "$BEGIN"
  echo "<!-- Сгенерировано из хаба (roles/EXECUTOR.md, kit $KITV). Обновить из корня репо: $FIX -->"
  echo
  cat "$SRC"
  echo "$END"
} > "$TMPB"

AGENTS="$TARGET/AGENTS.md"

# --check: compare the managed block with what would be installed now; write nothing
if [ -n "$CHECK" ]; then
  if [ ! -f "$AGENTS" ] || ! grep -qF "$BEGIN" "$AGENTS"; then
    echo "missing $TARGET: нет блока правил исполнителя. Поставить: bash \"$HUB/scripts/install-executor-rules.sh\" \"$TARGET\""
    exit 1
  fi
  awk -v begin="$BEGIN" -v end="$END" '
    $0 == begin { on = 1 }
    on { print }
    on && $0 == end { exit }
  ' "$AGENTS" > "$TMPO"
  if cmp -s "$TMPB" "$TMPO"; then
    echo "ok     $TARGET: правила исполнителя актуальны (kit $KITV)"
    exit 0
  fi
  old="$(grep -oE 'kit [0-9A-Za-z.]+' "$TMPO" | head -n 1 | cut -d' ' -f2 || true)"
  if [ "$old" = "$KITV" ]; then
    ver="kit $KITV, правила в хабе менялись"
  else
    ver="kit ${old:-до 2.1.0} → $KITV"
  fi
  echo "outdated $TARGET: блок правил исполнителя отличается от roles/EXECUTOR.md ($ver). Обновить: $FIX"
  exit 1
fi

[ -d "$TARGET/.git" ] || echo "Внимание: $TARGET не похож на git-репозиторий, продолжаю."

# agents: managed block in AGENTS.md
if [ ! -e "$AGENTS" ]; then
  cp "$TMPB" "$AGENTS"
  echo "write  AGENTS.md"
elif ! grep -qF "$BEGIN" "$AGENTS"; then
  { echo; cat "$TMPB"; } >> "$AGENTS"
  echo "append AGENTS.md"
elif ! grep -qF "$END" "$AGENTS"; then
  echo "ERROR  AGENTS.md: есть $BEGIN, но нет $END. Исправьте блок вручную." >&2
  exit 1
elif [ -n "$FORCE" ]; then
  awk -v begin="$BEGIN" -v end="$END" -v bf="$TMPB" '
    $0 == begin { while ((getline line < bf) > 0) print line; skip = 1; next }
    skip && $0 == end { skip = 0; next }
    !skip { print }
  ' "$AGENTS" > "$AGENTS.tmp"
  mv "$AGENTS.tmp" "$AGENTS"
  echo "update AGENTS.md (блок исполнителя)"
else
  echo "skip   AGENTS.md (блок исполнителя уже есть; --force чтобы обновить)"
fi

# claude: CLAUDE.md imports AGENTS.md
if has_tool claude; then
  CLAUDE="$TARGET/CLAUDE.md"
  if [ ! -e "$CLAUDE" ]; then
    echo "@AGENTS.md" > "$CLAUDE"
    echo "write  CLAUDE.md (@AGENTS.md)"
  elif grep -qF 'AGENTS.md' "$CLAUDE"; then
    echo "skip   CLAUDE.md (уже ссылается на AGENTS.md)"
  else
    echo "note   CLAUDE.md существует и не ссылается на AGENTS.md — добавьте строку @AGENTS.md вручную"
  fi
fi

# cursor: always-on rule pointing to AGENTS.md
if has_tool cursor; then
  RULE="$TARGET/.cursor/rules/55-executor.mdc"
  if [ -e "$RULE" ] && [ -z "$FORCE" ]; then
    echo "skip   .cursor/rules/55-executor.mdc (уже есть; --force чтобы перезаписать)"
  else
    mkdir -p "$TARGET/.cursor/rules"
    cat > "$RULE" <<'MDC'
---
description: SNARK — роль, порядок работы и правила кода в AGENTS.md (блок control-hub-executor)
alwaysApply: true
---

Правила проекта, роль ведущего агента и порядок старта сессии лежат в `AGENTS.md` в корне репо,
правила работы с кодом — в его блоке `control-hub-executor`. Прочитай их в начале сессии и следуй им.
MDC
    echo "write  .cursor/rules/55-executor.mdc"
  fi
  for old in 00-core-operating-model.mdc 20-testing-and-quality.mdc; do
    [ -e "$TARGET/.cursor/rules/$old" ] &&
      echo "note   .cursor/rules/$old остался от прошлой версии кита: правила теперь в AGENTS.md, удалите файл вручную"
  done
fi

# qwen: Qwen Code reads AGENTS.md as its context file
if has_tool qwen; then
  QWEN="$TARGET/.qwen/settings.json"
  if [ ! -e "$QWEN" ]; then
    mkdir -p "$TARGET/.qwen"
    printf '{\n  "context": {\n    "fileName": "AGENTS.md"\n  }\n}\n' > "$QWEN"
    echo "write  .qwen/settings.json"
  elif grep -qF '"AGENTS.md"' "$QWEN"; then
    echo "skip   .qwen/settings.json (уже указывает на AGENTS.md)"
  else
    echo "note   .qwen/settings.json существует: добавьте \"context\": { \"fileName\": \"AGENTS.md\" } вручную"
  fi
fi

echo
echo "Готово. Проверьте и закоммитьте в $TARGET:"
echo "  git -C \"$TARGET\" status --short"
