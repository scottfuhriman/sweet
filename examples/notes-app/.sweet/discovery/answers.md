# Discovery answers: notes-app

## Index
| Q | Area | Answer (one line) | Feeds | Status |
|---|---|---|---|---|
| Q-1 | data | Notes live in one local SQLite file with FTS5 search | ADR-1, R-2 | current |
| Q-2 | operations | No saved edit may be lost on a crash | NFR-2 | current |
| Q-3 | integrations | Sync between devices waits until after release 1 | prd.md open questions | current |

## Q-1 (2026-11-20, data)
Q: Where are notes stored? A: One local database file with full-text search. Feeds: ADR-1, R-2.

## Q-2 (2026-11-20, operations)
Q: What if the app crashes mid-edit? A: Nothing saved may be lost. Feeds: NFR-2.

## Q-3 (2026-11-20, integrations)
Q: Sync between devices? A: Not in the first release. Feeds: open questions.
