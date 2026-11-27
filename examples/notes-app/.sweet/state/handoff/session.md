# Handoff: session

Written: 2026-11-22 | Context at stop: 118000

## Done
- T-1 merged. T-2 gates passed, PR #2 waiting on merge.

## Remaining
- T-3 is ready. T-5 waits on T-2 and T-3. T-4 is blocked on the export folder decision.

## Next step (exact)
- Merge PR #2, run plan.js merged, then /sweet:build T-3.

## Gotchas
- Tests need the x64 platform; Any CPU fails to load SQLite.
