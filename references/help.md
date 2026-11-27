# sweet help

## overview
keywords: start, intro, about, sweet, what
sweet (Software Engineer Execution Toolkit) takes a project from idea to production through a conversation.
You and Claude agree on words, requirements, architecture and plan first. Then the work is built in small,
traceable tasks at the automation level you choose. Everything is stored as plain files in `.sweet/`.
Start with /sweet:guide, or read /sweet:help quickstart. Type /sweet in the prompt to see every command. /sweet:help <topic> for details.
Topics: quickstart, terms, workflow, commands, setup, import, discover, answers, prototype, design, decide, plan, build, automation, budget, estimates, gates, licenses, methodology, vocabulary, tracker, team, git, ci, files, scripts, config, testing, troubleshooting.

## quickstart
keywords: begin, first, getting started, new, how to use, tutorial, start here
Pick the path that matches where you are, then let /sweet:guide recommend each next step.
New idea:          /sweet:setup  >  /sweet:discover  >  /sweet:design  >  /sweet:plan  >  /sweet:build
I have documents:  /sweet:setup  >  /sweet:import docs/  >  (answer the gap questions)  >  /sweet:plan  >  /sweet:build
Existing code:     /sweet:setup  >  /sweet:guide (short survey of the codebase)  >  /sweet:discover or /sweet:import  >  /sweet:plan
A normal build day: /sweet:guide  >  accept the recommendation  >  /sweet:build next  >  reviews run inside  >  finish  >  merge the PR  >  plan.js merged.
/sweet:status shows the workflow map: setup ✓ > discover ✓ > [build (11/29 done)] > ship > learn. A worked example lives in examples/notes-app/.

## terms
keywords: glossary, jargon, meaning, definitions, vocabulary of sweet, what is
gate: a quality check a task must pass (tests, lint, spec review, code review, security, license, dependencies).
verdict: a gate's result, pass, warn or fail. It belongs to the diff it was recorded against; "stale" means the code changed after it.
context pack: the task plus only the document sections, rules and terms it needs, saved by plan.js pack <id> --save.
estimate slices: orient, implement, test, review, fix, overhead. A task's token estimate is their sum.
automation level: L0 advise, L1 pair, L2 task, L3 parallel, L4 unattended (see /sweet:help automation).
statuses: todo, doing, review (gates passed, PR open, not merged yet), done (merged, or finished with no PR), blocked (with a logged reason), dropped.
source: one of your own documents that sweet builds from after /sweet:import, listed in .sweet/sources.yaml.
handoff: .sweet/state/handoff/<id>.md, the note a fresh session resumes from.
ADR: architecture decision record, .sweet/decisions/ADR-n.md.
R-n, NFR-n: requirement ids in prd.md. Tasks cite them, commits cite task ids.

## workflow
keywords: phases, steps, order, lifecycle, sdlc
1 setup > 2 discover > (prototype any time) > 3 design > 4 plan > 5 build (review runs inside) > 6 ship > 7 learn, then repeat from discover for the next increment.
Phases can be skipped; /sweet:guide tells you what is missing and offers a light pass.
Existing code: /sweet:guide offers a short survey of the codebase instead of a full design phase.

## commands
keywords: list, slash, menu
Core path (*); the rest are for when you need them.
/sweet:guide [next|<phase>]     where you are, what to do next
/sweet:help [topic|all]         this help
*/sweet:setup [section]          methodology, vocabulary, tracker, automation, budget, licenses, scripting, stack
*/sweet:import [folder|--update] start from your own PRD, architecture, design, UI/UX or spec documents
*/sweet:discover [idea|area|gaps|revise Q-n|overview]   interview, answer log, prd.md
/sweet:prototype <question>     throwaway mockup or spike
/sweet:design [area]            stack, architecture, UI/UX, security, cost, ADRs
/sweet:decide <decision>|list|ADR-n   record or find decisions
*/sweet:plan [ids]               token-sized, traced tasks in plan.yaml
*/sweet:build [id|next|batch] [--level Ln]   build at L0 to L4
/sweet:review [id|range|staged] spec, code, security, license, test gates
*/sweet:ship [version]           readiness, release notes, deploy, rollback
/sweet:status [trace|graph|id]  progress and traceability
/sweet:sync [push|pull|id] [--dry-run]   tracker sync
/sweet:learn [batch|release]    retro, standards and estimate updates

