#!/usr/bin/env bash
# Create a task card in orchestrator_doc/.tasks/ from a template. SNARK variant of the kit script.
# Usage:
#   bash orchestrator_doc/scripts/new-task.sh task     2026-12-07-01 branch-merge
#   bash orchestrator_doc/scripts/new-task.sh incident INC-PILOT-HTTPS
# Карточка задачи нужна для задач с APPROVE (playbook/PIPELINE.md §3) и для работы на несколько сессий.
# Мелкие задачи живут только в журнале LOG.md.
set -eo pipefail

HUB="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KIND="${1:-}"
ID="${2:-}"
SLUG="${3:-}"
DATE="$(date +%F)"

usage() {
  sed -n '3,6p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit 1
}

[ -n "$KIND" ] && [ -n "$ID" ] || usage

case "$KIND" in
  task)
    [[ "$ID" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{2}$ ]] ||
      { echo "ID задачи — YYYY-MM-DD-NN, следующий свободный: bash orchestrator_doc/scripts/next-id.sh TASK" >&2; exit 1; }
    [ -n "$SLUG" ] || { echo "Для task нужен третий аргумент — короткое имя латиницей: branch-merge" >&2; exit 1; }
    [[ "$SLUG" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || { echo "Имя — строчные латинские буквы, цифры и дефисы" >&2; exit 1; }
    TPL=TASK.md; OUT="$ID-$SLUG.task.md" ;;
  incident)
    [[ "$ID" =~ ^INC-[A-Z0-9][A-Z0-9-]*$ ]] || { echo "ID инцидента — INC-<СУТЬ> заглавными: INC-PILOT-HTTPS" >&2; exit 1; }
    TPL=INCIDENT.md; OUT="$DATE-$ID.incident.md" ;;
  *) usage ;;
esac

DEST="$HUB/.tasks/$OUT"
[ -e "$DEST" ] && { echo "Уже существует: orchestrator_doc/.tasks/$OUT" >&2; exit 1; }
mkdir -p "$HUB/.tasks"

ID="$ID" DATE="$DATE" perl -pe \
  's/\{\{ID\}\}/$ENV{ID}/g; s/\{\{DATE\}\}/$ENV{DATE}/g' \
  "$HUB/templates/$TPL" > "$DEST"

echo "orchestrator_doc/.tasks/$OUT"
