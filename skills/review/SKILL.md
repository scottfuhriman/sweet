---
name: review
description: Run the quality gates (tests, lint, spec, code, security, license, dependencies) on a task, a diff range or the current changes, choosing reviews by risk.
argument-hint: "[task id | git range | staged]"
disable-model-invocation: true
---

# sweet review

Read `<root>/references/gates.md` if not read this session.

1. Prepare once:
   - `node "<root>/scripts/diff-risk.js" [id] [range|--staged]` saves the diff to `.sweet/state/diffs/<id>.diff` and returns which review gates this change needs and why. The first argument is the task id (default: the active task), never a git flag.
   - With a task id: `node "<root>/scripts/plan.js" pack <id> --save` (prints the pack path; skip if it already exists).
2. Tests and lint: `node "<root>/scripts/plan.js" check <id>` runs the configured commands in the task's worktree and records the results. Without a task id, use run-check.js and say the results are not recorded.
3. Launch the review agents that diff-risk listed, all in one message so they run in parallel. Model per agent: `models.<agent>` in config when set, else the agent's default. Each brief is only: the pack path, the diff path, for security the flag reasons. Do not paste file contents into briefs.
   - `spec-code-reviewer` for small diffs, else `spec-reviewer` and `code-reviewer`; `security-reviewer` only when flagged (or `quality.security_review: always`).
   - license and deps gates: the best-effort license scan from gates.md.
   Mention skipped gates in one line with the reason, so the user can ask for them.
4. Record each result as soon as its agent returns, using the verdict line it ended with: `plan.js gate <id> <gate> <pass|fail|warn> [finding categories]`. This step is required: `plan.js finish` will not mark the task done without it.
5. Show one table: gate, verdict, blocking count, top finding. Then the blocking findings in the gate line format.
6. Offer: fix blocking findings now, accept warnings, or log a deliberate exception as an ADR. If everything passes and the user agrees, `plan.js finish <id>`.
