---
name: import
description: Start from the developer's own documents (PRD, architecture, design, UI/UX, specs). Records them as sources, maps them to traceable requirement ids, finds gaps and conflicts, and asks only about those.
argument-hint: "[folder or files | --update]"
disable-model-invocation: true
---

# sweet import

Read `<root>/references/core.md` (if not read this session) and `<root>/references/interrogation.md`.

The developer's documents stay the source of truth. Do not copy them into `.sweet/`. Sweet adds ids and links that point into them, and records answers to gaps in `.sweet/`. Edit one of the developer's files only after they approve that specific change.

## First import
1. Scan: `node "<root>/scripts/sources.js" scan <folder or files>` (default: the project root). For Word, PowerPoint, Google Docs or other files marked "export first", ask the developer for a Markdown or PDF export and continue with what can be read.
2. Confirm the list in one table (file, type, what it covers) using AskUserQuestion or a numbered list. Record each confirmed file: `sources.js add <file> <type> --covers <areas>`. Areas are the interrogation areas (users, scope, features, data, security, ux, ui, performance, operations, cost, licenses, integrations, risks).
3. Read outlines first (`sources.js outline <file>`), then only the sections you need (`plan.js section <file> <heading>`). PDFs and images: Read them directly, a page range at a time for long PDFs.
4. Requirements: create `.sweet/prd.md` from `<root>/templates/prd.md` if missing. For each requirement the documents state, add an entry with a stable id, priority, Given / When / Then acceptance and a link to its section:
   `- **R-7** (must) The user can reset a password by email. (source: docs/PRD.md#password-reset)`
   Use the documents' own ids in the summary when they have them (for example "FR-12"), so both sides can find each other. Do not invent requirements; anything you infer is marked "(inferred)" and confirmed in step 7.
5. Decisions already made in the architecture or design documents become ADRs (see /sweet:decide) whose Context links the source section. Domain terms go to glossary.md; stated conventions go to coding_standards.md under Project rules. Fill `stack.chosen` and `quality` test and lint commands when the documents name them.
6. Gap report, short:
   - coverage table: each product area (1 to 15 in interrogation.md, not area 0) marked covered (with link), partial or missing,
   - contradictions between documents, each with a recommended resolution,
   - acceptance criteria that cannot be tested ("fast", "intuitive"), each with a measurable proposal,
   - requirements marked (inferred).
7. Have the developer confirm the extracted requirement list before anything is planned. This is the review step that keeps loose prose from turning into wrong tasks.
8. Ask only about the gaps: run /sweet:discover in `gaps` mode. The first question is about a product gap from the Missing or Partial list (data, security, operations, scope limits and so on). Do not open with questions about the developer, their motivation or their goals: a developer who arrives with a document package has already decided what to build. Ask about them later only if a product answer depends on it. Answers go to the answer log, linked to the source section they complete. Offer to write an answer back into the developer's document; do it only on approval.
9. Run `node "<root>/scripts/plan.js" validate` once tasks exist (it warns about source links that do not resolve and sources that changed). Set `phase` to the first phase with real gaps: design when architecture decisions are missing (design runs in gaps mode), otherwise plan. Offer that command.

## --update (a source changed)
1. `node "<root>/scripts/sources.js" check` lists changed or missing sources and the requirements and tasks that point into them.
2. For each changed source, compare the linked sections with what prd.md and the ADRs say. Propose new, changed and dropped requirements (ids are never reused; dropped ones are marked "(dropped)").
3. Tasks that link a changed section: todo tasks get updated acceptance criteria; done or review tasks are not reopened silently, they get a follow-up task.
4. After the developer approves the changes: `sources.js accept <file>`, then `plan.js validate`.

Changed sources are warnings, never a block: planning and building continue, and status and validate keep reminding until the update is reviewed.
