# sweet: Software Engineer Execution Toolkit

A Claude Code plugin that takes a project from idea to production through a conversation. You and Claude agree on the words, the requirements, the architecture and the plan before code gets written. After that, the build runs in small, token-budgeted tasks at the level of automation you pick.

## Install

```
/plugin marketplace add scottfuhriman/sweet
/plugin install sweet@sweet
```

Updating from 0.1.0? Read [CHANGELOG.md](CHANGELOG.md) first: finishing a task now needs recorded gate verdicts.

Runtimes, with no third-party packages anywhere:

| Part | Linux, macOS | Windows |
|---|---|---|
| Hooks (session brief, token notices) | sh + awk | Node.js if installed, else PowerShell (5.1 or 7) |
| plan.js, licenses.js, help.js | Node.js 18+ | Node.js 18+ |

When a runtime is missing, the session brief says what to install, and the commands still work by reading the files directly.
Hooks run through Git Bash on Windows (Claude Code's default when Git for Windows is installed).

## Quick start

Open Claude Code in your project and type `/sweet:guide`. It shows where you are and recommends one next step. Or pick your path:

**New idea**
1. `/sweet:setup`: a few short rounds of questions (methodology, automation level, budget, licenses).
2. `/sweet:discover`: Claude interviews you and writes `.sweet/prd.md` with requirement ids.
3. `/sweet:design`, then `/sweet:plan`: architecture, decisions, then token-sized tasks.
4. `/sweet:build next`: build, test, review, finish, one task at a time.

**I already have documents** (PRD, architecture, design, UI/UX, specs)
1. `/sweet:setup` (say yes when it asks about existing documents).
2. `/sweet:import docs/`: your documents stay the source of truth. You get linked requirement ids and a gap report.
3. Answer the gap questions, then `/sweet:plan` and `/sweet:build next`.

**Existing codebase**
1. `/sweet:setup` (answer "existing code").
2. `/sweet:guide` offers a short survey of the code instead of a full design phase.
3. Then `/sweet:discover` or `/sweet:import` for the next piece of work, `/sweet:plan`, `/sweet:build`.

**A normal build day:** `/sweet:guide`, accept the recommendation, `/sweet:build next`. Reviews run inside the build. `plan.js finish` closes the task, you merge the PR, and `plan.js merged` marks it done.

`/sweet:status` always starts with the workflow map:

```
workflow: setup ✓ > import ✓ > design ✓ > plan ✓ > [build (1/5 done, 1 waiting on merge, 1 blocked)] > ship > learn
```

Want to see the files before you start? [examples/notes-app](examples/notes-app/) is a small project part way through the build. A one-page picture of the workflow is in [docs/workflow.html](docs/workflow.html). Stuck on a refusal ("finish refuses", "next exits 3")? `/sweet:help troubleshooting`. Unsure of a word? `/sweet:help terms`.

## Commands

Core path: setup, discover or import, plan, build, ship. The rest are there when you need them.

| Command | Use it to |
|---|---|
| /sweet:guide | find out where you are and pick the next step from a menu (start here) |
| /sweet:help [topic\|all] | list commands or explain a topic |
| /sweet:setup | choose methodology, vocabulary, tracker, automation level, budget, license policy |
| /sweet:import | start from your own PRD, architecture, design, UI/UX or spec documents |
| /sweet:discover | get interviewed about the idea; produces `.sweet/prd.md` |
| /sweet:prototype | build a throwaway mockup or spike to settle a question |
| /sweet:design | agree stack, architecture, UI and UX, security, cost; produces architecture.md and ADRs |
| /sweet:decide | record or look up a decision (ADR) |
| /sweet:plan | break the work into traced, token-sized tasks in plan.yaml |
| /sweet:build | build tasks at L0 (advise) to L4 (unattended) |
| /sweet:review | run spec, code, security, license and test gates |
| /sweet:ship | readiness checklist, release notes, deploy, rollback plan |
| /sweet:status | progress, ready and blocked work, traceability, graph |
| /sweet:sync | push and pull items with GitHub, GitLab, Jira, Linear and others |
| /sweet:learn | retro that proposes updates to standards and estimates |

## Bringing your own documents

If you already have a development package, run `/sweet:import docs/` (setup offers it). Your documents stay the source of truth:

- `.sweet/sources.yaml` records each document with a content hash.
- `prd.md` gets stable requirement ids that link into your sections, for example `R-7 ... (source: docs/PRD.md#password-reset)`. Stated decisions become ADRs that cite their section.
- You get a gap report (areas covered, partial or missing, conflicts between documents, untestable criteria) and confirm the extracted requirements before planning. Discover then asks only about the gaps.
- Plan tasks point their reading lists at your sections, so builders read your words.
- When a document changes, `plan.js status` and `validate` warn and name the affected requirements and tasks. `/sweet:import --update` reviews the change. Nothing is blocked, and sweet edits your files only with your approval.

Markdown, text, OpenAPI and other specs, PDFs and images are read directly. Export Word or Google Docs to Markdown or PDF first.

## What lands in your repo

```
.sweet/
  config.yaml          every setting, editable by hand
  sources.yaml         your own documents sweet builds from (after /sweet:import)
  glossary.md          one meaning per term
  prd.md               requirements R-n / NFR-n with acceptance criteria
  architecture.md      stack, components, interfaces, cost model
  decisions/           ADR-n files
  plan.yaml            tasks with deps, token estimates, context packs, tracker links
  coding_standards.md  rules builders follow, grown by /sweet:learn
  prototypes/          throwaway experiments
  state/               active task, handoffs, status history (history.jsonl)
  metrics/sessions/    token usage per session, for estimate calibration
```

## Token budget enforcement

The ceiling is advisory and never blocks work. After each tool call a hook reads the main session's transcript and tracks two numbers: the context size, which drives the quality notices, and the session's uncached input plus output total, which is the spend.

- at `warn_at` (70%) Claude gets one notice to narrow its reads,
- at `checkpoint_at` (85%) it suggests a checkpoint and a fresh session,
- past 100% it tells you that continuing is fine but effectiveness may drop and error rates may rise.

A compaction shrinks the context, so the notices rearm, while the session total keeps counting. Each task's estimate counts every slice (orient, implement, test, review, fix, overhead), and `plan.js validate` warns about tasks that are too large. In projects without `.sweet/` the hooks exit before starting any runtime and add nothing to context.

## Token savers

- `plan.js pack <id>` gives a builder or reviewer the task plus only the document sections, rules and glossary terms it references.
- `plan.js section <file> <heading>` reads one part of a document.
- `run-check.js` runs tests and lint and returns failures and a short tail instead of the full log.
- `diff-risk.js` computes the diff once and picks reviews by risk: one combined reviewer for small changes, security review only when the change warrants it.
- The `models` config runs the builder and the spec and code reviewers on Sonnet by default.
- Discovery checks contradictions against the answer index, not the full log.

Compaction does not reset the count. `/sweet:status usage` shows the totals for each session.

## Bookkeeping the model cannot skip

Packs, diffs and gate verdicts feed reviews, calibration and the retro, so they are enforced by scripts, not left to instructions:

- `plan.js finish <id>` refreshes the diff, lists the gates the change still needs, and moves the task on only when each has a verdict for the current code. `plan.js done` and `plan.js set` refuse the same way unless given `--force "<reason>"`, which is logged.
- `plan.js check <id>` runs the test and lint commands itself and records exit code, output hash, command hash and diff hash. Test results cannot be recorded by hand.
- With `git.open_pr`, finish sets `review` and `plan.js merged` moves merged work to done (squash merges included). `plan.js next` hands out nothing while `git.max_unmerged` tasks wait on a merge, and status shows % merged next to % waiting.
- `plan.js block <id> "<reason>"` logs why a task stopped. `plan.js commit-state` makes one state commit per batch and skips it when nothing changed. Finished task worktrees are pruned unless dirty or locked.
- A lock in `.sweet/state/.lock` keeps parallel writes safe; only the orchestrator runs plan.js.
- `plan.js usage --tasks` shows estimate against actual tokens per task: main-session tokens while the task was active plus subagent tokens recorded with `plan.js tokens`.
- Generated state (packs, diffs, gates, history, active task) always lands in the main checkout's `.sweet/state/`, even when a builder works in a git worktree. `SWEET_STATE_DIR` overrides.
- After a `git commit` or `gh pr create` for the active task with no gate recorded, the hook adds a one-line reminder.
- `plan.js audit` lists done and review tasks missing a pack, diff, current gate verdict or commit, flags gates recorded after the fact or in bursts, tests not written by check, and tasks stuck in doing after a failed gate. L4 batches run it before their report. `plan.js status` also says when the tracker is local next to a GitHub or GitLab remote, so nobody expects issues that are not being created.

## L4 batches back to back

Run from a terminal in the project, not inside Claude:

```
sh <plugin>/scripts/l4-run.sh 5                      # Linux, macOS, Git Bash
pwsh -File <plugin>/scripts/l4-run.ps1 -MaxBatches 5   # Windows
```

Each batch runs `claude -p "/sweet:build batch --unattended"` in a fresh session with `acceptEdits`, a scoped tool list (`SWEET_L4_TOOLS`) and a turn limit (`SWEET_L4_MAX_TURNS`). Permissions are never skipped. The loop stops when the run calls `plan.js stop`, nothing is ready, the unmerged cap is hit, claude fails, or the batch limit is reached, then prints status and audit. The log is `.sweet/state/l4-run.log`.

## Individual and team use

`team.mode: team` gives each person initials in a git-ignored `.sweet/local.yaml`. New ids carry those initials (T-AB-7, Q-AB-3), each epic gets its own plan file in `.sweet/plan/`, append-only logs use git's union merge, and personal state stays out of git. Together these keep merge conflicts rare.

## Git and CI

Conventional Commits that cite ids (`feat(T-4): add login form`, footer `Refs: T-4, R-2`), with a branch per task. At L2 and above, each task opens a pull or merge request (`git.open_pr`), and Claude never merges one without your go-ahead. CI pipeline generation is off by default. Turn it on in setup with `ci.provider` and `ci.generate`, and L4 batch reviews will read the CI results.

## Estimates

Hours come from token estimates (`estimates.hours_per_100k_tokens`, default 2). After a few finished tasks, `plan.js calibrate` measures your real rate from the status history.

## Scripts

```
node scripts/plan.js validate|status|next [n]|next --parallel <n>|show <id>|pack <id> [--save]|check <id>|finish <id>|merged [id]|block <id> <reason>|audit|commit-state [label]|stop <reason>|tokens <id> <n>|usage --tasks|section <file> <heading>|start <id>|set <id> <status>|done <id>|checkpoint <id>|gate ...|gates|trace|graph|calibrate|usage [n]
node scripts/run-check.js -- <command>
node scripts/diff-risk.js [id] [range|--staged]
node scripts/sources.js scan|outline <file>|add <file> [type]|check|accept <file>|list
node scripts/licenses.js [--stdin]
node scripts/help.js [topic|all]
```

## Testing sweet

```
node --test tests/*.test.js      # fast: YAML reader, plan.js, hooks in every installed runtime, help
claude plugin eval . --allow-tools Write Edit   # model-graded scenarios in evals/ (real model calls, about $0.60 per single run)
```

Most eval cases do not grant shell tools, because on Windows the eval runner refuses a shell grant (it has no sandbox there), so those skills fall back to Read and Grep. The `build-records-gates` case (tag `needs-shell`) does need Bash to run the scripts it checks, so run it on Linux or macOS: `claude plugin eval . --case build-records-gates --allow-tools Write Edit Bash Agent`.

The hook tests run the same transcript through the Node, sh + awk and PowerShell versions, so the three stay in step.

## Design notes

- Only /sweet:guide can be picked up automatically. The other skills run on their slash command only, so their text costs nothing until used.
- Shared rules sit in `references/` and load on demand.
- Reviewer agents return a fixed one-line-per-finding format to keep gate cost low.
- The plugin itself has no third-party dependencies.

## License

CC0 1.0 Universal (public domain dedication). See LICENSE.
