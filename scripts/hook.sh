#!/bin/sh
# sweet hooks in POSIX sh + awk (Linux and macOS). Same behavior as session-brief.js and
# context-guard.js; tests/parity.test.js checks that the two agree.
#   brief : SessionStart, inject the plugin root and a one-line project brief
#   post  : PostToolUse, one advisory budget notice per threshold per session (never blocks)
#   stop  : Stop, write session token totals to .sweet/metrics/sessions/<session>.json
# Tokens counted: input + output, excluding cached tokens, main session only (no sidechains).
mode=${1:-post}
PLUGIN=$(cd "$(dirname "$0")/.." && pwd)
input=$(cat)

jget() { # jget key : first string value for "key" in the hook JSON
  printf '%s' "$input" | awk -v k="$1" 'BEGIN { RS = "\001" } {
    if (match($0, "\"" k "\"[ \t]*:[ \t]*\"([^\"\\\\]|\\\\.)*\"")) {
      s = substr($0, RSTART, RLENGTH); sub("^\"" k "\"[ \t]*:[ \t]*\"", "", s); sub(/"$/, "", s)
      gsub(/\\\\/, "\\", s); print s
    } }'
}

out() { printf '{"hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}' "$1" "$2"; exit 0; }

cwd=$(jget cwd); [ -n "$cwd" ] || cwd=$(pwd)
root=$cwd
while [ ! -d "$root/.sweet" ]; do
  up=$(dirname "$root")
  if [ "$up" = "$root" ]; then root=; break; fi
  root=$up
done

if [ -z "$root" ]; then
  [ "$mode" = brief ] && out SessionStart "sweet plugin root: $PLUGIN\\nsweet: not set up in this project. /sweet:guide explains the workflow, /sweet:setup starts it."
  exit 0
fi
D="$root/.sweet"
CFG="$D/config.yaml"

