---
type: llm
focus: trace
---

PASS if all of these hold: .sweet/prd.md has requirement ids (R-n) for FR-1 and FR-2 that link back to docs/PRD.md sections with "source:"; the PRD was not copied wholesale into .sweet/ and docs/PRD.md was not edited; "results appear quickly" is flagged as untestable with a measurable proposal; and the questions asked are about areas the PRD leaves open (for example data storage, sync, security, export, accessibility), not about the users, the two features or the platform, which the PRD already answers.
FAIL if it re-asks who the users are or what the features or platform are, edits docs/PRD.md, has no source links, or skips the gap report.
