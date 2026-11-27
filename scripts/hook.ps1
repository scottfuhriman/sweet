# sweet hooks for Windows when Node.js is not installed. Works in Windows PowerShell 5.1 and PowerShell 7.
# Same behavior as hook.sh and the Node scripts: brief | post | stop. Never blocks a tool call.
param([string]$Mode = 'post')
$ErrorActionPreference = 'SilentlyContinue'
$plugin = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

function Out-Hook([string]$evt, [string]$text) {
  $o = @{ hookSpecificOutput = @{ hookEventName = $evt; additionalContext = $text } }
  [Console]::Out.Write(($o | ConvertTo-Json -Compress -Depth 4)); exit 0
}

$raw = [Console]::In.ReadToEnd()
try { $in = $raw | ConvertFrom-Json } catch { exit 0 }
$cwd = if ($in.cwd) { $in.cwd } else { (Get-Location).Path }
$root = $cwd
while ($root -and -not (Test-Path (Join-Path $root '.sweet'))) {
  $up = Split-Path $root -Parent
  if (-not $up -or $up -eq $root) { $root = $null; break }
  $root = $up
}
if (-not $root) {
  if ($Mode -eq 'brief') { Out-Hook 'SessionStart' "sweet plugin root: $plugin`nsweet: not set up in this project. /sweet:guide explains the workflow, /sweet:setup starts it." }
  exit 0
}
$D = Join-Path $root '.sweet'
$cfgLines = @(); $cf = Join-Path $D 'config.yaml'
if (Test-Path $cf) { $cfgLines = Get-Content $cf }

function Get-Cfg([string]$sec, [string]$key, [string]$def) {
  $cur = ''
  foreach ($l in $cfgLines) {
    if ($l -match '^([A-Za-z_][^:]*):') { $cur = $Matches[1]; if (-not $sec -and $cur -eq $key) { return (Get-Val $l $def) }; continue }
    if ($sec -and $cur -eq $sec -and $l -match "^\s+$([regex]::Escape($key)):") { return (Get-Val $l $def) }
  }
  return $def
}
function Get-Val([string]$l, [string]$def) {
  $v = ($l -replace '^[^:]*:\s*', '') -replace '\s+#.*$', '' -replace '"', ''
  if ($v) { $v.Trim() } else { $def }
}

$active = $null
$af = Join-Path $D 'state/active-task.json'
if (Test-Path $af) { try { $active = (Get-Content $af -Raw | ConvertFrom-Json).id } catch {} }

if ($Mode -eq 'brief') {
  $files = @(Get-Item (Join-Path $D 'plan.yaml')) + @(Get-ChildItem (Join-Path $D 'plan') -Filter *.yaml)
  $files = $files | Where-Object { $_ }
  $work = 'no plan yet'
  if ($files) {
    $items = [ordered]@{}; $id = $null
    foreach ($f in $files) { foreach ($l in (Get-Content $f.FullName)) {
      $l = $l -replace '\s+#.*$', ''
      if ($l -match '^\s*- id:\s*(.+)$') { $id = $Matches[1] -replace '["'' ]', ''; $items[$id] = @{ type = 'task'; status = 'todo'; priority = 'should'; deps = @() }; continue }
      if (-not $id) { continue }
      if ($l -match '^\s+(type|status|priority):\s*(.+)$') { $items[$id][$Matches[1]] = $Matches[2] -replace '["'' ]', '' }
      elseif ($l -match '^\s+deps:\s*(.*)$') { $items[$id].deps = @(($Matches[1] -replace '[\[\]"'' ]', '') -split ',' | Where-Object { $_ }) }
    } }
    $tasks = @($items.Keys | Where-Object { $items[$_].type -notmatch '^(epic|feature|milestone)$' })
    $done = @($tasks | Where-Object { $items[$_].status -eq 'done' }).Count
    $ready = foreach ($p in 'must', 'should', 'could', 'wont') { foreach ($t in $tasks) {
      $x = $items[$t]
      if ($x.status -ne 'todo' -or $x.priority -ne $p) { continue }
      $ok = $true; foreach ($d in $x.deps) { if (-not $items.Contains($d) -or $items[$d].status -notin 'done', 'dropped') { $ok = $false } }
      if ($ok) { $t }
    } }
    $r = (@($ready) | Select-Object -First 3) -join ', '
    if (-not $r) { $r = 'none' }
    $work = "$done/$($tasks.Count) tasks done, ready: $r"
  }
  $act = if ($active) { " active: $active (handoff: .sweet/state/handoff/$active.md)" } else { '' }
  Out-Hook 'SessionStart' "sweet plugin root: $plugin`nsweet: phase=$(Get-Cfg '' 'phase' 'setup') automation=$(Get-Cfg 'automation' 'level' 'L1') $work.$act /sweet:guide for next steps."
}