## setup
keywords: configure, init, install, settings
/sweet:setup asks in short rounds: experience level, project, methodology and vocabulary, tracker, automation level,
token budget, license policy, dependency budget, scripting language, your usual stack, cost ceilings.
Rerun one part with /sweet:setup <section>, or edit .sweet/config.yaml directly.

## import
keywords: documents, docs, spec, specification, existing, package, bring, prd, architecture, design, figma, word, pdf
Already have a PRD, architecture, design, UI/UX or spec package? /sweet:import <folder> records your documents in
.sweet/sources.yaml (they stay the source of truth), links requirement ids to their sections (source: docs/PRD.md#login),
turns stated decisions into ADRs, and reports gaps, conflicts and untestable criteria. Discover then asks only about the gaps.
Word or Google Docs: export to Markdown or PDF first. When a document changes, status and validate warn and
/sweet:import --update reviews it; nothing is blocked. Sweet edits your files only with your approval.

## discover
keywords: interview, questions, interrogation, requirements, prd, ideation
Claude starts with you and your idea (who you are, how you describe it, what you want to accomplish), then works through
problem, users, outcome, scope, features, data, security, UX, UI, performance, operations, cost, licenses, integrations and risks.
After the last area it loops back with deeper follow-ups built on your answers. Default depth is relentless: it keeps going until
you say enough. Every few rounds it offers: keep going, move on, or stop for now.
Requirements land in .sweet/prd.md as R-n and NFR-n with acceptance criteria.

## answers
keywords: revise, change, contradiction, overview, estimate, log
Every answer is logged in .sweet/discovery/answers.md as Q-n with date, area and what it feeds.
Change one with /sweet:discover revise Q-n (or edit the file). Old answers are kept and marked superseded.
Conflicting answers, including ones from earlier sessions, are shown side by side with a recommended resolution,
followed by a project overview with a time estimate and how the change moved it. /sweet:discover overview shows it any time.

## prototype
keywords: mockup, spike, poc, demo, ui
/sweet:prototype <question> builds the cheapest thing that answers it: a clickable single-file HTML mockup, a small script,
a performance spike, or diagrams of options. Lives in .sweet/prototypes/, is thrown away, and its outcome is recorded as a decision.

## design
keywords: architecture, stack, ui, ux, security, cost, data
/sweet:design recommends and agrees the stack (your usual stack first), components, interfaces, data model, UI and UX,
threat model, performance and operations, a hosting and token cost model, and every third-party dependency with its license.

## decide
keywords: adr, decision, record
/sweet:decide writes ADR-n files in .sweet/decisions/. Any deviation from a documented decision gets an ADR.
/sweet:decide list shows them all; /sweet:decide ADR-3 answers from one.

## plan
keywords: tasks, backlog, estimate, breakdown, dependencies
/sweet:plan turns requirements into epics and tasks in .sweet/plan.yaml. Each task traces to requirements, lists dependencies,
has acceptance criteria, a token estimate made of slices, and a context pack listing exactly what a builder must read.

## build
keywords: code, implement, execute, run
/sweet:build picks the next ready task (or the one you name) and builds it at your automation level, tests first,
then runs the review gates and commits with the task id. Interrupted work resumes from .sweet/state/handoff/.

## automation
keywords: levels, l0, l1, l2, l3, l4, unattended, parallel, autonomy
L0 Advise: you code, Claude explains and reviews.
L1 Pair: Claude codes in small steps, you approve each.
L2 Task: Claude builds one task end to end, you approve at the gates.
L3 Parallel: several builders in separate worktrees, you approve merges.
L4 Unattended: a batch of N tasks without questions, then a checkpoint report and a retro that proposes improvements.
Back to back without a person: run scripts/l4-run.sh (or l4-run.ps1) from a terminal; each batch gets a fresh session and the loop
stops on plan.js stop, nothing ready, the unmerged cap or the batch limit.
Set with /sweet:setup automation, or per run: /sweet:build --level L2.

## budget
keywords: tokens, ceiling, context, 250k, limit, cost, usage
The ceiling (default 250000) is advisory and never blocks work. Quality notices follow the context size: 70%, 85%, and past 100%
a clear note that continuing is fine but quality may drop and errors may rise. After a compaction they rearm.
Every notice also shows the session's uncached input plus output total, which compaction never resets.
Per task: plan.js usage --tasks adds the main-session tokens while the task was active and subagent tokens recorded with plan.js tokens.
/sweet:status usage lists totals per session. Subagents are not counted. Settings: budget in config.yaml.

## estimates
keywords: hours, time, days, velocity, calibrate, schedule
Hours come from token estimates at estimates.hours_per_100k_tokens (default 2, a rough guess). After 3 or more finished tasks,
plan.js calibrate measures the real rate from status history and /sweet:learn offers to apply it.

## team
keywords: individual, solo, merge, conflicts, collaborate, members
Set team.mode in setup. Team mode: each person sets their initials in .sweet/local.yaml (not committed), new ids carry them
(T-AB-7, Q-AB-3), each epic gets its own file in .sweet/plan/, append-only logs use git's union merge, and personal state
(active task, budget state, metrics) is git-ignored. Individual mode keeps one plan.yaml.

## git
keywords: commits, conventional, branch, pr, pull request, merge request
Conventional Commits with ids: feat(T-4): add login form, footer Refs: T-4, R-2. A branch per task from git.branch_pattern.
At L2 and above with git.open_pr: true, each task gets a pull or merge request with acceptance criteria and gate results.
Claude does not merge without your say-so.

## ci
keywords: pipeline, github actions, gitlab ci, azure pipelines, continuous integration
Off by default. Choose ci.provider and ci.generate in setup. When enabled, design adds a plan item to create the pipeline,
and L4 batch reviews read its results for the batch's pull requests.

## testing
keywords: tests, evals, quality of sweet, regression
sweet tests itself two ways: node --test tests/ runs fast script tests (YAML reader, plan.js, hooks in all three runtimes, help),
and claude plugin eval . runs model-graded scenarios in evals/ that check the skills behave as described.

## gates
keywords: review, quality, tests, lint, security, reviewers, models
Gates: tests, lint, spec review, code review, security review (secure coding and vulnerability risk), license, dependencies.
diff-risk.js computes the diff once and picks reviews by risk: small changes get one combined spec and code reviewer,
security review runs when the change touches auth, input, secrets, network, exec or dependency manifests.
Reviewers run on the models in config (models section; defaults Sonnet, security on your session model).
Results are logged with plan.js gate, and test output goes through run-check.js so only failures come back.
plan.js finish <id> marks a task done only when every gate diff-risk asked for has a recorded verdict; plan.js audit lists done
tasks missing a pack, diff, gate verdict or commit. Generated state always goes to the main checkout, even from a worktree.
Turn the done check off with quality.require_gates: false.
Tests and lint are recorded only by plan.js check <id>, which runs the configured commands itself. A verdict counts only for the diff it
was recorded against. With git.open_pr, finish sets review and plan.js merged moves merged work to done; next stops handing out work
while git.max_unmerged tasks wait on a merge.

## licenses
keywords: license, spdx, dependency, oss, scan
License checks are best effort with the tools your OS and toolchain already have. npm is scanned directly; other ecosystems
use an installed tool or package metadata. What could not be checked is reported as a warning. Policy: licenses in config.yaml.

## methodology
keywords: agile, scrum, kanban, lean, xp, fdd, rad, process
Choose in setup: spec-incremental (default), lean, agile, scrum, kanban, xp, fdd, rad. The choice sets hierarchy, id prefixes,
cadence and practices. Table: references/profiles.md.

## vocabulary
keywords: terms, words, naming, glossary, nomenclature
Your methodology profile sets the work item words (epic, story, card, pitch...). custom_terms in config.yaml overrides them.
.sweet/glossary.md holds one meaning per domain term, used in code, docs and tickets.

## tracker
keywords: github, gitlab, jira, linear, azure, sync, issues
/sweet:sync pushes and pulls with GitHub, GitLab, Jira, Linear, Azure DevOps or local only, using each tool's own words.
It always shows a dry run first. plan.yaml owns scope, the tracker owns comments and assignees.

## files
keywords: state, folder, .sweet, where
.sweet/config.yaml settings | discovery/answers.md answer log | prd.md requirements | architecture.md design |
decisions/ ADRs | plan.yaml tasks | glossary.md terms | coding_standards.md rules | prototypes/ experiments |
state/ active task, handoffs, history.jsonl | metrics/sessions/ token usage per session | state/packs/ context packs | state/diffs/ saved diffs | state/gates.jsonl gate results.

## scripts
keywords: plan.js, licenses.js, cli, node
node <root>/scripts/plan.js validate|status|next [n]|next --parallel <n>|show <id>|pack <id> [--save]|check <id>|finish <id>|merged [id]|block <id> <reason>|audit|commit-state [label]|stop <reason>|tokens <id> <n>|usage --tasks|section <file> <heading>|start <id>|set <id> <status>|done <id>|checkpoint <id>|gate <id> <gate> <verdict> [cats]|gates [id]|trace|graph|calibrate|usage [n]
node <root>/scripts/run-check.js -- <test or lint command>     failures and a short tail only
node <root>/scripts/diff-risk.js [id] [range|--staged]        saved diff plus which reviews to run (id defaults to the active task)
Hooks: hooks/run.sh picks sh + awk on Linux and macOS, Node or else PowerShell on Windows.
node <root>/scripts/sources.js scan|outline <file>|add <file> [type]|check|accept <file>|list   your documents as sources
node <root>/scripts/licenses.js [--stdin]
node <root>/scripts/help.js [topic|all]

## config
keywords: yaml, edit, settings, options
.sweet/config.yaml is plain YAML (maps, lists, scalars). Edit it by hand or with /sweet:setup <section>.
Sections: user, project, methodology, tracker, automation, budget, quality, licenses, dependencies, cost, scripting, stack, interrogation.

## troubleshooting
keywords: error, broken, problem, help, fix, refuses, refused, why, stuck, cap, stale, exit
plan.js finish or done refuses: a required gate has no verdict, or it is "stale" because the code changed after it. Run what it lists:
  plan.js check <id> for tests and lint, then the reviews and plan.js gate <id> <gate> <verdict>, then plan.js finish <id> again.
  Only you may override: plan.js done <id> --force "<reason>" (logged).
plan.js next exits 3: git.max_unmerged tasks are waiting on unmerged PRs. Merge them, run plan.js merged, then next again.
"results are recorded by plan.js check": tests and lint cannot be recorded by hand; plan.js check runs the commands itself.
"use plan.js block": blocking needs a reason, plan.js block <id> "<reason>".
"state is locked": another sweet command is writing. Retry; delete .sweet/state/.lock only if nothing is running.
audit says "backfilled" or "not written by plan.js check": gate records were written after the fact or by hand. Re-run the check or review.
A source "changed since import": one of your documents was edited. /sweet:import --update reviews it; nothing is blocked.
Task stuck in review: its PR is not merged yet. Merge it, then plan.js merged.
Scripts cannot run (no shell in this session): skills fall back to Read and Grep; run the plan.js command they name yourself.
No session brief: hooks need sh + awk (Linux, macOS) or Node or PowerShell (Windows); the brief says what is missing.
State or YAML error: run node <root>/scripts/plan.js validate; errors give a line number, and plan items must start with "- id:".
Budget notices: information only. Turn them off with budget.enforce: false.
