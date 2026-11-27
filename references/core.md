# sweet core rules

Every sweet skill follows these. Read once per session; do not re-read.

## Paths
- Plugin root: from the "sweet plugin root" line injected at session start. In a project without `.sweet/` the hooks stay silent, so use two folders above the loaded skill's base directory. Scripts: `node "<root>/scripts/plan.js" <cmd>`.
- Project state: `.sweet/` at the repo root. Templates live in `<root>/templates/`.

## Sources of truth, in order
1. Explicit user instruction in this conversation.
2. `.sweet/discovery/answers.md` (current answers), `.sweet/decisions/` (ADRs), then `.sweet/prd.md`, `.sweet/architecture.md`, `.sweet/plan.yaml`.
3. `.sweet/coding_standards.md` and `.sweet/glossary.md`.
4. Best practice for the chosen stack.
When unsure, check the documents before asking. When they are silent or conflict, ask; do not guess.

## Freedom and conformance
- Requirements, interfaces and acceptance criteria are fixed. How to implement them is open.
- If a better approach exists than the one documented, say so with the tradeoff and let the user decide.
- Any deviation from a documented decision is logged as an ADR via /sweet:decide before or with the change.

## Token discipline
- For a task, read `plan.js pack <id>` instead of the task's documents. For one part of a document, use `plan.js section <file> <heading>` instead of reading the whole file. Then targeted extras via grep or line ranges.
- Run every test, lint and build command through `node "<root>/scripts/run-check.js" -- <command>`, which returns failures and a short tail, never the whole log.
- Never paste whole documents back to the user. Summarize, link the file, show the diff.
- Prefer scripts (plan.js, licenses.js) for anything countable. They are deterministic and cheap.
- Heavy or parallel work goes to subagents with a narrow brief, so the main context stays small.
- Budget notices are advisory. Relay them in one line, recommend a checkpoint when useful, and let the user decide. Never stop work on your own because of the budget.

## Talking to the user
- Match `user.experience`: novice gets the why and a plain-word definition the first time a term appears; expert gets terse options and defaults.
- Use the vocabulary profile in config (epic, story, ticket, pitch...) in every message and file.
- Offer a recommendation with every question. Mark it "(recommended)".
- Ask at most 3 questions per turn. Prefer AskUserQuestion when available.

## Ending a phase
Every phase skill ends with the same three lines, so the user always knows where they stand:
- **Now you have:** the files or results this phase produced.
- **Still open:** questions, gaps or blocked items carried forward (or "nothing").
- **Next:** the recommended command, plus the workflow map from `plan.js map`.

## Traceability
- Requirements: R-n, NFR-n. Decisions: ADR-n. Work items: ids from the profile prefixes.
- Commits and PRs cite work item ids. Tasks cite requirement ids. ADRs cite what they affect.
- Every status change goes through plan.js so history.jsonl stays complete.

## Runtime
plan.js, licenses.js and help.js need Node.js 18+. If `node` is missing, tell the user once what to install
(Windows: `winget install OpenJS.NodeJS.LTS`, macOS: `brew install node`, Linux: the distro's nodejs package)
and carry on by reading the YAML directly with targeted reads. Hooks have their own sh/awk and PowerShell versions.

## Git
Conventional Commits citing ids (`feat(T-4): ...`, footer `Refs: T-4, R-2`). Branch per task. PRs per `git.open_pr` at L2 and above.

## Updating state
- Update `phase` in config.yaml when a phase completes.
- Small edits with Edit. Never rewrite a state file wholesale when a line edit works.
