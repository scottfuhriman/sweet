---
name: sync
description: Sync plan.yaml items and statuses with the configured tracker (GitHub, GitLab, Jira, Linear, Azure DevOps or other), using that tracker's vocabulary.
argument-hint: "[push | pull | <id>] [--dry-run]"
disable-model-invocation: true
---

# sweet sync

Read the tracker vocabulary and status tables in `<root>/references/profiles.md`. plan.yaml is the source of truth for scope; the tracker is the source of truth for comments and assignees.

1. Tool per `tracker.kind`: GitHub `gh`, GitLab `glab`, Jira, Linear or Azure DevOps through their MCP tools or CLI. Local: nothing to do. Other: ask how they want items created (CLI, API, CSV export) and record it in config.
2. Default is `push`. Always show a dry-run table first (create / update / no change, with tracker terms) and ask before writing, unless at L4 with `sync: on-change`.
3. Push: create missing items with the mapped type, set parent links and labels, put requirement ids and acceptance in the body, write the returned id and url into the item's `tracker` field (small Edit). Update status per the status table.
4. Pull: read status changes made in the tracker and apply them with `plan.js set`, so history.jsonl records them. Report conflicts (both sides changed) and ask.
5. Never delete tracker items. Dropped items get the tracker's closed-not-planned state.
6. Batch API calls where the tool allows it; print only the summary counts and any failures.
