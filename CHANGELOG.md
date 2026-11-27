# Changelog

## 0.2.0 (2026-11-27)

### Upgrading from 0.1.0
These change behavior you may rely on:

- **Done needs recorded gates.** `plan.js done`, `set <id> done` and `set <id> review` refuse while a required gate has no current verdict. Use `plan.js finish <id>`, which lists what is missing. The override is `--force "<reason>"`, and it is logged. Set `quality.require_gates: false` to turn this off.
- **Tests are recorded by the tool.** `plan.js check <id>` runs `quality.test_command` and `lint_command` and records the results. `plan.js gate <id> tests ...` typed by hand is refused.
- **Verdicts go stale.** A gate verdict belongs to the diff it was recorded against. Change the code and it must be re-run.
- **PR mode means review, then done.** With `git.open_pr: true` and a remote, `finish` sets `review`. `plan.js merged` moves merged work to done. `plan.js next` exits 3 while `git.max_unmerged` (default 3) tasks wait on a merge.
- **Blocking needs a reason.** `set <id> blocked` is refused; use `plan.js block <id> "<reason>"`.
- **State lives in the main checkout.** Packs, diffs, gates and history are written to the main checkout's `.sweet/state/` even from a git worktree. Builders no longer run plan.js.
- **Default context ceiling is 250,000 tokens** (was 150,000). Projects that set `budget.ceiling_tokens` keep their value.
- **New git-ignore lines.** Add `.sweet/state/checks/`, `.sweet/state/.lock`, `.sweet/state/l4-stop` and `.sweet/state/l4-run.log`, or rerun `/sweet:setup` to have them offered.

### Added
- `/sweet:import`: start from your own PRD, architecture, design, UI/UX or spec documents. They stay the source of truth (`.sweet/sources.yaml`); requirement ids link into their sections, and discover asks only about gaps.
- `scripts/l4-run.sh` and `l4-run.ps1`: run L4 batches back to back in fresh sessions until a stop condition, with scoped permissions.
- plan.js commands: `check`, `finish`, `merged`, `block`, `audit`, `commit-state`, `stop`, `tokens`, `usage --tasks`, `map`, `pack --save`.
- The workflow map, `setup ✓ > discover ✓ > [build (11/29 done)] > ship > learn`, in `/sweet:guide` and `/sweet:status`.
- Help topics `quickstart`, `terms` and an expanded `troubleshooting`; refusal messages point to them.
- A worked example in `examples/notes-app/`.
- A reminder hook when the active task is committed with no gate recorded.

### Fixed
- `diff-risk.js` rejected a git flag in the id position silently and missed untracked files.
- `plan.js set <id> done` bypassed the gate check.

## 0.1.0 (2026-11-26)
First release.