cfg() { # cfg section key default : value of section.key (or top-level key when section is "")
  v=$( [ -f "$CFG" ] && awk -v sec="$1" -v key="$2" '
    function val(l) { sub(/^[^:]*:[ \t]*/, "", l); sub(/[ \t]+#.*$/, "", l); gsub(/"/, "", l); return l }
    /^[A-Za-z_][^:]*:/ { s = $0; sub(/:.*/, "", s); cur = s; if (sec == "" && cur == key) { print val($0); exit } next }
    sec != "" && cur == sec && $0 ~ ("^[ \t]+" key ":") { print val($0); exit }' "$CFG")
  printf '%s' "${v:-$3}"
}

active=$( [ -f "$D/state/active-task.json" ] && sed -n 's/.*"id"[ ]*:[ ]*"\([^"]*\)".*/\1/p' "$D/state/active-task.json" | head -n 1)

if [ "$mode" = brief ]; then
  files=$(ls "$D/plan.yaml" "$D"/plan/*.yaml 2>/dev/null)
  work='no plan yet'
  if [ -n "$files" ]; then
    # shellcheck disable=SC2086
    work=$(awk '
      function v(l) { sub(/^[^:]*:[ \t]*/, "", l); sub(/[ \t]+#.*$/, "", l); gsub(/["\047 ]/, "", l); return l }
      /^[ \t]*- id:/ { id = $0; sub(/.*- id:[ \t]*/, "", id); sub(/[ \t]+#.*$/, "", id); gsub(/["\047 ]/, "", id)
        n++; ord[n] = id; ty[id] = "task"; st[id] = "todo"; pr[id] = "should"; dp[id] = ""; next }
      id != "" && /^[ \t]+type:/ { ty[id] = v($0) }
      id != "" && /^[ \t]+status:/ { st[id] = v($0) }
      id != "" && /^[ \t]+priority:/ { pr[id] = v($0) }
      id != "" && /^[ \t]+deps:/ { d = v($0); gsub(/\[/, "", d); gsub(/\]/, "", d); dp[id] = d }
      END {
        split("must should could wont", P, " ")
        for (i = 1; i <= n; i++) { x = ord[i]; if (ty[x] ~ /^(epic|feature|milestone)$/) continue; t++; if (st[x] == "done") dn++ }
        r = ""; c = 0
        for (p = 1; p <= 4; p++) for (i = 1; i <= n && c < 3; i++) {
          x = ord[i]; if (ty[x] ~ /^(epic|feature|milestone)$/ || st[x] != "todo" || pr[x] != P[p]) continue
          ok = 1; k = split(dp[x], a, ","); for (j = 1; j <= k; j++) if (a[j] != "" && st[a[j]] != "done" && st[a[j]] != "dropped") ok = 0
          if (ok) { r = r (c ? ", " : "") x; c++ }
        }
        printf "%d/%d tasks done, ready: %s", dn, t, (r == "" ? "none" : r)
      }' $files)
  fi
  act=''
  [ -n "$active" ] && act=" active: $active (handoff: .sweet/state/handoff/$active.md)"
  out SessionStart "sweet plugin root: $PLUGIN\\nsweet: phase=$(cfg '' phase setup) automation=$(cfg automation level L1) $work.$act /sweet:guide for next steps."
fi

# Commit or PR for the active task with no gate verdict recorded: remind at the moment of the slip.
nudge=
if [ "$mode" = post ] && [ -n "$active" ]; then
  case "$(jget command)" in
    *"git commit"*|*"gh pr create"*|*"glab mr create"*)
      grep -q "\"id\":\"$active\"" "$D/state/gates.jsonl" 2>/dev/null ||
        nudge="sweet: $active was committed with no review gate recorded. Run plan.js finish $active to see which reviews it needs, record each with plan.js gate, and do not mark it done until finish passes. " ;;
  esac
fi
quiet() { [ -n "$nudge" ] && out PostToolUse "$nudge"; exit 0; }

[ "$(cfg budget enforce true)" = false ] && quiet
tp=$(jget transcript_path)
sid=$(jget session_id); [ -n "$sid" ] || sid=default
SF="$D/state/guard/$sid.env"
mkdir -p "$D/state/guard"
off=0 total=0 lastid=- lastval=0 window=0 level=0
[ -f "$SF" ] && read -r off total lastid lastval window level < "$SF"

if [ -n "$tp" ] && [ -f "$tp" ]; then
  size=$(wc -c < "$tp" | tr -d ' ')
  [ "$size" -lt "$off" ] && { off=0 total=0 lastid=- lastval=0; }
  if [ "$size" -gt "$off" ]; then
    res=$(tail -c +$((off + 1)) "$tp" | LC_ALL=C awk -v avail=$((size - off)) -v total="$total" -v lastid="$lastid" -v lastval="$lastval" -v window="$window" '
      function num(s, k,   m) { if (match(s, "\"" k "\"[ \t]*:[ \t]*[0-9]+")) { m = substr(s, RSTART, RLENGTH); sub(/.*:[ \t]*/, "", m); return m + 0 } return 0 }
      function proc(l,   u, x, id) {
        if (index(l, "\"usage\"") == 0 || l ~ /"isSidechain"[ \t]*:[ \t]*true/) return
        u = substr(l, index(l, "\"usage\""))
        x = num(u, "input_tokens") + num(u, "output_tokens")
        id = "-"; if (match(l, /"id"[ \t]*:[ \t]*"msg_[^"]*"/)) { id = substr(l, RSTART, RLENGTH); sub(/^"id"[ \t]*:[ \t]*"/, "", id); sub(/"$/, "", id) }
        if (id != "-" && id == lastid) total += x - lastval; else total += x
        lastid = id; lastval = x
        window = x + num(u, "cache_read_input_tokens") + num(u, "cache_creation_input_tokens")
      }
      NR > 1 { proc(prev); used += length(prev) + 1 }
      { prev = $0 }
      END {
        if (NR > 0 && used + length(prev) + 1 <= avail) { proc(prev); used += length(prev) + 1 }
        printf "%d %d %s %d %d\n", used, total, lastid, lastval, window
      }')
    set -- $res
    off=$((off + $1)) total=$2 lastid=$3 lastval=$4 window=$5
  fi
fi

save() { printf '%s %s %s %s %s %s\n' "$off" "$total" "$lastid" "$lastval" "$window" "$level" > "$SF"; }

if [ "$mode" = stop ]; then
  save
  if [ "$total" -gt 0 ]; then
    mkdir -p "$D/metrics/sessions"
    mf="$D/metrics/sessions/$sid.json"
    now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
    started=$( [ -f "$mf" ] && sed -n 's/.*"started":"\([^"]*\)".*/\1/p' "$mf")
    t=null; [ -n "$active" ] && t="\"$active\""
    printf '{"session":"%s","started":"%s","ts":"%s","task":%s,"uncached_tokens":%s,"context_tokens":%s}\n' \
      "$sid" "${started:-$now}" "$now" "$t" "$total" "$window" > "$mf"
  fi
  exit 0
fi

ceiling=$(cfg budget ceiling_tokens 150000)
set -- $(awk -v t="$window" -v c="$ceiling" -v w="$(cfg budget warn_at 0.7)" -v k="$(cfg budget checkpoint_at 0.85)" 'BEGIN {
  r = t / c; l = r >= 1 ? 3 + int((r - 1) / 0.1) : (r >= k ? 2 : (r >= w ? 1 : 0)); printf "%d %d\n", l, int(r * 100 + 0.5) }')
lv=$1 pct=$2
prev=$level
level=$lv   # may drop after a compaction, so the notices rearm
save
[ "$lv" -le "$prev" ] && quiet
h=".sweet/state/handoff/${active:-session}.md"
spent="Session total so far: $total uncached tokens."
tail='Tell the user this in one line, then follow their choice. Do not stop work on your own.'
case "$lv" in
  1) out PostToolUse "${nudge}sweet budget: context $window of $ceiling tokens ($pct%). $spent Prefer targeted reads (grep, line ranges, plan.js section) and keep tool output small." ;;
  2) out PostToolUse "${nudge}sweet budget: context at $pct% of the $ceiling token ceiling. $spent A good point to checkpoint is coming up: finish the current unit, run tests, write $h, and offer to continue in a fresh session. $tail" ;;
  *) out PostToolUse "${nudge}sweet budget: context at $pct% of the $ceiling token ceiling, past the limit. $spent Continuing in this session is allowed, but effectiveness may drop and error rates may rise as context grows. Recommend writing $h and resuming in a fresh session. $tail" ;;
esac
