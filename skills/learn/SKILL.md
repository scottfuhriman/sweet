---
name: learn
description: Retrospective. Turn gate findings, CI failures, rework and token actuals into proposed updates to coding standards, budget defaults and workflow settings.
argument-hint: "[batch | release | since <date>]"
disable-model-invocation: true
---

# sweet learn

1. Gather evidence cheaply: history.jsonl lines in range, gate findings recorded in handoffs and commit messages, CI or test failures, `.sweet/metrics/usage.jsonl` actuals vs plan estimates (compute with a small script, do not read whole files).
2. Find patterns, not incidents. A pattern needs 2+ occurrences, or 1 that was costly. Examples: the same review finding repeated, tasks consistently over estimate, a gate that never finds anything, a dependency that caused trouble.
3. Propose at most 5 changes, each with evidence and the exact edit:
   - a rule for `.sweet/coding_standards.md` (one line, dated, with the evidence),
   - new budget slice defaults or task_max_ratio, and the hours rate from `plan.js calibrate`,
   - gate config (add, drop or tune a gate),
   - automation level or batch size,
   - a glossary fix or an ADR.
4. Ask the user to accept, edit or reject each. Apply accepted ones with small Edits. Append the session summary (3 lines) to `.sweet/learnings.md`.
5. Keep coding_standards.md short: if a new rule overlaps an old one, merge them; propose removing rules that no longer earn their place.
6. Offer the next step: next batch, next release, or /sweet:discover for the next increment.
