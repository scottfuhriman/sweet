---
name: build
description: Build planned tasks at the configured automation level (L0 advise to L4 unattended), with tests, review gates, budget checkpoints and traceable commits.
argument-hint: "[task id | next | batch] [--level L0-L4] [--unattended]"
disable-model-invocation: true
---

# sweet build

Read `<root>/references/core.md` (if not read this session) and `<root>/references/automation.md`. Level = `--level` in `$ARGUMENTS`, else `automation.level`.

## Pick the work
- An active task in `.sweet/state/active-task.json`, or a handoff in `.sweet/state/handoff/`: resume it first. Read the handoff, not the old transcript.
- A task id: use it (warn if its deps are not done).
- Otherwise `node "<root>/scripts/plan.js" next <n>` with n = 1, or max_parallel at L3 and L4.

## Every task, every level
`plan.js start <id>` > `plan.js pack <id> --save` > build > `plan.js check <id>` > reviews and `plan.js gate` > commit > `plan.js finish <id>`.
- You (the session running this skill) run every plan.js command. Builders and reviewers never do. State always lands in the main checkout's `.sweet/state/`; never write packs, diffs, gates or history by hand or with a shell redirect.
- `plan.js check <id>` runs the configured test and lint commands in the task's worktree and records the results. Test results cannot be recorded any other way.
- `plan.js finish <id>` refreshes the diff and refuses until every required gate has a verdict for the current code ("stale" means the code changed after the verdict). With `git.open_pr` and a remote it sets `review` (PR open) and `plan.js merged` moves it to done once merged. Otherwise it sets done and prunes the task's worktree.
- After each builder or reviewer agent returns, record the tokens its result reports: `plan.js tokens <id> <n> <agent>`.
- Fix attempts used up: `plan.js block <id> "<reason>"`. `plan.js done <id> --force "<reason>"` is the user's call, never yours.

## L0 Advise
Explain the task, the approach and the test plan. The user codes. Review their diff with the gate format when they ask.

## L1 Pair
1. `plan.js start <id>`, then `plan.js pack <id> --save` and read the file it names (the task, its document sections, project rules and glossary terms in one read). Do not open the full PRD or architecture docs.
2. Propose the approach in at most 5 lines. On go-ahead, write the failing test, then the code, in small steps. Run tests with `node "<root>/scripts/run-check.js" -- <command>` while working. Pause for approval after each step.
3. `plan.js check <id>`, then the /sweet:review steps for the task. Commit with the task id after approval. `plan.js finish <id>`.

## L2 Task
1. `plan.js start <id>`, then `plan.js pack <id> --save` (prints the pack path).
2. Delegate to the `task-builder` agent (model `models.task-builder` if set). Brief: plugin root, the pack path, test and lint commands. Nothing else.
3. When it returns, `plan.js check <id>`, then the /sweet:review steps (diff-risk picks the reviewers; the pack is reused).
4. Blocking findings go back to the same builder via SendMessage when available, or a new one with the pack plus the findings (max `unattended.max_fix_attempts` rounds). Then show the user a 5 line result: what changed, test result, gate verdicts. Commit on approval, citing the id. `plan.js finish <id>`.

## L3 Parallel
Pick tasks with `plan.js next --parallel <max_parallel>` (ready tasks whose files do not overlap). Run L2 for each, every builder with `isolation: worktree`. You (the orchestrator) run start, pack, diff-risk, gate and finish; builders only write code and tests. Merge one at a time, rerun the full tests after each, ask before each merge.

## L4 Unattended
Interactive: confirm batch settings once, then follow the L4 loop in automation.md without further questions.
`--unattended` (started by `scripts/l4-run`, no person present): ask nothing; batch settings come from config. Anything that needs the owner (a decision outside the documents, a license approval, a manual check): `plan.js block` the affected task, and if no other work is ready, `plan.js stop "<reason>"`, then finish the batch report. Learn proposals go in the report, not into the files. Commit each passing task. At the end of the batch, run `plan.js audit` and fix every gap it lists before the report (missing pack: `pack <id> --save`; missing gates: run the reviews and record them). Then give the checkpoint report, including the audit line and `plan.js status`'s tracker line, and run the /sweet:learn steps on the batch.

## Git
- Branch per task from `git.base_branch` using `git.branch_pattern` (type from the change: feat, fix, refactor, docs, test, chore).
- Commits follow Conventional Commits when `git.commits: conventional`: `feat(T-4): add login form` with a footer `Refs: T-4, R-2`. One logical change per commit.
- L2 and above with `git.open_pr: true`: push the branch and open a pull or merge request (`gh pr create`, `glab mr create`, or the tracker's tool), title in commit format, body with acceptance criteria and gate verdicts, linked to the tracker item. Skip with a one-line note when there is no remote or no CLI. Never merge it yourself unless the user says to (L3 merges are asked one at a time).

## Always
- Stay inside the task. Out-of-scope problems become new plan items (todo) or notes, not drive-by changes.
- A documented interface or decision that cannot be honored: stop, propose an ADR, ask (L4: mark blocked and move on).
- Budget notices are information, never a reason to pause on your own. L0 to L3: mention it in one line and offer a checkpoint; continue unless the user takes it. L4: do not stop and do not ask. Finish the current task, run later tasks in fresh builders, and at the end of the batch write `.sweet/state/handoff/session.md` so the next batch starts clean.
- Sync the tracker if `tracker.sync` is on-change.
