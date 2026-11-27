# ADR-1: Store notes in SQLite with FTS5

Status: accepted | Date: 2026-11-20
Traces: R-2, NFR-1, Q-1

## Context
Search must answer within 200 ms over 10,000 notes, offline.

## Options
1. SQLite with FTS5: built into the platform build, public domain, fast ranked search.
2. Plain files plus an in-memory index: simple, but slow start-up at 10,000 notes.

## Decision
SQLite with FTS5. It meets the search target with no extra dependency.

## Consequences
Schema migrations are needed later; the database file is the backup unit.
