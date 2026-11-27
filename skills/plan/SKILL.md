---
name: plan
description: Turn the PRD and architecture into plan.yaml, a dependency-ordered set of small tasks, each traced to requirements, sized in token slices under the context ceiling and carrying its own context pack.
argument-hint: "[epic or requirement ids to (re)plan]"
disable-model-invocation: true
---

# sweet plan

Read `<root>/references/core.md` (if not read this session), `<root>/references/budget.md` and the hierarchy for `methodology.vocabulary` in `<root>/references/profiles.md`. Read prd.md and the Interfaces and Components sections of architecture.md (`plan.js section .sweet/architecture.md interfaces`, same for components).

1. Copy `<root>/templates/plan.yaml` if missing (drop the example items). Team mode (`team.mode: team`): put each epic and its tasks in `.sweet/plan/<epic-id>.yaml` instead, give new ids the member initials from `.sweet/local.yaml` (E-AB-2, T-AB-14), and set `owner` on items you create. plan.js reads all plan files together.
2. Build containers (epics or the profile's equivalent) from requirement groups. Order by value and risk: a walking skeleton (thin end-to-end slice, CI, deploy to a dev environment) first, risky unknowns early.
3. Split into tasks. Each task:
   - is one vertical, testable change that a fresh builder can finish in one context,
   - traces to `reqs`, lists `deps`, `priority`, and `acceptance` (copied or derived from the PRD, testable),
   - has an `estimate` with every slice from budget.md. Total must be under `ceiling_tokens * task_max_ratio`; split if not,
   - has a `context` pack: the minimum docs sections, files to read or create, interfaces it must honor, and notes on traps.
4. Ask the user only about real tradeoffs (ordering, what to cut). Do not ask them to approve every task. Novices get the plan explained by epic; experts get the table.
5. Run `node "<root>/scripts/plan.js" validate` and fix every error. Warnings about coverage need an answer: cover the requirement or mark it wont.
5a. With imported sources: each task's context.read points at the exact source sections it implements (`docs/PRD.md#password-reset`, `docs/ui/login.md#states`), so builders read the developer's words, not a summary.
5b. Plan review, before any build: launch the `spec-reviewer` agent (model `models.spec-reviewer`) with "plan review", the plugin root, and the pack paths from `plan.js pack <id> --save` for the first 5 ready tasks. Fix blocking findings in plan.yaml (vague criteria, missing interfaces, wrong deps), revalidate, and record `plan.js gate PLAN spec-review <verdict>`. An unclear criterion fixed here saves a failed build, a fix loop and a re-review later.
6. Show: `plan.js status` (tokens and hours, from `estimates.hours_per_100k_tokens`), the token cost using `cost.model_pricing_note` if set, and the first 3 ready tasks. Say whether the hours rate is calibrated or still the default guess.
7. If the tracker is not local, offer /sweet:sync. Set `phase: build` and offer /sweet:build with the configured automation level.

Re-planning with `$ARGUMENTS`: touch only the named items; keep ids stable; new ids continue the sequence.
