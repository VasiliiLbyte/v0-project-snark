#!/bin/bash
set -eu

command=${SSH_ORIGINAL_COMMAND:-}
case "$command" in
  status|diagnostics|build)
    ;;
  *)
    [[ "$command" =~ ^(deploy|backup)\ snark-[0-9a-f]{20}$ ]] || {
      printf '%s\n' 'Allowed commands: status, diagnostics, build, deploy <release>, backup <release>' >&2
      exit 64
    }
    ;;
esac

if [[ "$command" == build ]]; then
  { printf 'build\n'; /usr/bin/cat; } | /usr/bin/sudo -n -- /usr/local/sbin/snark-deploy-gateway
else
  printf '%s\n' "$command" | /usr/bin/sudo -n -- /usr/local/sbin/snark-deploy-gateway
fi
