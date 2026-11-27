---
name: setup
description: Set up sweet in a project. Choose methodology, vocabulary, tracker, automation level, token budget, license policy and scripting language.
argument-hint: "[section: methodology | tracker | automation | budget | licenses | scripting | stack]"
disable-model-invocation: true
---

# sweet setup

Read `<root>/references/core.md` first if not already read this session.

## First run (no .sweet/config.yaml)
1. Create `.sweet/` with `discovery/`, `decisions/`, `prototypes/`, `state/handoff/`, `metrics/`. Copy `<root>/templates/config.yaml`, `glossary.md`, `coding_standards.md` into it. Detect the platform and fill `user.platform`.
2. Ask in rounds of up to 3 questions (AskUserQuestion when available), each with a recommendation. Write answers to config.yaml after each round.
   - Round 1: experience level (novice / intermediate / expert); project name and one-sentence summary; is this a new project or existing code; do you already have documents (PRD, architecture, design, UI/UX, specs) to build from? If yes, ask where they are and note it for step 5.
   - Round 2: methodology (show the profile table from `<root>/references/profiles.md`, recommend spec-incremental for solo work, scrum or kanban for teams); key practices (TDD, trunk-based, pairing, code review); custom vocabulary overrides.
   - Round 3: tracker (local, GitHub, GitLab, Jira, Linear, Azure DevOps, other) plus project key and sync mode. Check the matching CLI or MCP is available (`gh`, `glab`, Jira or Linear MCP tools). If not, say what to install and fall back to local.
   - Round 3b: individual or team. Team: ask this person's short initials (2 to 3 letters) and write them to `.sweet/local.yaml` (`member: AB`), which every teammate creates for themselves. Git: Conventional Commits (recommended), branch pattern, and whether L2 and above open a pull or merge request per task (recommended yes when a remote exists, no for solo trunk-based work or a repo with no remote). CI: which provider, if any, and whether design should generate the pipeline (default no; recommend yes only when the repo host is known and the user wants CI results to feed L4 reviews).
   - Round 3c: models per agent role (show the `models` defaults: Sonnet for the builder and spec and code reviewers, the session model for security review). Recommend the defaults; offer "all inherit" for maximum quality or Haiku reviewers for minimum cost.
   - Round 4: automation level (show the ladder from `<root>/references/automation.md`; recommend L1 for novices, L2 for experts); for L4, batch size and unit.
   - Round 5: token budget (ceiling default 250000, show thresholds); license policy (recommend permissive allowlist: MIT, Apache-2.0, BSD, ISC; ask about copyleft tolerance and commercial use); dependency budget.
   - Round 6: scripting language for project scripts (recommend by platform and stack: PowerShell or Node on Windows, Bash or Python on Linux and macOS, the project's own language when it has one); the user's common stack, if any, for stack.common; cost ceilings for hosting and AI tokens.
   - Novice: explain each choice in one sentence. Expert: show defaults and ask only "change any?".
3. Write the CLAUDE.md pointer: if the project has a CLAUDE.md, append a 3-line "sweet" section pointing to `.sweet/` documents and coding_standards.md. Ask before creating a new CLAUDE.md.
4. Git files (show the lines and ask before writing):
   - `.gitignore`: `.sweet/local.yaml`, `.sweet/state/active-task.json`, `.sweet/state/guard/`, `.sweet/metrics/`, `.sweet/state/packs/`, `.sweet/state/diffs/`, `.sweet/state/checks/`, `.sweet/state/.lock`, `.sweet/state/l4-stop`, `.sweet/state/l4-run.log`, `.sweet/state/last-check.log` (personal or generated state). Everything else stays in git for traceability.
   - `.gitattributes` (team mode): `.sweet/state/history.jsonl merge=union`, `.sweet/state/gates.jsonl merge=union`, `.sweet/state/tokens.jsonl merge=union` and `.sweet/discovery/answers*.md merge=union`, so appends from two people merge without conflicts.
   - Team mode: create `.sweet/plan/` so each epic gets its own plan file.
5. Set `phase: discover`. Summarize the settings in at most 8 lines. If the developer has documents, offer /sweet:import <their folder> instead of /sweet:discover; otherwise offer /sweet:discover.

## Rerun with a section
Show only that section's current values and ask what to change. Edit those keys only.
