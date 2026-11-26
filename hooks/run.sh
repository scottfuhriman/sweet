#!/bin/sh
# sweet hook dispatcher. Usage: run.sh brief|post|stop  (hook JSON on stdin)
#   Linux, macOS : POSIX sh + awk  (scripts/hook.sh)
#   Windows      : Node if installed (scripts/*.js), else PowerShell (scripts/hook.ps1)
# When no runtime is found, the session brief says what to install and every other hook is a no-op.
ROOT=$(cd "$(dirname "$0")/.." && pwd)

# Fast exit for projects that do not use sweet: no runtime start, no output, no tokens.
# Shell built-ins only. SWEET_HOOK_ALWAYS=1 skips this check (tests use it).
if [ -z "$SWEET_HOOK_ALWAYS" ]; then
  d=$PWD
  while [ -n "$d" ] && [ ! -d "$d/.sweet" ]; do
    case "$d" in */*) d=${d%/*} ;; *) d= ;; esac
  done
  [ -n "$d" ] || [ -d /.sweet ] || { cat >/dev/null 2>&1; exit 0; }
fi
case "$(uname -s 2>/dev/null)" in
  MINGW*|MSYS*|CYGWIN*|Windows*) win=1 ;;
  *) win=0 ;;
esac

if [ "$win" = 1 ]; then
  if command -v node >/dev/null 2>&1; then
    case "$1" in
      brief) exec node "$ROOT/scripts/session-brief.js" ;;
      *) exec node "$ROOT/scripts/context-guard.js" "$1" ;;
    esac
  fi
  ps1="$ROOT/scripts/hook.ps1"
  command -v cygpath >/dev/null 2>&1 && ps1=$(cygpath -w "$ps1")
  for ps in pwsh powershell.exe powershell; do
    if command -v "$ps" >/dev/null 2>&1; then
      exec "$ps" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$ps1" "$1"
    fi
  done
  need='Node.js LTS (winget install OpenJS.NodeJS.LTS) or PowerShell 7 (winget install Microsoft.PowerShell)'
else
  if command -v awk >/dev/null 2>&1; then exec sh "$ROOT/scripts/hook.sh" "$1"; fi
  need='awk (macOS: xcode-select --install; Linux: install gawk or mawk with your package manager)'
fi

cat >/dev/null
if [ "$1" = brief ]; then
  printf '{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"sweet plugin root: %s\\nsweet: hooks are off because %s was not found. Install it to get session briefs and token budget notices. Tell the user once. All /sweet commands still work."}}' "$ROOT" "$need"
fi
exit 0
