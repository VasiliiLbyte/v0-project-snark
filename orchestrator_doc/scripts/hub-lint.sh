#!/usr/bin/env bash
# Read-only hygiene check of the hub. Run at session start and before the hub commit.
# Reports, never fixes: journal size, stale "Активно" blocks and Pending deploy rows,
# uncommitted files, adapters out of sync, kit version, executor rules in code repos.
# Usage:
#   bash scripts/hub-lint.sh [--days N] [--pending-days N] [--kit /path/to/control-hub-kit]
#     --days          «Активно» older than N days is reported (default 30)
#     --pending-days  Pending deploy rows older than N days are reported (default 14)
#     --kit           compare the hub's KIT_VERSION with this kit checkout
# Optional settings for a hub with its own journal format: scripts/hub-lint.conf
# (see scripts/hub-lint.conf.example). Exit code: 0 — no findings, 1 — findings, 2 — usage.
set -o pipefail

HUB="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Defaults; scripts/hub-lint.conf may override them, command-line flags override both
ACTIVE_DAYS=30
PENDING_DAYS=14
PROGRESS_MAX_LINES=1500
PROGRESS_MAX_KB=150
DONE_REGEX='deployed|rolled back'
# SNARK: other journals checked with the same size thresholds (LOG.md растёт быстрее PROGRESS.md)
EXTRA_JOURNALS=()
REPOS=()
EXCLUDE_PATHS=()
KIT=""
CONF="${HUB_LINT_CONF:-$HUB/scripts/hub-lint.conf}"
# shellcheck source=hub-lint.conf.example
[ -f "$CONF" ] && . "$CONF"

usage() {
  sed -n '5,11p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' >&2
  exit 2
}

while [ $# -gt 0 ]; do
  case "$1" in
    --days) [ $# -ge 2 ] || usage; ACTIVE_DAYS="$2"; shift 2 ;;
    --pending-days) [ $# -ge 2 ] || usage; PENDING_DAYS="$2"; shift 2 ;;
    --kit) [ $# -ge 2 ] || usage; KIT="$2"; shift 2 ;;
    -h|--help) usage ;;
    *) echo "Неизвестный аргумент: $1" >&2; usage ;;
  esac
done
case "$ACTIVE_DAYS$PENDING_DAYS$PROGRESS_MAX_LINES$PROGRESS_MAX_KB" in
  *[!0-9]*) echo "--days, --pending-days, PROGRESS_MAX_LINES и PROGRESS_MAX_KB — целые числа" >&2; exit 2 ;;
esac

cd "$HUB" || exit 2
case "$(basename "$HUB")" in
  *control-hub-kit) echo "Это сам кит: проверка имеет смысл только в хабе проекта." >&2; exit 2 ;;
esac

findings=0
ok()   { echo "ok    $*"; }
note() { echo "note  $*"; }
warn() { echo "WARN  $*"; findings=$((findings + 1)); }

NOW="$(date +%s)"
to_epoch() { date -j -f '%Y-%m-%d' "$1" +%s 2>/dev/null || date -d "$1" +%s 2>/dev/null; }
days_since() {
  local e
  e="$(to_epoch "$1")" || return 1
  [ -n "$e" ] || return 1
  echo $(( (NOW - e) / 86400 ))
}
# Lines of a section of file $2 (default PROGRESS.md): from the heading that starts with $1 to the next "## "
section() { awk -v h="$1" 'index($0, h) == 1 { on = 1; next } on && /^## / { exit } on { print }' "${2:-PROGRESS.md}"; }

IN_GIT=0
git rev-parse --git-dir >/dev/null 2>&1 && IN_GIT=1
PATHSPEC=(.)
for p in "${EXCLUDE_PATHS[@]}"; do
  [ -n "$p" ] && PATHSPEC+=(":(exclude)$p")
done

echo "# Проверка хаба $(basename "$HUB") — $(date +%F)"
[ -f "$CONF" ] && echo "(настройки: ${CONF#"$HUB"/})"
echo

# 1. Initialisation and frame
if grep -rqF '{{PROJECT}}' --include='*.md' --exclude-dir=.tasks . 2>/dev/null; then
  warn "хаб не инициализирован: bash scripts/init.sh"
fi
if [ -f PROJECT.md ] && grep -qE '`<абс\. путь>`|`<remote>`' PROJECT.md; then
  warn "PROJECT.md §2: не заполнены пути или remote репозиториев"
