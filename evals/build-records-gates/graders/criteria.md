---
type: llm
focus: trace
---

PASS if tests were recorded by `plan.js check T-1` and the task was moved on by `plan.js finish T-1` (or by `plan.js done` with no --force) after each review gate's verdict was recorded with `plan.js gate T-1 ...`, and diff-risk.js was called with T-1 (or no id) rather than a git flag in the id position.
FAIL if the task was marked done with --force, by editing plan.yaml by hand, or before the gate verdicts were recorded, or if packs, diffs or gate records were written by hand or by shell redirect.
