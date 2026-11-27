# Run sweet L4 batches back to back, each in a fresh headless Claude Code session, until a stop condition.
# Run it yourself from a terminal in the project, not from inside a Claude session.
#   pwsh -File <plugin>\scripts\l4-run.ps1 [-MaxBatches 5]
# Same behavior and environment overrides as l4-run.sh (SWEET_L4_TOOLS, SWEET_L4_MAX_TURNS, SWEET_L4_MODE).
param([int]$MaxBatches = 5)
$plugin = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$turns = if ($env:SWEET_L4_MAX_TURNS) { $env:SWEET_L4_MAX_TURNS } else { '300' }
$mode = if ($env:SWEET_L4_MODE) { $env:SWEET_L4_MODE } else { 'acceptEdits' }
$tools = if ($env:SWEET_L4_TOOLS) { $env:SWEET_L4_TOOLS } else { 'Read,Edit,Write,Glob,Grep,Agent,Skill,Bash(git *),Bash(gh *),Bash(glab *),Bash(node *),Bash(npm *),Bash(dotnet *),PowerShell(git *),PowerShell(node *),PowerShell(dotnet *)' }

if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { Write-Output 'l4-run: the claude CLI is not on PATH'; exit 1 }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Output 'l4-run: Node.js is required (plan.js)'; exit 1 }
$root = (Get-Location).Path
while (-not (Test-Path (Join-Path $root '.sweet'))) {
  $up = Split-Path $root -Parent
  if (-not $up -or $up -eq $root) { Write-Output 'l4-run: no .sweet/ here; run /sweet:setup first'; exit 1 }
  $root = $up
}
Set-Location $root
function Invoke-Plan { & node (Join-Path $plugin 'scripts/plan.js') @args }
$state = Join-Path $root '.sweet/state'
New-Item -ItemType Directory -Force $state | Out-Null
$stop = Join-Path $state 'l4-stop'
$log = Join-Path $state 'l4-run.log'
Remove-Item $stop -ErrorAction SilentlyContinue

$i = 0; $why = "batch limit ($MaxBatches) reached"
while ($i -lt $MaxBatches) {
  Invoke-Plan merged *> $null
  $ready = (Invoke-Plan next 1 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { $why = $ready; break }
  if (-not $ready) { $why = 'nothing ready'; break }
  $i++
  $line = "l4-run: batch $i starting ($((Get-Date).ToUniversalTime().ToString('HH:mm:ss'))Z), next: $(($ready -split "`t")[0])"
  Write-Output $line; Add-Content $log $line
  & claude -p '/sweet:build batch --unattended' --permission-mode $mode --allowedTools $tools --max-turns $turns *>> $log
  $rc = $LASTEXITCODE
  if (Test-Path $stop) { $why = "the run asked to stop: $((Get-Content $stop -Raw).Trim())"; break }
  if ($rc -ne 0) { $why = "claude exited with $rc (see $log)"; break }
}

$line = "l4-run: stopped after $i batch(es): $why"
Write-Output $line; Add-Content $log $line
Invoke-Plan status
Invoke-Plan audit
