# Example: notes-app

A small project part way through the sweet workflow, so you can see what each file looks like before you start.
It began from the developer's own PRD (`docs/PRD.md`) with /sweet:import, then went through design, plan and two days of build.

Try, from this folder:

```
node ../../scripts/plan.js status          # workflow map, progress, ready and blocked work
node ../../scripts/plan.js trace           # requirement -> tasks -> status
node ../../scripts/plan.js pack T-3        # what a builder would read for T-3
node ../../scripts/sources.js check        # has the developer's PRD changed since import?
node ../../scripts/plan.js gates           # review results so far
```

What to look at:

| File | What it shows |
|---|---|
| docs/PRD.md | the developer's own document; it stays the source of truth |
| .sweet/sources.yaml | that document, recorded with a hash |
| .sweet/prd.md | requirement ids linking into docs/PRD.md sections |
| .sweet/discovery/answers.md | answers to the gap questions import asked |
| .sweet/architecture.md, decisions/ | the design and two ADRs |
| .sweet/plan.yaml | tasks that are done, waiting on merge, blocked, ready and not started |
| .sweet/state/history.jsonl, gates.jsonl | every status change and review verdict |
| .sweet/state/handoff/session.md | the note the next session resumes from |
