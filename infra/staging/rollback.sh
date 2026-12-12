#!/usr/bin/env bash
# One-step rollback of portable staging to the previous release (T-11-07). The previous release's
# artifacts are verified again before they are loaded; smoke tests run as for any deployment.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
STATE="${MAKANNA_STAGING_HOME:-$HOME/.makanna-staging}"
PREV="$(cat "$STATE/previous" 2>/dev/null || true)"
[[ -n "$PREV" && -d "$STATE/releases/$PREV" ]] || { echo "no previous release to roll back to" >&2; exit 1; }
printf '%s ROLLBACK requested: %s -> %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(cat "$STATE/current")" "$PREV" | tee -a "$STATE/deploy.log"
MAKANNA_NO_AUTO_ROLLBACK=1 exec "$HERE/deploy.sh" "$PREV" "$STATE/releases/$PREV"
