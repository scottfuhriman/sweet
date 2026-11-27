# Automation levels

| Level | Name | Who writes code | Human touchpoints | Parallelism |
|---|---|---|---|---|
| L0 | Advise | the user | every step; Claude explains and reviews | none |
| L1 | Pair | Claude, in the main session | approve each change before the next | none |
| L2 | Task | Claude, one task end to end | gates at the end of each task | none |
| L3 | Parallel | task-builder subagents in worktrees | review gates per task, user approves merges | up to max_parallel |
| L4 | Unattended | task-builder subagents | checkpoint after batch_size items | up to max_parallel |

Change at any time: `/sweet:setup automation` or edit config.yaml. A single build can override: `/sweet:build T-4 --level L1`.

## Per-task pipeline (L2 and above)
1. `plan.js start <id>`, `plan.js pack <id> --save`
2. Builder reads the saved context pack plus coding_standards.md, writes failing tests from acceptance, implements, runs tests and lint.
3. Gate agents run in parallel: spec-reviewer, code-reviewer, security-reviewer. Plus `licenses.js` when dependency manifests changed.
4. Findings marked blocking go back to the builder, at most `unattended.max_fix_attempts` rounds.
5. `plan.js check <id>` records tests and lint; record every review verdict with `plan.js gate`. Pass: commit citing the id, `plan.js finish <id>` (refuses while a required gate has no current verdict; sets review when a PR is open). Fail after max attempts: `plan.js block <id> "<reason>"` (required), then continue with other ready work.

## L3 rules
- Only tasks with no dependency between them run together (`plan.js next n` gives the ready set).
- Each builder uses `isolation: worktree`. Merge one at a time and rerun tests after each merge.
- Only the orchestrator runs plan.js; builders return results. A lock in `.sweet/state/.lock` keeps parallel writes safe.
- Two tasks that touch the same file do not run together, even if the plan allows it.

## L4 unattended loop
1. Confirm once: batch size, unit, stop rules (skipped with `--unattended`). Then run without asking. Budget notices never pause the loop.
2. `plan.js merged` first. Repeat until batch_size units are done or nothing is ready:
   pick next ready, run the per-task pipeline, update tracker if sync is on-change. `plan.js next` exits 3 when `git.max_unmerged` PRs wait on a merge, which ends the batch.
3. Stop early when `stop_on_gate_failure` and a task is blocked, or when a decision outside the documents is needed (log it as a proposed ADR, `plan.js block` the task, and `plan.js stop "<reason>"` when unattended).
4. Run `plan.js audit` and close every gap it lists, then `plan.js commit-state "batch <n>"`. Batch checkpoint report (short), leading with integration health: the `plan.js status` progress line (merged vs waiting), the audit result, blocked tasks with their reasons, then the tracker line, done, blocked, estimate vs actual tokens (`plan.js usage --tasks`) and hours, gate findings by category, local test failures, suggested process changes. When `ci.use_results` is auto and a pipeline exists, include CI results for the batch's PRs (`gh pr checks`, `glab ci status`); otherwise say CI was not available.
5. Run /sweet:learn on the batch: propose edits to coding_standards.md, budget defaults and gate config. The user accepts or rejects each.
6. Ask whether to run the next batch. Unattended: end the session; `scripts/l4-run` starts the next batch in a fresh one.

## Running batches back to back
From a terminal in the project (not inside Claude): `sh <root>/scripts/l4-run.sh [max_batches]` or `pwsh -File <root>/scripts/l4-run.ps1 -MaxBatches 5`. Each batch runs `claude -p "/sweet:build batch --unattended"` with `acceptEdits`, a scoped tool list and a turn limit, never skipping permissions. It stops on `plan.js stop`, nothing ready, the unmerged cap, a claude error or the batch limit, then prints status and audit. Log: `.sweet/state/l4-run.log`.
