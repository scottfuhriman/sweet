---
name: learn
description: Retrospective. Turn gate findings, CI failures, rework and token actuals into proposed updates to coding standards, budget defaults and workflow settings.
argument-hint: "[batch | release | since <date>]"
disable-model-invocation: true
---

# sweet learn

1. Gather evidence with scripts, not by reading files: `plan.js gates` (verdicts and top finding categories), `plan.js usage` (token actuals per session), `plan.js calibrate` (hours rate), `plan.js status`, and CI results when available. Open a handoff or a single gate entry only to confirm a pattern.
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