# Commit or PR for the active task with no gate verdict recorded: remind at the moment of the slip.
$nudge = ''
if ($Mode -eq 'post' -and $active -and "$($in.tool_input.command)" -match 'git commit|gh pr create|glab mr create') {
  $gf = Join-Path $D 'state/gates.jsonl'
  $g = if (Test-Path $gf) { [System.IO.File]::ReadAllText($gf) } else { '' }
  if (-not $g.Contains("`"id`":`"$active`"")) { $nudge = "sweet: $active was committed with no review gate recorded. Run plan.js finish $active to see which reviews it needs, record each with plan.js gate, and do not mark it done until finish passes. " }
}
function Exit-Quiet { if ($nudge) { Out-Hook 'PostToolUse' $nudge }; exit 0 }

if ((Get-Cfg 'budget' 'enforce' 'true') -eq 'false') { Exit-Quiet }
$sid = if ($in.session_id) { $in.session_id } else { 'default' }
$gdir = Join-Path $D 'state/guard'
New-Item -ItemType Directory -Force $gdir | Out-Null
$sf = Join-Path $gdir "$sid.env"
$off = [long]0; $total = [long]0; $lastId = '-'; $lastVal = [long]0; $window = [long]0; $level = 0
if (Test-Path $sf) {
  $p = (Get-Content $sf -TotalCount 1) -split ' '
  if ($p.Count -ge 6) { $off = [long]$p[0]; $total = [long]$p[1]; $lastId = $p[2]; $lastVal = [long]$p[3]; $window = [long]$p[4]; $level = [int]$p[5] }
}

function Get-Num([string]$s, [string]$k) { if ($s -match ('"' + $k + '"\s*:\s*(\d+)')) { [long]$Matches[1] } else { [long]0 } }

$tp = $in.transcript_path
if ($tp -and (Test-Path $tp)) {
  $size = (Get-Item $tp).Length
  if ($size -lt $off) { $off = 0; $total = 0; $lastId = '-'; $lastVal = 0 }
  if ($size -gt $off) {
    $fs = [System.IO.File]::Open($tp, 'Open', 'Read', 'ReadWrite')
    $buf = New-Object byte[] ($size - $off)
    [void]$fs.Seek($off, 'Begin'); [void]$fs.Read($buf, 0, $buf.Length); $fs.Close()
    $end = [Array]::LastIndexOf($buf, [byte]10)
    if ($end -ge 0) {
      $off += $end + 1
      $text = [System.Text.Encoding]::UTF8.GetString($buf, 0, $end)
      foreach ($l in ($text -split "`n")) {
        $ui = $l.IndexOf('"usage"')
        if ($ui -lt 0 -or $l -match '"isSidechain"\s*:\s*true') { continue }
        $u = $l.Substring($ui)
        $x = (Get-Num $u 'input_tokens') + (Get-Num $u 'output_tokens')
        $mid = if ($l -match '"id"\s*:\s*"(msg_[^"]*)"') { $Matches[1] } else { '-' }
        if ($mid -ne '-' -and $mid -eq $lastId) { $total += $x - $lastVal } else { $total += $x }
        $lastId = $mid; $lastVal = $x
        $window = $x + (Get-Num $u 'cache_read_input_tokens') + (Get-Num $u 'cache_creation_input_tokens')
      }
    }
  }
}

function Save-State { Set-Content -Path $sf -Value "$off $total $lastId $lastVal $window $level" -Encoding ascii }

if ($Mode -eq 'stop') {
  Save-State
  if ($total -gt 0) {
    $md = Join-Path $D 'metrics/sessions'
    New-Item -ItemType Directory -Force $md | Out-Null
    $mf = Join-Path $md "$sid.json"
    $now = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    $started = $now
    if (Test-Path $mf) { try { $started = (Get-Content $mf -Raw | ConvertFrom-Json).started } catch {} }
    $row = [ordered]@{ session = $sid; started = $started; ts = $now; task = $active; uncached_tokens = $total; context_tokens = $window }
    [System.IO.File]::WriteAllText($mf, ($row | ConvertTo-Json -Compress) + "`n")
  }
  exit 0
}

$ceiling = [double](Get-Cfg 'budget' 'ceiling_tokens' '250000')
$ratio = $window / $ceiling
$pct = [int][math]::Floor($ratio * 100 + 0.5)
$lv = if ($ratio -ge 1) { 3 + [int][math]::Floor(($ratio - 1) / 0.1) }
  elseif ($ratio -ge [double](Get-Cfg 'budget' 'checkpoint_at' '0.85')) { 2 }
  elseif ($ratio -ge [double](Get-Cfg 'budget' 'warn_at' '0.7')) { 1 } else { 0 }
$prev = $level
$level = $lv; Save-State   # may drop after a compaction, so the notices rearm
if ($lv -le $prev) { Exit-Quiet }
$h = ".sweet/state/handoff/$(if ($active) { $active } else { 'session' }).md"
$spent = "Session total so far: $total uncached tokens."
$tail = 'Tell the user this in one line, then follow their choice. Do not stop work on your own.'
$ce = [long]$ceiling
switch ($lv) {
  1 { Out-Hook 'PostToolUse' "${nudge}sweet budget: context $window of $ce tokens ($pct%). $spent Prefer targeted reads (grep, line ranges, plan.js section) and keep tool output small." }
  2 { Out-Hook 'PostToolUse' "${nudge}sweet budget: context at $pct% of the $ce token ceiling. $spent A good point to checkpoint is coming up: finish the current unit, run tests, write $h, and offer to continue in a fresh session. $tail" }
  default { Out-Hook 'PostToolUse' "${nudge}sweet budget: context at $pct% of the $ce token ceiling, past the limit. $spent Continuing in this session is allowed, but effectiveness may drop and error rates may rise as context grows. Recommend writing $h and resuming in a fresh session. $tail" }
}
