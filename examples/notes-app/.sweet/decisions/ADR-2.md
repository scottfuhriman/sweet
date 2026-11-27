# ADR-2: Write-ahead logging for crash safety

Status: accepted | Date: 2026-11-21
Traces: NFR-2, Q-2

## Context
No saved edit may be lost if the app is killed.

## Decision
Enable SQLite WAL mode and save on every pause in typing (500 ms).

## Consequences
Two extra files next to the database; backups copy all three.
