#!/usr/bin/env bash
# Generate per-tool adapters from the sources. SNARK variant of the kit script (kit 2.2.0):
# the hub (orchestrator_doc/) lives inside the monorepo, so the skills and the main AGENTS.md
# sit in the repository root, where Codex looks for them.
#   Sources (edited by hand):  AGENTS.md, orchestrator_doc/AGENTS.md, orchestrator_doc/roles/,
#                              .agents/skills/<name>/SKILL.md (+ agents/openai.yaml)
#   Adapters (generated):      CLAUDE.md, orchestrator_doc/CLAUDE.md, .claude/skills/,
#                              orchestrator_doc/.cursor/rules/00-hub.mdc
# Codex and Cursor read AGENTS.md and .agents/skills natively; this script builds the rest.
# Usage:
#   bash orchestrator_doc/scripts/sync-adapters.sh           regenerate adapters
#   bash orchestrator_doc/scripts/sync-adapters.sh --check   compare only; exit 1 if anything is out of date
# Generated files carry the marker "generated-by: sync-adapters". Do not edit them by hand.
set -eo pipefail

HUB="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(cd "$HUB/.." && pwd)"
HUB_REL="${HUB#"$ROOT"/}"
MODE="${1:-write}"
case "$MODE" in
  write|--check) ;;
  *) echo "Usage: bash $HUB_REL/scripts/sync-adapters.sh [--check]" >&2; exit 1 ;;
esac

MARK="generated-by: sync-adapters"
SRC_SKILLS="$ROOT/.agents/skills"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
status=0
changed=0

note() {
  printf '<!-- %s · источник: %s · не править руками, после правки источника: bash %s/scripts/sync-adapters.sh -->\n' "$MARK" "$1" "$HUB_REL"
}

fail() { echo "ERROR  $*" >&2; status=1; }

# --- 0. Validate sources --------------------------------------------------------------
[ -f "$ROOT/AGENTS.md" ] || fail "нет AGENTS.md в корне репозитория"
[ -f "$HUB/AGENTS.md" ] || fail "нет $HUB_REL/AGENTS.md"
[ -d "$SRC_SKILLS" ] || fail "нет каталога .agents/skills в корне репозитория"

if git -C "$ROOT" rev-parse --git-dir >/dev/null 2>&1 &&
   git -C "$ROOT" check-ignore -q .agents/skills 2>/dev/null; then
  fail ".agents/ попадает под .gitignore: Codex и другие среды не увидят навыки"
fi

skill_names=""
for dir in "$SRC_SKILLS"/*/; do
  [ -f "$dir/SKILL.md" ] || continue
  name="$(basename "$dir")"
  file=".agents/skills/$name/SKILL.md"
  [[ "$name" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || fail "$file: имя папки — строчные латинские буквы, цифры и дефисы"
  [ "$(head -n 1 "$dir/SKILL.md")" = "---" ] || fail "$file: файл должен начинаться с frontmatter (---)"
  fm="$(awk '/^---[[:space:]]*$/ { c++; next } c == 1 { print } c >= 2 { exit }' "$dir/SKILL.md")"
  fm_name="$(printf '%s\n' "$fm" | sed -n 's/^name:[[:space:]]*//p' | head -n 1)"
  fm_desc="$(printf '%s\n' "$fm" | sed -n 's/^description:[[:space:]]*//p' | head -n 1)"
  [ "$fm_name" = "$name" ] || fail "$file: name «$fm_name» не совпадает с именем папки «$name»"
  [ -n "$fm_desc" ] || fail "$file: нет description"
  case "$fm_desc" in
    \"*|\'*) ;;
    *": "*|*" #"*) fail "$file: в description есть «: » или « #» — возьмите значение в кавычки или замените на тире" ;;
  esac
  # SNARK: навыки запускаются только по прямой команде оператора — в Codex это
  # agents/openai.yaml с policy.allow_implicit_invocation: false
  yaml="$dir/agents/openai.yaml"
  if [ ! -f "$yaml" ]; then
    fail ".agents/skills/$name/agents/openai.yaml: нет файла (нужно policy.allow_implicit_invocation: false)"
  elif ! grep -qE '^[[:space:]]+allow_implicit_invocation:[[:space:]]*false' "$yaml"; then
    fail ".agents/skills/$name/agents/openai.yaml: нет allow_implicit_invocation: false"
  fi
  skill_names="$skill_names $name"
done

if [ "$status" -ne 0 ]; then
  echo "Исправьте источники и запустите снова." >&2
  exit 1
fi

# --- 1. Render adapters into $TMP (paths relative to the repository root) -------------

