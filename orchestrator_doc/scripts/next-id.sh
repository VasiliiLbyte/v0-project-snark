#!/usr/bin/env bash
# Print the next free ID. SNARK variant of the kit script.
#   TASK   next task ID for today: YYYY-MM-DD-NN (журнал, PROGRESS, .tasks и сообщения коммитов)
#   SNARK  next decision: SNARK-NNN (DECISIONS.md)
#   DEP    next deploy row: DEP-NNN (рабочий сервер, после SYNC-SERVER)
#   INC    next incident: INC-NNN
# Usage: bash orchestrator_doc/scripts/next-id.sh TASK|SNARK|DEP|INC [YYYY-MM-DD]
set -eo pipefail

HUB="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(cd "$HUB/.." && pwd)"
PREFIX="${1:-}"
cd "$HUB"

case "$PREFIX" in
  TASK)
    DATE="${2:-$(date +%F)}"
    [[ "$DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "Дата в формате YYYY-MM-DD" >&2; exit 1; }
    max=$({
      grep -rhoE "${DATE}-[0-9]{2}(\.\.[0-9]{2})?" LOG.md PROGRESS.md DECISIONS.md .tasks archive 2>/dev/null || true
      ls .tasks 2>/dev/null | grep -oE "${DATE}-[0-9]{2}" || true
      git -C "$ROOT" log --all --since="$DATE 00:00" --format=%s 2>/dev/null |
        grep -oE "${DATE}-[0-9]{2}(\.\.[0-9]{2})?" || true
    } | awk -v d="$DATE" '{
          s = substr($0, length(d) + 2)
          n = split(s, parts, /\.\./)
          for (i = 1; i <= n; i++) { v = parts[i] + 0; if (v > m) m = v }
        } END { print m + 0 }')
    printf '%s-%02d\n' "$DATE" "$((max + 1))"
    ;;
  SNARK|DEP|INC)
    max=$({ grep -rhowE "${PREFIX}-[0-9]{3,}" --exclude-dir=.git \
              PROGRESS.md DECISIONS.md DEPLOY.md LOG.md .tasks archive 2>/dev/null || true; } |
          awk -F- '{ n = $NF + 0; if (n > m) m = n } END { print m + 0 }')
    printf '%s-%03d\n' "$PREFIX" "$((max + 1))"
    ;;
  *)
    echo "Usage: bash orchestrator_doc/scripts/next-id.sh TASK|SNARK|DEP|INC [YYYY-MM-DD]" >&2
    exit 1
    ;;
esac
