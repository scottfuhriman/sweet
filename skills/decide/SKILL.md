---
name: decide
description: Record an architecture or process decision as an ADR, or list and look up existing decisions.
argument-hint: "<decision to record> | list | <ADR id>"
disable-model-invocation: true
---

# sweet decide

- `list`: print one line per file in `.sweet/decisions/` (id, title, status) using a grep of the first lines, not full reads.
- An ADR id: read that one file and answer.
- Otherwise, record a decision:
  1. Next number = highest existing ADR number + 1. File: `.sweet/decisions/ADR-<n>-<kebab-title>.md` from `<root>/templates/adr.md`.
  2. Fill context, 2 to 3 real options with cost and license notes, the decision, consequences, and Traces (requirement, task or ADR ids).
  3. Status `proposed` unless the user already agreed, then `accepted`. Superseding: update the old ADR's status line only.
  4. If it changes an interface, requirement or plan item, update that document too and say which lines changed.
Keep an ADR under 40 lines.
