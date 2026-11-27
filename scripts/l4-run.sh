#!/bin/sh
# Run sweet L4 batches back to back, each in a fresh headless Claude Code session, until a stop condition.
# Run it yourself from a terminal in the project, not from inside a Claude session.
#   sh <plugin>/scripts/l4-run.sh [max_batches]        default 5
# Stops when: the run calls `plan.js stop <reason>`, nothing is ready, the unmerged PR cap is reached,
# claude exits with an error, or max_batches is reached. Each batch's output goes to .sweet/state/l4-run.log.
# Environment overrides:
#   SWEET_L4_TOOLS      comma-separated allowed tools (default below; never skips permissions)
#   SWEET_L4_MAX_TURNS  turn limit per batch session (default 300)
#   SWEET_L4_MODE       permission mode (default acceptEdits)
set -u
PLUGIN=$(cd "$(dirname "$0")/.." && pwd)
max=${1:-5}
turns=${SWEET_L4_MAX_TURNS:-300}
mode=${SWEET_L4_MODE:-acceptEdits}
tools=${SWEET_L4_TOOLS:-"Read,Edit,Write,Glob,Grep,Agent,Skill,Bash(git *),Bash(gh *),Bash(glab *),Bash(node *),Bash(npm *),Bash(dotnet *)"}

command -v claude >/dev/null 2>&1 || { echo "l4-run: the claude CLI is not on PATH"; exit 1; }
command -v node >/dev/null 2>&1 || { echo "l4-run: Node.js is required (plan.js)"; exit 1; }
root=$(pwd)
while [ ! -d "$root/.sweet" ]; do
  up=$(dirname "$root"); [ "$up" = "$root" ] && { echo "l4-run: no .sweet/ here; run /sweet:setup first"; exit 1; }
  root=$up
done
cd "$root" || exit 1
plan() { node "$PLUGIN/scripts/plan.js" "$@"; }
stop="$root/.sweet/state/l4-stop"
log="$root/.sweet/state/l4-run.log"
mkdir -p "$root/.sweet/state"
rm -f "$stop"

i=0 why="batch limit ($max) reached"
while [ "$i" -lt "$max" ]; do
  plan merged >/dev/null 2>&1
  ready=$(plan next 1 2>&1); rc=$?
  if [ "$rc" -ne 0 ]; then why=$ready; break; fi
  [ -z "$ready" ] && { why="nothing ready"; break; }
  i=$((i + 1))
  echo "l4-run: batch $i starting ($(date -u +%H:%M:%SZ)), next: $(printf '%s' "$ready" | cut -f1)" | tee -a "$log"
  claude -p "/sweet:build batch --unattended" --permission-mode "$mode" --allowedTools "$tools" --max-turns "$turns" >> "$log" 2>&1
  rc=$?
  if [ -f "$stop" ]; then why="the run asked to stop: $(cat "$stop")"; break; fi
  if [ "$rc" -ne 0 ]; then why="claude exited with $rc (see $log)"; break; fi
done

echo "l4-run: stopped after $i batch(es): $why" | tee -a "$log"
plan status
plan audit