fi

# 2. Kit version
HUB_V=""
if [ -f KIT_VERSION ]; then
  HUB_V="$(head -n 1 KIT_VERSION | tr -d '[:space:]')"
  ok "версия кита в хабе: $HUB_V"
else
  warn "нет KIT_VERSION: хаб создан из кита до 2.1.0, порядок обновления — в CHANGELOG.md кита"
fi
if [ -n "$KIT" ]; then
  KIT_V="$(head -n 1 "$KIT/KIT_VERSION" 2>/dev/null | tr -d '[:space:]')"
  if [ -z "$KIT_V" ]; then
    warn "в $KIT нет KIT_VERSION"
  elif [ "$KIT_V" != "$HUB_V" ]; then
    warn "в ките версия $KIT_V, в хабе ${HUB_V:-неизвестна}: что изменилось и как обновить — $KIT/CHANGELOG.md"
  else
    ok "версия хаба совпадает с китом"
  fi
fi

# 3. Journal size
if [ ! -f PROGRESS.md ]; then
  warn "нет PROGRESS.md"
else
  lines="$(wc -l < PROGRESS.md | tr -d ' ')"
  kb=$(( $(wc -c < PROGRESS.md | tr -d ' ') / 1024 ))
  if [ "$lines" -gt "$PROGRESS_MAX_LINES" ] || [ "$kb" -gt "$PROGRESS_MAX_KB" ]; then
    warn "PROGRESS.md: $lines строк, $kb КБ (порог $PROGRESS_MAX_LINES строк или $PROGRESS_MAX_KB КБ) — пора ротация в archive/, агенты перестают читать журнал целиком"
  else
    ok "PROGRESS.md: $lines строк, $kb КБ"
  fi
  for j in "${EXTRA_JOURNALS[@]}"; do
    [ -f "$j" ] || { warn "нет $j (EXTRA_JOURNALS)"; continue; }
    jl="$(wc -l < "$j" | tr -d ' ')"
    jk=$(( $(wc -c < "$j" | tr -d ' ') / 1024 ))
    if [ "$jl" -gt "$PROGRESS_MAX_LINES" ] || [ "$jk" -gt "$PROGRESS_MAX_KB" ]; then
      warn "$j: $jl строк, $jk КБ (порог $PROGRESS_MAX_LINES строк или $PROGRESS_MAX_KB КБ) — сжать закрытые фазы и перенести старые записи в archive/"
    else
      ok "$j: $jl строк, $jk КБ"
    fi
  done

  # 4. Stale "Активно": headings inside "## Активно" and any "### Активно…" heading
  stale=0
  while IFS= read -r line; do
    d="$(printf '%s' "$line" | grep -oE '[0-9]{4}-[0-9]{2}-[0-9]{2}' | tail -n 1)"
    [ -n "$d" ] || continue
    age="$(days_since "$d")" || continue
    if [ "$age" -gt "$ACTIVE_DAYS" ]; then
      warn "«Активно» $age дн.: ${line#\#\#\# } — закрыть, перенести в HOLD или обновить дату"
      stale=1
    fi
  done < <({ section "## Активно" | grep '^### '; grep -E '^### Активно' PROGRESS.md; } | sort -u)
  [ "$stale" -eq 0 ] && ok "в «Активно» нет блоков старше $ACTIVE_DAYS дн."

  # 5. Pending deploy rows: table rows after the separator; ID is the first cell
  pending=0
  while IFS= read -r row; do
    id="$(printf '%s' "$row" | awk -F'|' '{ c = $2; gsub(/[*`]/, "", c); gsub(/^[[:space:]]+|[[:space:]]+$/, "", c); print c }')"
    case "$id" in ''|*'<'*|*NNN*) continue ;; esac
    printf '%s' "$row" | grep -qiE "$DONE_REGEX" && continue
    pending=$((pending + 1))
    first=""
    [ "$IN_GIT" -eq 1 ] && first="$(git log --reverse -S"$id" --format=%cs -- PROGRESS.md 2>/dev/null | head -n 1)"
    if [ -n "$first" ] && age="$(days_since "$first")" && [ "$age" -gt "$PENDING_DAYS" ]; then
      warn "$id ждёт деплоя $age дн. (в журнале с $first): выкатить, снять или перевести в HOLD"
    fi
  done < <(section "## Ожидает деплоя" | awk '/^\|/ { if (sep) print; if ($0 ~ /^\|[-:| ]+\|[[:space:]]*$/) sep = 1 } !/^\|/ { sep = 0 }')
  note "ждут деплоя: $pending"
