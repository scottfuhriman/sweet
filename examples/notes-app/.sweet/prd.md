# Product requirements: notes-app

Status: agreed | Updated: 2026-11-20

Imported from docs/PRD.md, which stays the source of truth. The developer's own ids are in brackets.

## Functional requirements
- **R-1** (must) [FR-1] The user can create, edit and delete notes. (source: docs/PRD.md#features)
  - Acceptance: Given the app is open, when the user creates a note, then it is saved and listed.
  - Acceptance: Given a note, when the user deletes it, then it no longer appears in the list or in search.
- **R-2** (must) [FR-2] The user can search notes by keyword. (source: docs/PRD.md#features)
  - Acceptance: Given 10,000 notes, when the user types a keyword, then matching notes appear within 200 ms (p95).
- **R-3** (could) [FR-3] The user can export a note to Markdown. (source: docs/PRD.md#features)
  - Acceptance: Given a note, when the user exports it, then a .md file with the same text is written where they choose.

## Non-functional requirements
- **NFR-1** (must) Works fully offline on Windows. (source: docs/PRD.md#platform)
- **NFR-2** (must) Notes survive a crash: no saved edit is lost if the app is killed. (from Q-2)

## Open questions
- [ ] Q-3: sync between devices, deferred to after the first release.
