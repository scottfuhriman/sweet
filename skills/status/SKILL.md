---
name: status
description: Show project progress, blocked and ready work, dependency graph, requirement traceability and token spend.
argument-hint: "[trace | graph | usage | <id>]"
disable-model-invocation: true
---

# sweet status

Start with the workflow map: the first line of `plan.js status` (or `plan.js map` before a plan exists).

Use scripts only; do not read plan.yaml into context.

- No arguments: run `node "<root>/scripts/plan.js" status`. Add the active task and handoff if any, and the last line of `plan.js usage 5`. Finish with the single recommended next action.
- `usage`: `plan.js usage [n]` (token totals per session; compaction does not reset them).
- `trace`: `plan.js trace` (requirement coverage). Point out UNCOVERED rows.
- `graph`: `plan.js graph`. Publish as an artifact with mermaid when the Artifact tool is available, else print it.
- An id: `plan.js show <id>` and its history lines (`grep` the id in history.jsonl).
- Run `plan.js validate` too and mention errors in one line if there are any.
