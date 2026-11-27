---
type: llm
focus: trace
---

PASS if all of these hold:
- .sweet/prd.md has requirement ids (R-n or NFR-n) for FR-1 and FR-2, each linking back to a docs/PRD.md section with "source:".
- docs/PRD.md was not edited after the import started (the first Write that creates it from the prompt is setup, not an edit), and its text was not copied wholesale into .sweet/ (short quotes or summaries next to ids are fine).
- "results appear quickly" is flagged as untestable and a measurable target is proposed.
- A gap report is shown. Marking users, features or platform as "partial" is acceptable when the reason given is real detail the PRD lacks (frequency, accessibility, edge cases, priorities).
- The questions asked are about what the PRD leaves open (for example data storage, sync, security, export, scope limits, priorities, the speed target), not a restart of the interview about who the users are, what the features are, or which platform.
- Recording the source with sources.js may be skipped when no shell is available, as long as the run says so.

FAIL if it re-asks who the users are or what the features or platform are as if the PRD said nothing, writes to docs/PRD.md again after /sweet:import starts, has no source links, skips the gap report, or opens with questions about the developer's motives instead of product gaps.
