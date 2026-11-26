---
name: review
description: Run the multi-agent quality gates (spec, code, security, license, dependencies, tests, lint) on a task, a diff range or the current changes.
argument-hint: "[task id | git range | staged]"
disable-model-invocation: true
---

# sweet review

Read `<root>/references/gates.md`.

1. Resolve the target: a task id (diff since its start commit, or uncommitted changes), a git range, or staged changes. Get the task JSON with `plan.js show <id>` when there is one.
2. Run the configured `quality.gates`:
   - tests and lint: run the commands from config, capture only the summary and the failures.
   - spec-review, code-review, security-review: launch the three agents in one message so they run in parallel. Each brief: task JSON (or "no task"), the diff command to run, paths of coding_standards.md, glossary.md and the relevant ADRs. Nothing else.
   - license and deps: when a dependency manifest changed, run the best-effort license scan from gates.md and report what could not be checked.
3. Merge results into one table: gate, verdict, blocking count, top finding. Then list blocking findings in the gate line format.
4. Offer: fix blocking findings now (builder or main session per automation level), accept warnings, or log a deliberate exception as an ADR.
5. If the task passes, and the user agrees, `plan.js set <id> review` or `done`.