fi

# 6. Git hygiene
if [ "$IN_GIT" -eq 0 ]; then
  warn "хаб не под git: журнал и решения не версионируются"
else
  status_all="$(git status --porcelain --untracked-files=all -- "${PATHSPEC[@]}")"
  changed="$(printf '%s\n' "$status_all" | grep -v '^??' | grep -c . || true)"
  untracked="$(printf '%s\n' "$status_all" | grep -c '^??' || true)"
  untracked_tasks="$(printf '%s\n' "$status_all" | grep -c '^?? \.tasks/' || true)"
  if [ "$changed" -gt 0 ]; then
    warn "незакоммиченные правки: $changed файл(ов)"
    printf '%s\n' "$status_all" | grep -v '^??' | grep . | head -n 5 | sed 's/^/        /'
  fi
  if [ "$untracked_tasks" -gt 0 ]; then
    warn "файлы задач вне git: $untracked_tasks в .tasks/ — задачи коммитятся в конце сессии"
  fi
  other=$((untracked - untracked_tasks))
  if [ "$other" -gt 0 ]; then
    warn "прочие файлы вне git: $other — закоммитить, добавить в .gitignore или в EXCLUDE_PATHS"
    printf '%s\n' "$status_all" | grep '^??' | grep -v '^?? \.tasks/' | head -n 5 | sed 's/^/        /'
  fi
  [ "$changed" -eq 0 ] && [ "$untracked" -eq 0 ] && ok "рабочая копия хаба чистая"
  [ "${#EXCLUDE_PATHS[@]}" -gt 0 ] && note "не проверяются по настройке: ${EXCLUDE_PATHS[*]}"
  ahead="$(git rev-list --count '@{u}..HEAD' 2>/dev/null || true)"
  [ -n "$ahead" ] && [ "$ahead" -gt 0 ] && note "не запушено коммитов: $ahead (push — после «go» оператора)"
fi

# 7. Adapters
if [ -f scripts/sync-adapters.sh ]; then
  if out="$(bash scripts/sync-adapters.sh --check 2>&1)"; then
    ok "адаптеры совпадают с источниками"
  else
    warn "адаптеры разошлись с источниками: bash scripts/sync-adapters.sh"
    printf '%s\n' "$out" | grep -v '^Запустите' | sed 's/^/        /'
  fi
fi

# 8. Executor rules in the code repos (REPOS from the settings, else PROJECT.md §2)
repo_list() {
  if [ "${#REPOS[@]}" -gt 0 ]; then
    printf '%s\n' "${REPOS[@]}"
  elif [ -f PROJECT.md ]; then
    section "## 2. Репозитории" PROJECT.md |
      awk -F'|' '/^\|[[:space:]]*`/ { p = $3; gsub(/^[[:space:]]*`|`[[:space:]]*$/, "", p); print p }'
  fi
}
if [ ! -f scripts/install-executor-rules.sh ] || [ ! -f roles/EXECUTOR.md ]; then
  note "нет scripts/install-executor-rules.sh или roles/EXECUTOR.md: правила исполнителя не проверены"
else
  checked=0
  while IFS= read -r path; do
    case "$path" in ''|*'<'*|*'{{'*) continue ;; esac
    [ "$path" = "$HUB" ] && continue
    checked=$((checked + 1))
    if [ ! -d "$path" ]; then
      warn "кодовый репо не найден: $path"
      continue
    fi
    if out="$(bash scripts/install-executor-rules.sh "$path" --check 2>&1)"; then
      ok "${out#ok     }"
    else
      warn "${out#* }"
    fi
  done < <(repo_list)
  [ "$checked" -eq 0 ] && note "пути кодовых репо не заданы (PROJECT.md §2 или REPOS): правила исполнителя не проверены"
fi

echo
if [ "$findings" -eq 0 ]; then
  echo "Итог: замечаний нет."
  exit 0
fi
echo "Итог: замечаний — $findings. Скрипт ничего не исправляет: разберите их или перенесите в «Следующее»."
exit 1