# Claude Code: CLAUDE.md imports AGENTS.md, in the root and in the hub
for rel in "CLAUDE.md" "$HUB_REL/CLAUDE.md"; do
  src="AGENTS.md"
  [ "$rel" = "CLAUDE.md" ] || src="$HUB_REL/AGENTS.md"
  mkdir -p "$(dirname "$TMP/$rel")"
  {
    echo "@AGENTS.md"
    echo
    note "$src"
  } > "$TMP/$rel"
done

# Claude Code (and Cursor, which also reads .claude/skills): copies of the skills
for name in $skill_names; do
  src="$SRC_SKILLS/$name"
  dst="$TMP/.claude/skills/$name"
  mkdir -p "$dst"
  awk -v n="$(note ".agents/skills/$name/SKILL.md")" '
    { print }
    /^---[[:space:]]*$/ { c++; if (c == 2) print n }
  ' "$src/SKILL.md" > "$dst/SKILL.md"
  (cd "$src" && find . -type f ! -name SKILL.md ! -name .DS_Store) | while IFS= read -r f; do
    mkdir -p "$dst/$(dirname "$f")"
    cp "$src/$f" "$dst/$f"
  done
done

# Cursor opened in the hub folder: one always-on rule pointing to AGENTS.md
mkdir -p "$TMP/$HUB_REL/.cursor/rules"
{
  echo "---"
  echo "description: Хаб SNARK — правила, роль и порядок чтения в AGENTS.md"
  echo "alwaysApply: true"
  echo "---"
  echo
  note "$HUB_REL/AGENTS.md"
  echo
  echo "Эта папка — хаб проекта SNARK внутри монорепозитория. В начале сессии прочитай \`../AGENTS.md\`"
  echo "(общие правила и роль) и \`AGENTS.md\` этой папки (правила хаба) и следуй им."
  echo "Навыки (команды) лежат в \`../.agents/skills/\`."
} > "$TMP/$HUB_REL/.cursor/rules/00-hub.mdc"

# --- 2. Compare or write --------------------------------------------------------------

has_mark() { [ -f "$1" ] && grep -qF "$MARK" "$1"; }

# $1: path relative to ROOT of a generated file or directory; $2: file inside it that carries the marker
sync_one() {
  local rel="$1" markfile="$2"
  if diff -r "$TMP/$rel" "$ROOT/$rel" >/dev/null 2>&1; then
    return 0
  fi
  if [ -e "$ROOT/$rel" ] && ! has_mark "$ROOT/$markfile"; then
    echo "skip   $rel: файл без пометки «$MARK», он не сгенерирован этим скриптом." >&2
    echo "       Перенесите его правила в AGENTS.md или $HUB_REL/roles/ и удалите файл, затем запустите снова." >&2
    status=1
    return 0
  fi
  if [ "$MODE" = "--check" ]; then
    echo "stale  $rel"
    status=1
  else
    rm -rf "${ROOT:?}/$rel"
    mkdir -p "$(dirname "$ROOT/$rel")"
    cp -R "$TMP/$rel" "$ROOT/$rel"
    echo "write  $rel"
    changed=1
  fi
}

sync_one "CLAUDE.md" "CLAUDE.md"
sync_one "$HUB_REL/CLAUDE.md" "$HUB_REL/CLAUDE.md"
sync_one "$HUB_REL/.cursor/rules/00-hub.mdc" "$HUB_REL/.cursor/rules/00-hub.mdc"
for name in $skill_names; do
  sync_one ".claude/skills/$name" ".claude/skills/$name/SKILL.md"
done

# Generated skill copies whose source is gone
for dir in "$ROOT/.claude/skills"/*/; do
  [ -f "$dir/SKILL.md" ] || continue
  has_mark "$dir/SKILL.md" || continue
  name="$(basename "$dir")"
  [ -f "$SRC_SKILLS/$name/SKILL.md" ] && continue
  if [ "$MODE" = "--check" ]; then
    echo "stale  .claude/skills/$name (источника в .agents/skills больше нет)"
    status=1
  else
    rm -rf "$dir"
    echo "remove .claude/skills/$name"
    changed=1
  fi
done

if [ "$MODE" = "--check" ]; then
  [ "$status" -eq 0 ] && echo "ok     адаптеры совпадают с источниками"
  [ "$status" -eq 0 ] || echo "Запустите: bash $HUB_REL/scripts/sync-adapters.sh" >&2
else
  [ "$changed" -eq 1 ] || [ "$status" -ne 0 ] || echo "ok     адаптеры уже актуальны"
fi
exit "$status"
