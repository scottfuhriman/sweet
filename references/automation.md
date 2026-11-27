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
5. Record every verdict with `plan.js gate`. Pass: commit citing the id, `plan.js finish <id>` (refuses while a required gate has no verdict). Fail after max attempts: `plan.js set <id> blocked`, write why in the handoff.

## L3 rules
- Only tasks with no dependency between them run together (`plan.js next n` gives the ready set).
- Each builder uses `isolation: worktree`. Merge one at a time and rerun tests after each merge.
- Two tasks that touch the same file do not run together, even if the plan allows it.

## L4 unattended loop
1. Confirm once: batch size, unit, stop rules. Then run without asking.
2. Repeat until batch_size units are done or nothing is ready:
   pick next ready, run the per-task pipeline, update tracker if sync is on-change.
3. Stop early when `stop_on_gate_failure` and a task is blocked, or when a decision outside the documents is needed (log it as a proposed ADR and stop).
4. Run `plan.js audit` and close every gap it lists. Batch checkpoint report (short): the audit result, the tracker line from `plan.js status`, done, blocked, estimate vs actual tokens and hours, gate findings by category, local test failures, suggested process changes. When `ci.use_results` is auto and a pipeline exists, include CI results for the batch's PRs (`gh pr checks`, `glab ci status`); otherwise say CI was not available.
5. Run /sweet:learn on the batch: propose edits to coding_standards.md, budget defaults and gate config. The user accepts or rejects each.
6. Ask whether to run the next batch.
