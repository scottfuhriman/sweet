---
name: build
description: Build planned tasks at the configured automation level (L0 advise to L4 unattended), with tests, review gates, budget checkpoints and traceable commits.
argument-hint: "[task id | next | batch] [--level L0-L4]"
disable-model-invocation: true
---

# sweet build

Read `<root>/references/core.md` (if not read this session) and `<root>/references/automation.md`. Level = `--level` in `$ARGUMENTS`, else `automation.level`.

## Pick the work
- An active task in `.sweet/state/active-task.json`, or a handoff in `.sweet/state/handoff/`: resume it first. Read the handoff, not the old transcript.
- A task id: use it (warn if its deps are not done).
- Otherwise `node "<root>/scripts/plan.js" next <n>` with n = 1, or max_parallel at L3 and L4.

## Every task, every level: three script calls
`plan.js start <id>` > `plan.js pack <id> --save` > build and review > `plan.js finish <id>`.
- Run every script from the main checkout or a worktree: state always lands in the main checkout's `.sweet/state/`. Never write packs, diffs or gate records by hand or with a shell redirect.
- A task is done only when `plan.js finish <id>` exits 0. It runs diff-risk, lists the reviews still owed, and refuses until each has a verdict recorded with `plan.js gate`. Running the review agents without recording their verdicts does not count.
- `plan.js done <id> --force "<reason>"` is for the user to approve, never your own call.

## L0 Advise
Explain the task, the approach and the test plan. The user codes. Review their diff with the gate format when they ask.

## L1 Pair
1. `plan.js start <id>`, then `plan.js pack <id> --save` and read the file it names (the task, its document sections, project rules and glossary terms in one read). Do not open the full PRD or architecture docs.
2. Propose the approach in at most 5 lines. On go-ahead, write the failing test, then the code, in small steps. Run tests with `node "<root>/scripts/run-check.js" -- <command>`. Pause for approval after each step.
3. Run the /sweet:review steps for the task. Commit with the task id after approval. `plan.js finish <id>`.

## L2 Task
1. `plan.js start <id>`, then `plan.js pack <id> --save` (prints the pack path).
2. Delegate to the `task-builder` agent (model `models.task-builder` if set). Brief: plugin root, the pack path, test and lint commands. Nothing else.
3. When it returns, run the /sweet:review steps (diff-risk picks the reviewers; the pack is reused).
4. Blocking findings go back to the same builder via SendMessage when available, or a new one with the pack plus the findings (max `unattended.max_fix_attempts` rounds). Then show the user a 5 line result: what changed, test result, gate verdicts. Commit on approval, citing the id. `plan.js finish <id>`.

## L3 Parallel
Pick tasks with `plan.js next --parallel <max_parallel>` (ready tasks whose files do not overlap). Run L2 for each, every builder with `isolation: worktree`. You (the orchestrator) run start, pack, diff-risk, gate and finish; builders only write code and tests. Merge one at a time, rerun the full tests after each, ask before each merge.

## L4 Unattended
Confirm batch settings once, then follow the L4 loop in automation.md without further questions. Commit each passing task. At the end of the batch, run `plan.js audit` and fix every gap it lists before the report (missing pack: `pack <id> --save`; missing gates: run the reviews and record them). Then give the checkpoint report, including the audit line and `plan.js status`'s tracker line, and run the /sweet:learn steps on the batch.

## Git
- Branch per task from `git.base_branch` using `git.branch_pattern` (type from the change: feat, fix, refactor, docs, test, chore).
- Commits follow Conventional Commits when `git.commits: conventional`: `feat(T-4): add login form` with a footer `Refs: T-4, R-2`. One logical change per commit.
- L2 and above with `git.open_pr: true`: push the branch and open a pull or merge request (`gh pr create`, `glab mr create`, or the tracker's tool), title in commit format, body with acceptance criteria and gate verdicts, linked to the tracker item. Skip with a one-line note when there is no remote or no CLI. Never merge it yourself unless the user says to (L3 merges are asked one at a time).

## Always
- Stay inside the task. Out-of-scope problems become new plan items (todo) or notes, not drive-by changes.
- A documented interface or decision that cannot be honored: stop, propose an ADR, ask (L4: mark blocked and move on).
- On a budget notice: tell the user in one line and recommend a checkpoint. If they agree, finish the smallest unit, write `.sweet/state/handoff/<id>.md` from the template, `plan.js checkpoint <id>`, and resume in a new session. If they want to continue, continue. At L4, checkpoint between tasks rather than mid-task, then keep going in a fresh builder.
- Sync the tracker if `tracker.sync` is on-change.
